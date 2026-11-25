import React, { useEffect, useState } from 'react';
import { Lock, KeyRound, ArrowLeft, Copy, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { FounderGateService, GateRiddle, GateStatus, CodeStep } from '../../services/FounderGateService';

interface Props {
  status: GateStatus;
  onPassed: () => void;
  onTrap: () => void;
  onBack: () => void;
}

type Mode = 'choose' | 'answer' | 'code' | 'setup' | 'recoveryShown' | 'recover';

/** Porte d'entrée du tableau Fondateur : choisir une énigme, répondre. Tout est vérifié par le serveur. */
export const FounderRiddleGate: React.FC<Props> = ({ status, onPassed, onTrap, onBack }) => {
  // Énigme déjà choisie (choix définitif) : on repart directement sur elle
  const alreadyChosen = status.chosenId ? status.riddles.find((r) => r.id === status.chosenId) || null : null;
  const [mode, setMode] = useState<Mode>(status.setupOpen ? 'setup' : status.codeStep ? 'code' : alreadyChosen ? 'answer' : 'choose');
  const [riddle, setRiddle] = useState<GateRiddle | null>(alreadyChosen);
  const [answer, setAnswer] = useState('');
  const [secret, setSecret] = useState('');
  const [secret2, setSecret2] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [shownCode, setShownCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [codeStep, setCodeStep] = useState<CodeStep | null>(status.codeStep || null);
  const [codeValue, setCodeValue] = useState('');
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => { setMsg(null); }, [mode]);

  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !answer.trim()) return;
    setBusy(true);
    setMsg(null);
    const r = await FounderGateService.attempt(answer);
    setBusy(false);
    if (r.trap) { onTrap(); return; }
    if (r.ok) { onPassed(); return; }
    if (r.next === 'code' && r.codeStep) { setCodeStep(r.codeStep); setCodeValue(''); setInfo(null); setMode('code'); return; }
    setAnswer('');
    setMsg(r.error || 'Réponse incorrecte.');
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !codeValue.trim()) return;
    setBusy(true);
    setMsg(null);
    const r = await FounderGateService.code(codeValue);
    setBusy(false);
    if (r.trap) { onTrap(); return; }
    if (r.ok) { onPassed(); return; }
    setCodeValue('');
    if (r.expired) { setMsg('Code expiré. Demande un nouveau code.'); return; }
    setMsg(r.error || 'Code incorrect.');
  };

  // Colle le code copié (e-mail ou notification) : espaces retirés, 12 caractères au plus.
  const pasteCode = async () => {
    setMsg(''); setInfo(null);
    try {
      const txt = await navigator.clipboard.readText();
      const clean = String(txt || '').replace(/\s+/g, '').slice(0, 12);
      if (!clean) { setMsg("Rien à coller. Copie d'abord le code."); return; }
      setCodeValue(clean);
    } catch {
      setMsg('Collage automatique refusé : appuie longtemps dans la case, puis « Coller ».');
    }
  };

  const resendCode = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await FounderGateService.resend();
    setBusy(false);
    if (r.ok) { setInfo('Nouveau code envoyé.'); setCodeValue(''); } else setMsg(r.error || 'Envoi impossible.');
  };

  const submitSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (secret !== secret2) { setMsg('Les deux mots ne sont pas identiques.'); return; }
    setBusy(true);
    const r = await FounderGateService.setup(secret);
    setBusy(false);
    if (r.ok && r.recoveryCode) { setShownCode(r.recoveryCode); setMode('recoveryShown'); return; }
    setMsg(r.error || 'Impossible de créer le mot secret.');
  };

  const submitRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (secret !== secret2) { setMsg('Les deux mots ne sont pas identiques.'); return; }
    setBusy(true);
    const r = await FounderGateService.recover(recoveryCode, secret);
    setBusy(false);
    if (r.ok && r.recoveryCode) { setShownCode(r.recoveryCode); setMode('recoveryShown'); return; }
    setMsg(r.error || 'Récupération impossible.');
  };

  const [showSecret, setShowSecret] = useState(false);
  const inputCls = 'w-full px-3.5 py-3 rounded-xl bg-[#14110A] border border-[#D4AF37]/30 text-white text-sm focus:outline-none focus:border-[#D4AF37]';
  const btnCls = 'w-full h-12 rounded-xl bg-[#D4AF37] text-black font-extrabold text-sm disabled:opacity-40 active:scale-95 transition cursor-pointer';

  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-gradient-to-b from-[#0B0B10] via-[#14110A] to-[#0B0B10] text-white">
      <div className="min-h-full max-w-lg mx-auto px-5 py-8 flex flex-col gap-5">
        <button type="button" onClick={onBack} className="self-start flex items-center gap-1.5 text-xs text-gray-400 hover:text-white cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Retour
        </button>

        <div className="text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center">
            <Lock className="w-6 h-6 text-[#D4AF37]" />
          </div>
          <h1 className="mt-3 text-lg font-extrabold tracking-wide text-[#D4AF37]">Accès protégé</h1>
          <p className="text-xs text-gray-400 mt-1">Choisis une énigme et réponds pour continuer.</p>
        </div>

        {mode === 'choose' && (
          <div className="flex flex-col gap-3">
            {status.riddles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  // Le serveur enregistre le choix : impossible d'en changer ensuite
                  const chosen = await FounderGateService.choose(r.id);
                  setBusy(false);
                  setRiddle(chosen || r);
                  setAnswer('');
                  setMode('answer');
                }}
                className="text-left p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-[#D4AF37]/50 active:scale-[0.99] transition cursor-pointer"
              >
                <div className="text-sm font-extrabold tracking-widest text-[#D4AF37]">Énigme {r.id}</div>
              </button>
            ))}
            {status.configured && (
              <button type="button" onClick={() => { setSecret(''); setSecret2(''); setRecoveryCode(''); setMode('recover'); }} className="text-[11px] text-gray-500 hover:text-gray-300 underline self-center mt-2 cursor-pointer">
                J'ai perdu mon accès
              </button>
            )}
          </div>
        )}

        {mode === 'answer' && riddle && (
          <form onSubmit={submitAnswer} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#D4AF37]">Énigme {riddle.id}</div>
              <p className="mt-2 text-[13px] leading-relaxed text-gray-200">{riddle.text}</p>
            </div>
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Ta réponse"
              className={inputCls}
            />
            {msg && <div className="text-xs text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !answer.trim()} className={btnCls}>{busy ? 'Vérification…' : 'Valider'}</button>
            {status.configured && (
              <button type="button" onClick={() => { setSecret(''); setSecret2(''); setRecoveryCode(''); setMode('recover'); }} className="text-[11px] text-gray-500 hover:text-gray-300 underline self-center cursor-pointer">
                J'ai perdu mon accès
              </button>
            )}
          </form>
        )}

        {mode === 'code' && codeStep && (
          <form onSubmit={submitCode} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-[13px] leading-relaxed text-gray-200">
              {codeStep.kind === 'digits10'
                ? (codeStep.hint || 'Entre le code à 10 chiffres.')
                : 'Un code à 8 caractères vient de t\'être envoyé (notification et e-mail). Il est valable 2 minutes.'}
            </div>
            <input
              type="text"
              value={codeValue}
              onChange={(e) => setCodeValue(codeStep.kind === 'digits10' ? e.target.value : e.target.value.replace(/\s+/g, ''))}
              inputMode={codeStep.kind === 'digits10' ? 'numeric' : 'text'}
              maxLength={codeStep.kind === 'digits10' ? 24 : 12}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder={codeStep.kind === 'digits10' ? 'Code à 10 chiffres' : 'Code à 8 caractères'}
              className={inputCls + ' tracking-widest text-center font-mono'}
            />
            {codeStep.kind !== 'digits10' && (
              <button
                type="button"
                onClick={pasteCode}
                disabled={busy}
                className="text-xs font-semibold text-amber-300 border border-amber-400/40 rounded-xl py-2 px-3 self-center cursor-pointer hover:bg-amber-400/10"
              >
                📋 Coller le code
              </button>
            )}
            {info && <div className="text-xs text-emerald-300">{info}</div>}
            {msg && <div className="text-xs text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !codeValue.trim()} className={btnCls}>{busy ? 'Vérification…' : 'Valider le code'}</button>
            <button type="button" onClick={resendCode} disabled={busy} className="text-[11px] text-gray-500 hover:text-gray-300 underline self-center cursor-pointer">
              Renvoyer un code
            </button>
          </form>
        )}

        {mode === 'setup' && (
          <form onSubmit={submitSetup} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs leading-relaxed text-emerald-100">
              <div className="flex items-center gap-2 font-bold mb-1"><KeyRound className="w-4 h-4" /> Création de ton mot secret</div>
              Ce mot est ta vraie réponse, sur n'importe quelle énigme. Il n'a aucun rapport avec les énigmes. Ne l'écris nulle part et ne le dis à personne, pas même à Claude. Au moins 6 caractères.
            </div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Ton mot secret" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret2} onChange={(e) => setSecret2(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Répète-le" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            {msg && <div className="text-xs text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || secret.length < 6} className={btnCls}>{busy ? 'Création…' : 'Créer mon mot secret'}</button>
          </form>
        )}

        {mode === 'recover' && (
          <form onSubmit={submitRecover} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs leading-relaxed text-gray-300">
              Tape le code de secours noté sur ton papier, puis choisis un nouveau mot secret.
            </div>
            <input type="text" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="Code de secours (XXXXX-XXXXX-XXXXX-XXXXX)" className={inputCls} />
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Nouveau mot secret" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret2} onChange={(e) => setSecret2(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Répète-le" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            {msg && <div className="text-xs text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !recoveryCode.trim() || secret.length < 6} className={btnCls}>{busy ? 'Vérification…' : 'Récupérer mon accès'}</button>
            <button type="button" onClick={() => setMode(riddle ? 'answer' : 'choose')} className="text-[11px] text-gray-500 hover:text-gray-300 underline self-center cursor-pointer">Annuler</button>
          </form>
        )}

        {mode === 'recoveryShown' && (
          <div className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-xs leading-relaxed text-amber-100">
              <div className="flex items-center gap-2 font-bold mb-2"><ShieldCheck className="w-4 h-4" /> Ton code de secours (affiché UNE SEULE FOIS)</div>
              Note-le sur papier et garde-le hors de ton téléphone. Il te permettra de refaire ton mot secret si tu le perds.
              <div className="mt-3 p-3 rounded-xl bg-black/40 font-mono text-base tracking-widest text-center text-white select-all break-all">{shownCode}</div>
              <button
                type="button"
                onClick={() => { try { navigator.clipboard?.writeText(shownCode); setMsg('Copié.'); } catch { /* sans gravité */ } }}
                className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-200 underline cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copier
              </button>
              {msg && <span className="ml-2 text-[11px]">{msg}</span>}
            </div>
            <button type="button" onClick={onPassed} className={btnCls}>J'ai noté mon code, continuer</button>
          </div>
        )}
      </div>
    </div>
  );
};
