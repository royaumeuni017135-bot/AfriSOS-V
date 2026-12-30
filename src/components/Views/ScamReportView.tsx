import React, { useState, useEffect } from 'react';
import { InfoDialog } from '../ui/InfoBubble';
import { 
  ShieldAlert, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  Phone, 
  Link as LinkIcon, 
  DollarSign, 
  HelpCircle,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  ChevronDown
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { auth } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';
import { analyzeScamInput, KNOWN_SCAM_SCRIPTS, type ScamLevel, type ScamSignal } from '../../shared/scamEngine';

export interface ScamReportViewProps {
  onBack: () => void;
}

const SCAM_TYPES = [
  { id: 'NUMERO', label: 'Numéro suspect', icon: Phone, description: 'Numéro de téléphone, appel fraudeur ou faux agent Mobile Money' },
  { id: 'LIEN', label: 'Lien frauduleux', icon: LinkIcon, description: 'Lien SMS, phishing, fausse page de banque ou loterie' },
  { id: 'PRIX', label: 'Surfacturation / Prix abusif', icon: DollarSign, description: 'Escroquerie tarifaire, fausse caution, faux frais de dossier' },
  { id: 'AUTRE', label: 'Autre arnaque', icon: HelpCircle, description: 'Faux emploi, extorsion, chantage ou usurpation' },
];

const SCAM_CATEGORIES = [
  'Mobile Money (Wave, Orange, MTN, Moov)',
  'Faux tirage au sort / Lot prétendu',
  'Usurpation d’identité ou d’institution',
  'Faux emploi / Frais de recrutement',
  'Phishing / Vol de code PIN confidentiel',
  'Fausse vente en ligne / Acompte exigé',
  'Autre motif suspect'
];

interface CheckResult {
  level: ScamLevel;
  score: number;
  signals: ScamSignal[];
  advice: string[];
  summary?: string;
  sources?: Array<{ name: string; status: string }>;
  phones: string[];
  urls: string[];
  community: { validated: number; pending: number; categories: string[] } | null;
  offline: boolean;
}

const LEVEL_UI: Record<ScamLevel, { title: string; box: string; badge: string }> = {
  DANGER: { title: 'Danger : très probablement une arnaque', box: 'border-red-500/50 bg-red-500/10', badge: 'bg-red-500 text-white' },
  SUSPECT: { title: 'Suspect : méfiez-vous', box: 'border-amber-500/50 bg-amber-500/10', badge: 'bg-amber-500 text-black' },
  PEU_DE_SIGNAUX: { title: 'Peu de signaux détectés', box: 'border-emerald-500/40 bg-emerald-500/10', badge: 'bg-emerald-500 text-black' },
};

/** Appel réseau avec délai maximum, corps de la réponse compris : le bouton ne peut plus tourner indéfiniment. */
async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, json: async () => JSON.parse(text) };
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('TIMEOUT');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Promesse avec délai maximum (lecture de QR code, décodage de photo…). `message` : texte de l'erreur au bout du délai. */
function withTimeout<T>(p: Promise<T>, ms: number, message = 'TIMEOUT'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export const ScamReportView: React.FC<ScamReportViewProps> = ({ onBack }) => {
  const { isAuthenticated, triggerAuthRequiredModal } = useAuth();
  const { isModuleVisible } = useModuleRegistry();
  const photoEnabled = isModuleVisible('scam_photo_check');
  const [type, setType] = useState<'NUMERO' | 'PRIX' | 'LIEN' | 'AUTRE'>('NUMERO');
  const [valeur, setValeur] = useState('');
  const [category, setCategory] = useState(SCAM_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successReportId, setSuccessReportId] = useState<string | null>(null);

  // Onglets : vérifier (par défaut) ou signaler
  const [tab, setTab] = useState<'check' | 'report'>('check');
  const [checkInput, setCheckInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoKeyRef = React.useRef<string | null>(null);
  const photoSigRef = React.useRef<string | null>(null);
  const [trending, setTrending] = useState<Array<{ category: string; count: number }>>([]);
  const [qrBusy, setQrBusy] = useState(false);

  // Texte partagé depuis WhatsApp/SMS (PWA installée) : pré-rempli, l'utilisateur appuie sur Analyser
  useEffect(() => {
    try {
      const shared = sessionStorage.getItem('afrisos_scam_share');
      if (shared) { setCheckInput(shared.slice(0, 2000)); sessionStorage.removeItem('afrisos_scam_share'); }
    } catch { /* ignoré */ }
  }, []);

  // « Arnaque du moment » : chiffres réels (signalements validés, 30 jours)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = await (auth.currentUser as any)?.getIdToken?.();
        if (!token) return;
        const res = await fetch('/api/scam/trending', { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json().catch(() => ({}));
        if (alive && data?.success && Array.isArray(data.trending)) setTrending(data.trending);
      } catch { /* la carte reste simplement cachée */ }
    })();
    return () => { alive = false; };
  }, []);

  // Scanner de QR code : lit la photo d'un QR (si le téléphone sait le faire), remplit le champ puis lance l'analyse tout de suite
  const handleQr = async (file: File | undefined) => {
    if (!file) return;
    setCheckError(null);
    setCheckResult(null);
    const Detector = (window as any).BarcodeDetector;
    const HELP = "Astuce : ouvrez l'appareil photo du téléphone, visez le QR code, puis copiez le lien affiché et collez-le ici.";
    if (!Detector) { setCheckError(`Ce téléphone ne sait pas lire les QR codes dans l'application. ${HELP}`); return; }
    setQrBusy(true);
    try {
      try {
        const formats: string[] = await withTimeout(Detector.getSupportedFormats?.() ?? Promise.resolve(['qr_code']), 4000);
        if (Array.isArray(formats) && !formats.includes('qr_code')) throw new Error('NO_QR');
      } catch (e: any) {
        if (e?.message === 'NO_QR' || e?.message === 'TIMEOUT') throw new Error(`La lecture de QR code n'est pas disponible sur ce téléphone. ${HELP}`);
      }
      const bmp = await withTimeout(createImageBitmap(file), 10000);
      const codes = await withTimeout(new Detector({ formats: ['qr_code'] }).detect(bmp), 8000);
      const value = String(codes?.[0]?.rawValue || '').trim();
      if (!value) throw new Error("Aucun QR code lisible sur cette photo. Rapprochez-vous, évitez les reflets, et recommencez.");
      setCheckInput(value.slice(0, 2000));
      await runCheck(value.slice(0, 2000));
    } catch (err: any) {
      setCheckError(err?.message === 'TIMEOUT' ? `La lecture du QR code a pris trop de temps. ${HELP}` : (err?.message || `Lecture du QR code impossible. ${HELP}`));
    } finally {
      setQrBusy(false);
    }
  };

  const warnRelative = () => {
    const txt = `⚠️ Attention, j'ai vérifié un message avec AfriSOS : il ressemble à une arnaque. Ne cliquez sur aucun lien, ne donnez jamais votre code PIN ni votre code de confirmation.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  };

  // Réduit la capture (le serveur refuse > ~900 Ko) puis l'envoie pour analyse (80 jetons).
  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setCheckError(null);
    setCheckResult(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setCheckError("Format non accepté. Utilisez une photo JPEG, PNG ou WebP.");
      return;
    }
    // Une clé d'envoi par fichier : une autre photo ne reprend jamais le résultat de la précédente.
    const sig = `${file.name}|${file.size}|${file.lastModified}`;
    if (photoSigRef.current !== sig) { photoSigRef.current = sig; photoKeyRef.current = null; }
    setPhotoBusy(true);
    try {
      const bmp = await withTimeout(createImageBitmap(file), 15000, "Cette image met trop de temps à s'ouvrir. Essayez avec une capture d'écran plus petite.");
      const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      let quality = 0.8;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 700_000 && quality > 0.35) {
        quality -= 0.15;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 850_000) throw new Error("Image trop lourde. Recadrez la capture et réessayez.");
      const token = await (auth.currentUser as any)?.getIdToken?.();
      if (!token) throw new Error("Connexion requise.");
      if (!photoKeyRef.current) photoKeyRef.current = `scamphoto_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetchWithTimeout('/api/scam/check-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ idempotencyKey: photoKeyRef.current, mimeType: 'image/jpeg', imageBase64: dataUrl.split(',')[1] })
      }, 50000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || "Analyse impossible pour le moment. Vous n'êtes pas débité.");
      photoKeyRef.current = null;
      if (data.text) setCheckInput(String(data.text).slice(0, 2000));
      setCheckResult({
        level: data.level, score: data.score, signals: data.signals || [], advice: data.advice || [], summary: data.summary,
        phones: data.phones || [], urls: data.urls || [], community: data.community || null, offline: false
      });
    } catch (err: any) {
      // Même photo, même clé : un nouvel essai ne vous débite jamais deux fois.
      setCheckError(err?.message === 'TIMEOUT'
        ? "Le serveur met trop de temps à répondre. Réessayez dans une minute : si vous avez été débité, le nouvel essai ne vous débitera pas une deuxième fois."
        : (err?.message || "Analyse impossible pour le moment."));
    } finally {
      setPhotoBusy(false);
    }
  };

  const [openScriptId, setOpenScriptId] = useState<string | null>(null);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    await runCheck(checkInput);
  };

  const runCheck = async (raw: string) => {
    setCheckError(null);
    setCheckResult(null);
    const input = String(raw || '').trim();
    if (!input) {
      setCheckError("Collez un message, un numéro ou un lien à vérifier.");
      return;
    }
    setChecking(true);
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      if (!token) throw new Error('NO_AUTH');
      const res = await fetchWithTimeout('/api/scam/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ input })
      }, 20000);
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error(data.message || "Trop de vérifications. Réessayez dans un moment.");
      if (!res.ok || !data.success) throw new Error('SERVER');
      setCheckResult({
        level: data.level,
        score: data.score,
        signals: data.signals || [],
        advice: data.advice || [],
        summary: data.summary,
        sources: data.sources || [],
        phones: data.phones || [],
        urls: data.urls || [],
        community: data.community || null,
        offline: false
      });
    } catch (err: any) {
      if (err?.message && err.message !== 'NO_AUTH' && err.message !== 'SERVER' && err.message !== 'TIMEOUT' && !/fetch|network/i.test(err.message)) {
        setCheckError(err.message);
      } else {
        // Secours : le même moteur tourne sur le téléphone, sans la base communautaire.
        const local = analyzeScamInput(input);
        setCheckResult({
          level: local.level,
          score: local.score,
          signals: local.signals,
          advice: local.advice,
          summary: local.summary,
          phones: local.phones,
          urls: local.urls,
          community: null,
          offline: true
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const startReportFromCheck = () => {
    if (!checkResult) return;
    const firstUrl = checkResult.urls[0];
    const firstPhone = checkResult.phones[0];
    if (firstPhone) { setType('NUMERO'); setValeur(firstPhone); }
    else if (firstUrl) { setType('LIEN'); setValeur(firstUrl); }
    else { setType('AUTRE'); setValeur(checkInput.trim().slice(0, 200)); }
    setSuccessReportId(null);
    setTab('report');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isAuthenticated || !auth.currentUser) {
      triggerAuthRequiredModal?.();
      return;
    }

    if (!assertEmailVerifiedForAction()) {
      setErrorMessage(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }

    if (!valeur.trim()) {
      setErrorMessage("Veuillez renseigner la valeur suspecte (numéro, lien, prix, etc.).");
      return;
    }

    setLoading(true);

    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/scam/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          type,
          valeur: valeur.trim(),
          category,
          description: description.trim()
        })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 429) {
          throw new Error("Limite atteinte : vous ne pouvez soumettre qu'un seul signalement de ce type par heure.");
        }
        throw new Error(data.message || data.error || "Erreur lors de l'enregistrement du signalement.");
      }

      setSuccessReportId(data.reportId || 'ok');
      setValeur('');
      setDescription('');
    } catch (err: any) {
      setErrorMessage(err?.message || "Une erreur est survenue lors de l'envoi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100vh] min-h-[100dvh] afrisos-min-dvh afrisos-ios-min-dvh bg-[#FAF7F0] dark:bg-[#06080D] text-[#171513] dark:text-white flex flex-col">
      <PageHeader
        title="Chasseur d'arnaques"
        subtitle="Signalement souverain & vérification communautaire"
        icon={ShieldAlert}
        onBack={onBack}
        className="mx-0"
      />

      <div className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 space-y-6 afrisos-keyboard-scroll-pad">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-gray-100 dark:bg-gray-800/60">
          {([['check', 'Vérifier', Search], ['report', 'Signaler', ShieldAlert]] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                tab === id ? 'bg-[#D4AF37] text-black shadow-sm' : 'text-gray-500 dark:text-gray-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'check' && (
          <div className="space-y-5">
            {trending.length > 0 && (
              <div className="rounded-2xl border border-[#D4AF37]/40 p-4 space-y-1" data-testid="scam-trending">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#8a6d12] dark:text-[#D4AF37]">Arnaques du moment</p>
                <ul className="text-sm text-[#171513] dark:text-gray-100 space-y-0.5">
                  {trending.map(t => (<li key={t.category}>{t.category} : {t.count} signalement{t.count > 1 ? 's' : ''} validé{t.count > 1 ? 's' : ''} en 30 jours</li>))}
                </ul>
              </div>
            )}
            <form onSubmit={handleCheck} className="space-y-3">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Collez ce que vous avez reçu
              </label>
              <textarea
                value={checkInput}
                onChange={e => setCheckInput(e.target.value)}
                rows={5}
                maxLength={2000}
                placeholder="Un SMS, un message WhatsApp, un numéro ou un lien suspect…"
                className="w-full px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0D14] text-xs focus:border-[#D4AF37] focus:outline-none transition-all resize-none"
              />
              {checkError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={checking || qrBusy || photoBusy || !checkInput.trim()}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#C29E30] text-black font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-all cursor-pointer"
              >
                {checking ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Analyse en cours…</span></>) : (<><Search className="w-4 h-4" /><span>Analyser</span></>)}
              </button>
              {photoEnabled && (
                <label className={`w-full py-3 px-4 rounded-2xl border border-[#D4AF37] text-[#8a6d12] dark:text-[#D4AF37] font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer ${photoBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                  {photoBusy ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Lecture de la capture…</span></>) : (<><Search className="w-4 h-4" /><span>Vérifier une capture · 80 jetons</span></>)}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { void handlePhoto(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
              )}
              <label className={`w-full min-h-[44px] py-3 px-4 rounded-2xl border border-[#D4AF37] text-[#8a6d12] dark:text-[#D4AF37] font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer ${qrBusy || checking ? 'opacity-50 pointer-events-none' : ''}`} data-testid="scam-qr-scan">
                {qrBusy ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Lecture du QR code…</span></>) : (<><Search className="w-4 h-4" /><span>Scanner un QR code (photo)</span></>)}
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { void handleQr(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              <p className="text-xs text-[#57524D] dark:text-gray-400">Votre texte n'est pas conservé. Aucun résultat ne garantit qu'un message est sûr.</p>
            </form>

            {checkResult && (
              <div className={`rounded-3xl border-2 p-5 space-y-4 ${LEVEL_UI[checkResult.level].box}`}>
                <div className="flex items-center gap-3">
                  <span className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold ${LEVEL_UI[checkResult.level].badge}`}>
                    {checkResult.score}/100
                  </span>
                  <h3 className="text-sm font-black text-[#171513] dark:text-white">{LEVEL_UI[checkResult.level].title}</h3>
                </div>

                {checkResult.summary && (
                  <p className="text-sm text-[#171513] dark:text-gray-100 leading-relaxed" data-testid="scam-summary">{checkResult.summary}</p>
                )}

                {(() => {
                  const src = (checkResult.sources || []).filter(x => x.status !== 'unavailable');
                  if (src.length === 0) return null;
                  const flagged = src.filter(x => x.status === 'flagged').length;
                  return (
                    <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]" data-testid="scam-sources">
                      Sources externes consultées : {flagged} sur {src.length} signalent ce lien ({src.map(x => x.name).join(', ')}). Un lien « propre » n'est jamais une garantie.
                    </p>
                  );
                })()}

                {checkResult.signals.length > 0 && (
                  <ul className="space-y-1.5">
                    {checkResult.signals.map(sg => (
                      <li key={sg.id} className="text-xs text-[#171513] dark:text-gray-200 flex gap-2">
                        <span aria-hidden>⚠️</span><span>{sg.label}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {checkResult.community && (checkResult.community.validated > 0 || checkResult.community.pending > 0) && (
                  <p className="text-xs text-[#57524D] dark:text-gray-300">
                    Communauté AfriSOS : {checkResult.community.validated} signalement(s) validé(s), {checkResult.community.pending} en attente.
                  </p>
                )}

                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Que faire</span>
                  {checkResult.advice.map((a, i) => (
                    <p key={i} className="text-xs text-[#171513] dark:text-gray-200 flex gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" /><span>{a}</span>
                    </p>
                  ))}
                </div>

                {checkResult.offline && (
                  <p className="text-xs text-[#57524D] dark:text-gray-400">Mode secours : analyse faite sur votre téléphone, sans la base des signalements.</p>
                )}

                {checkResult.level !== 'PEU_DE_SIGNAUX' && (
                  <button
                    type="button"
                    onClick={startReportFromCheck}
                    className="w-full py-2.5 rounded-xl bg-black/80 dark:bg-white/10 text-white text-xs font-mono font-bold cursor-pointer"
                  >
                    Signaler pour protéger les autres
                  </button>
                )}
                {checkResult.level !== 'PEU_DE_SIGNAUX' && (
                  <button
                    type="button"
                    onClick={warnRelative}
                    data-testid="scam-warn-relative"
                    className="w-full min-h-[44px] py-2.5 rounded-xl border border-[#D4AF37] text-[#8a6d12] dark:text-[#D4AF37] text-xs font-mono font-bold cursor-pointer"
                  >
                    Prévenir un proche sur WhatsApp
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Arnaques courantes en Côte d'Ivoire</span>
              {KNOWN_SCAM_SCRIPTS.map(sc => (
                <div key={sc.id} className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] overflow-hidden">
                  <button
                    type="button"
                    data-testid={`scam-script-${sc.id}`}
                    onClick={() => setOpenScriptId(sc.id)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[var(--text-primary)]">{sc.title}</span>
                    <HelpCircle className="w-4 h-4 text-[var(--gold)] shrink-0" />
                  </button>
                </div>
              ))}
              {(() => {
                const sc = KNOWN_SCAM_SCRIPTS.find(x => x.id === openScriptId);
                return (
                  <InfoDialog open={!!sc} onClose={() => setOpenScriptId(null)} title={sc?.title} testId="scam-script">
                    {sc && (
                      <>
                        <p>{sc.how}</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {sc.redFlags.map(f => <li key={f}>{f}</li>)}
                        </ul>
                        <p className="font-bold text-[var(--text-primary)]">À faire : {sc.whatToDo}</p>
                      </>
                    )}
                  </InfoDialog>
                );
              })()}
            </div>
          </div>
        )}

        {tab === 'report' && (successReportId ? (
          <div className="bg-white dark:bg-[#0A0D14] p-6 sm:p-8 rounded-3xl border-2 border-emerald-500/40 text-center space-y-4 shadow-sm animate-in fade-in">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-black font-serif text-[#171513] dark:text-white">
              Signalement transmis avec succès
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-300 max-w-md mx-auto leading-relaxed">
              Votre signalement a été enregistré en file d'attente sécurisée (statut <strong>PENDING</strong>). 
              Dès validation par la modération du fondateur, l'empreinte cryptographique sera activée pour avertir les citoyens.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3 justify-center">
              <button
                type="button"
                onClick={() => setSuccessReportId(null)}
                className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-mono font-bold text-xs hover:bg-[#C29E30] transition-all cursor-pointer"
              >
                Faire un autre signalement
              </button>
              <button
                type="button"
                onClick={onBack}
                className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center justify-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-mono font-bold text-[11px] leading-[14px] hover:bg-gray-200 dark:hover:bg-gray-700 transition-all cursor-pointer"
              >
                Retour
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Guide intro */}
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
              <Lock className="w-5 h-5 shrink-0 text-amber-500 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block">Protection & Confidentialité</span>
                <p className="text-[11px] leading-relaxed text-[#57524D] dark:text-gray-300">
                  Raphaël ne qualifie jamais quelqu'un d'escroc sans preuve. Votre signalement est enregistré avec la valeur signalée, visible seulement par l'équipe AfriSOS. Tant qu'il n'est pas vérifié par AfriSOS, il est affiché « non vérifié » et ne change pas le niveau d'alerte.
                </p>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-2.5 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Type selector */}
            <div className="space-y-2">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                1. Type d'arnaque
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SCAM_TYPES.map(t => {
                  const Icon = t.icon;
                  const isSelected = type === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setType(t.id as any)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? 'border-[#D4AF37] bg-white dark:bg-[#0A0D14] ring-2 ring-[#D4AF37]/30 shadow-xs'
                          : 'border-[#E5E0D5] dark:border-gray-800 bg-white/60 dark:bg-black/30 hover:border-gray-400'
                      }`}
                    >
                      <div className={`p-2 rounded-xl shrink-0 ${isSelected ? 'bg-[#D4AF37] text-black' : 'bg-gray-100 dark:bg-gray-800 text-gray-400'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold block text-[#171513] dark:text-white">
                          {t.label}
                        </span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5">
                          {t.description}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Valeur ciblée */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                2. Valeur suspecte à vérifier
              </label>
              <input
                type="text"
                value={valeur}
                onChange={e => setValeur(e.target.value)}
                placeholder={
                  type === 'NUMERO' ? '+225 07 00 00 00 00' :
                  type === 'LIEN' ? 'https://wave-promo-ci.com/lot' :
                  type === 'PRIX' ? 'Ex: 50 000 XOF pour une fausse caution' :
                  'Précisez le numéro, lien, nom ou identifiant'
                }
                className="w-full px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0D14] text-xs font-mono focus:border-[#D4AF37] focus:outline-none transition-all"
                required
              />
              <span className="text-[10px] text-gray-400 block">
                Cette valeur sera normalisée et hachée cryptographiquement en SHA-256.
              </span>
            </div>

            {/* Catégorie */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                3. Catégorie d'infraction
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0D14] text-xs focus:border-[#D4AF37] focus:outline-none transition-all cursor-pointer"
              >
                {SCAM_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                4. Description des faits (Optionnel)
              </label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                placeholder="Racontez brièvement ce qui s'est passé (le fraudeur s'est fait passer pour qui, quelle pression a été exercée)..."
                className="w-full px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-gray-800 bg-white dark:bg-[#0A0D14] text-xs focus:border-[#D4AF37] focus:outline-none transition-all resize-none"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading || !valeur.trim()}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#C29E30] text-black font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Envoi en cours...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Transmettre le signalement</span>
                </>
              )}
            </button>
          </form>
        ))}
      </div>
    </div>
  );
};
