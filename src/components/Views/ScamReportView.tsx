import React, { useState } from 'react';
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
  Lock
} from 'lucide-react';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { auth } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';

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

export const ScamReportView: React.FC<ScamReportViewProps> = ({ onBack }) => {
  const { isAuthenticated, triggerAuthRequiredModal } = useAuth();
  const [type, setType] = useState<'NUMERO' | 'PRIX' | 'LIEN' | 'AUTRE'>('NUMERO');
  const [valeur, setValeur] = useState('');
  const [category, setCategory] = useState(SCAM_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successReportId, setSuccessReportId] = useState<string | null>(null);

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
      {/* Top Bar */}
      <div className="afrisos-safe-header sticky top-0 z-30 bg-white/90 dark:bg-[#0A0D14]/90 backdrop-blur-md border-b border-[#E5E0D5] dark:border-gray-800 px-[12px] py-[10px] flex items-center justify-between gap-[8px]">
        <div className="flex items-center gap-[8px] flex-1 min-w-0">
          <AndroidBackButton onClick={onBack} />
          <div className="flex-1 min-w-0">
            <h1 className="text-[18px] leading-[22px] font-black font-serif tracking-tight flex items-center gap-[8px] truncate">
              <ShieldAlert className="w-[16px] h-[16px] text-amber-500 shrink-0" />
              <span className="truncate">Chasseur d'arnaques</span>
            </h1>
            <p className="text-[10px] leading-[14px] line-clamp-1 text-[#57524D] dark:text-gray-400">
              Signalement souverain & vérification communautaire
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 space-y-6 afrisos-keyboard-scroll-pad">
        {successReportId ? (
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
                  Raphaël ne qualifie jamais quelqu'un d'escroc sans preuve. Les signalements sont stockés sous forme de hash SHA-256 et validés manuellement avant tout recoupement public.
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
        )}
      </div>
    </div>
  );
};
