import React, { useEffect, useState } from 'react';
import { Lock, KeyRound, Copy, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { FounderGateService, GateRiddle, GateStatus, CodeStep } from '../../services/FounderGateService';

interface Props {
  status: GateStatus;
  onPassed: () => void;
  onTrap: () => void;
  onBack?: () => void;
}

type Mode = 'choose' | 'answer' | 'code' | 'setup' | 'recoveryShown' | 'recover';

/** Porte d'entrée du tableau Fondateur : choisir une énigme, répondre. Tout est vérifié par le serveur. */
export const FounderRiddleGate: React.FC<Props> = ({ status, onPassed, onTrap }) => {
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
  const inputCls = 'w-full px-3.5 py-3 rounded-xl bg-white dark:bg-[#14110A] border border-[#8A6A12]/40 dark:border-[#D4AF37]/30 text-gray-900 dark:text-white text-sm focus:outline-none focus:border-[#D4AF37]';
  const btnCls = 'w-full h-12 rounded-xl bg-[#D4AF37] text-black font-extrabold text-sm disabled:opacity-40 active:scale-95 transition cursor-pointer';

  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-gradient-to-b from-[#FFFDF7] via-[#FAF5E6] to-[#FFFDF7] text-gray-900 dark:from-[#0B0B10] dark:via-[#14110A] dark:to-[#0B0B10] dark:text-white">
      <style>{`
        @keyframes rgGrid { from { background-position: 0 0; } to { background-position: 48px 48px; } }
        @keyframes rgFloat { 0%,100% { transform: translateY(0) rotate(0deg); opacity: .18; } 50% { transform: translateY(-22px) rotate(12deg); opacity: .45; } }
        @keyframes rgOrbitA { from { transform: rotateX(68deg) rotateZ(0deg); } to { transform: rotateX(68deg) rotateZ(360deg); } }
        @keyframes rgOrbitB { from { transform: rotateY(68deg) rotateZ(0deg); } to { transform: rotateY(68deg) rotateZ(-360deg); } }
        @keyframes rgRise { from { opacity: 0; transform: translateY(18px) scale(.97); } to { opacity: 1; transform: none; } }
        @keyframes rgScan { 0% { top: -10%; } 100% { top: 110%; } }
        @keyframes rgGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(212,175,55,.0); } 50% { box-shadow: 0 0 22px 2px rgba(212,175,55,.45); } }
        .rg-grid { background-image: linear-gradient(rgba(212,175,55,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(212,175,55,.10) 1px, transparent 1px); background-size: 48px 48px; animation: rgGrid 6s linear infinite; }
        .rg-float { animation: rgFloat 6s ease-in-out infinite; }
        .rg-orbit-a { animation: rgOrbitA 5s linear infinite; }
        .rg-orbit-b { animation: rgOrbitB 7s linear infinite; }
        .rg-scan { animation: rgScan 5s linear infinite; }
        .rg-glow { animation: rgGlow 2.8s ease-in-out infinite; }
        .rg-stagger > * { animation: rgRise .6s ease-out both; }
        .rg-stagger > *:nth-child(2) { animation-delay: .12s; }
        .rg-stagger > *:nth-child(3) { animation-delay: .24s; }
        .rg-stagger > *:nth-child(4) { animation-delay: .36s; }
        @media (prefers-reduced-motion: reduce) { .rg-grid, .rg-float, .rg-orbit-a, .rg-orbit-b, .rg-scan, .rg-glow, .rg-stagger > * { animation: none !important; } }
      `}</style>
      {/* Décor « énigme » : grille de circuit qui défile, ligne de balayage, symboles flottants (purement visuel) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute inset-0 rg-grid" style={{ opacity: 0.5 }} />
        <div className="absolute left-0 right-0 h-px rg-scan" style={{ background: 'linear-gradient(90deg, transparent, rgba(212,175,55,.7), transparent)' }} />
        {[['8%','12%','?','0s'],['82%','20%','∴','1s'],['14%','68%','◇','2s'],['76%','74%','⌬','.6s'],['48%','88%','Ω','1.6s'],['90%','48%','?','2.4s']].map(([l,t,g,d],i) => (
          <span key={i} className="absolute rg-float font-mono font-black text-2xl select-none" style={{ left: l, top: t, color: '#D4AF37', animationDelay: d }}>{g}</span>
        ))}
      </div>
      <div className="relative min-h-full max-w-lg mx-auto px-5 py-8 flex flex-col gap-5 rg-stagger">
        <div className="text-center">
          <div className="relative mx-auto h-14 w-14" style={{ perspective: '400px' }}>
            <div aria-hidden="true" className="absolute -inset-3 rounded-full rg-orbit-a" style={{ border: '1.5px solid rgba(212,175,55,.8)' }} />
            <div aria-hidden="true" className="absolute -inset-1.5 rounded-full rg-orbit-b" style={{ border: '1.5px dashed rgba(138,106,18,.8)' }} />
            <div className="relative h-14 w-14 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center rg-glow">
              <Lock className="w-6 h-6 text-[#8A6A12] dark:text-[#D4AF37]" />
            </div>
          </div>
          <h1 className="mt-3 text-lg font-extrabold tracking-wide text-[#8A6A12] dark:text-[#D4AF37]">Accès protégé</h1>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Choisis une énigme et réponds pour continuer.</p>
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
                className="text-left p-4 rounded-2xl bg-black/5 border border-black/10 dark:bg-white/5 dark:border-white/10 hover:border-[#D4AF37]/50 active:scale-[0.99] transition cursor-pointer"
              >
                <div className="text-sm font-extrabold tracking-widest text-[#8A6A12] dark:text-[#D4AF37]">Énigme {r.id}</div>
              </button>
            ))}
            {status.configured && (
              <button type="button" onClick={() => { setSecret(''); setSecret2(''); setRecoveryCode(''); setMode('recover'); }} className="text-[11px] text-gray-600 hover:text-gray-800 dark:text-gray-500 dark:hover:text-gray-300 underline self-center mt-2 cursor-pointer">
                J'ai perdu mon accès
              </button>
            )}
          </div>
        )}

        {mode === 'answer' && riddle && (
          <form onSubmit={submitAnswer} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-black/5 border border-black/10 dark:bg-white/5 dark:border-white/10">
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#8A6A12] dark:text-[#D4AF37]">Énigme {riddle.id}</div>
              <p className="mt-2 text-[13px] leading-relaxed text-gray-800 dark:text-gray-200">{riddle.text}</p>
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
            {msg && <div className="text-xs text-rose-600 dark:text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !answer.trim()} className={btnCls}>{busy ? 'Vérification…' : 'Valider'}</button>
            {status.configured && (
              <button type="button" onClick={() => { setSecret(''); setSecret2(''); setRecoveryCode(''); setMode('recover'); }} className="text-[11px] text-gray-600 hover:text-gray-800 dark:text-gray-500 dark:hover:text-gray-300 underline self-center cursor-pointer">
                J'ai perdu mon accès
              </button>
            )}
          </form>
        )}

        {mode === 'code' && codeStep && (
          <form onSubmit={submitCode} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-black/5 border border-black/10 dark:bg-white/5 dark:border-white/10 text-[13px] leading-relaxed text-gray-800 dark:text-gray-200">
              {codeStep.kind === 'digits10'
                ? (codeStep.hint || 'Entre le code à 10 chiffres.')
                : 'Un code à 8 caractères vient de t\'être envoyé (notification et e-mail). Il est valable 2 minutes.'}
            </div>
            <input
              type="text"
              value={codeValue}
              onChange={(e) => setCodeValue(e.target.value)}
              inputMode={codeStep.kind === 'digits10' ? 'numeric' : 'text'}
              maxLength={codeStep.kind === 'digits10' ? 24 : 12}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder={codeStep.kind === 'digits10' ? 'Code à 10 chiffres' : 'Code à 8 caractères'}
              className={inputCls + ' tracking-widest text-center font-mono'}
            />
            {info && <div className="text-xs text-emerald-700 dark:text-emerald-300">{info}</div>}
            {msg && <div className="text-xs text-rose-600 dark:text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !codeValue.trim()} className={btnCls}>{busy ? 'Vérification…' : 'Valider le code'}</button>
            <button type="button" onClick={resendCode} disabled={busy} className="text-[11px] text-gray-600 hover:text-gray-800 dark:text-gray-500 dark:hover:text-gray-300 underline self-center cursor-pointer">
              Renvoyer un code
            </button>
          </form>
        )}

        {mode === 'setup' && (
          <form onSubmit={submitSetup} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
              <div className="flex items-center gap-2 font-bold mb-1"><KeyRound className="w-4 h-4" /> Création de ton mot secret</div>
              Ce mot est ta vraie réponse, sur n'importe quelle énigme. Il n'a aucun rapport avec les énigmes. Ne l'écris nulle part et ne le dis à personne, pas même à Claude. Au moins 6 caractères.
            </div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Ton mot secret" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret2} onChange={(e) => setSecret2(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Répète-le" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            {msg && <div className="text-xs text-rose-600 dark:text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || secret.length < 6} className={btnCls}>{busy ? 'Création…' : 'Créer mon mot secret'}</button>
          </form>
        )}

        {mode === 'recover' && (
          <form onSubmit={submitRecover} className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-black/5 border border-black/10 dark:bg-white/5 dark:border-white/10 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
              Tape le code de secours noté sur ton papier, puis choisis un nouveau mot secret.
            </div>
            <input type="text" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="Code de secours (XXXXX-XXXXX-XXXXX-XXXXX)" className={inputCls} />
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Nouveau mot secret" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            <div className="relative"><input type={showSecret ? 'text' : 'password'} value={secret2} onChange={(e) => setSecret2(e.target.value)} autoComplete="off" autoCapitalize="none" placeholder="Répète-le" className={inputCls + ' pr-11'} /><button type="button" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? 'Masquer' : 'Afficher'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-white cursor-pointer">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button></div>
            {msg && <div className="text-xs text-rose-600 dark:text-rose-300">{msg}</div>}
            <button type="submit" disabled={busy || !recoveryCode.trim() || secret.length < 6} className={btnCls}>{busy ? 'Vérification…' : 'Récupérer mon accès'}</button>
            <button type="button" onClick={() => setMode(riddle ? 'answer' : 'choose')} className="text-[11px] text-gray-600 hover:text-gray-800 dark:text-gray-500 dark:hover:text-gray-300 underline self-center cursor-pointer">Annuler</button>
          </form>
        )}

        {mode === 'recoveryShown' && (
          <div className="flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-xs leading-relaxed text-amber-900 dark:text-amber-100">
              <div className="flex items-center gap-2 font-bold mb-2"><ShieldCheck className="w-4 h-4" /> Ton code de secours (affiché UNE SEULE FOIS)</div>
              Note-le sur papier et garde-le hors de ton téléphone. Il te permettra de refaire ton mot secret si tu le perds.
              <div className="mt-3 p-3 rounded-xl bg-black/10 dark:bg-black/40 font-mono text-base tracking-widest text-center text-gray-900 dark:text-white select-all break-all">{shownCode}</div>
              <button
                type="button"
                onClick={() => { try { navigator.clipboard?.writeText(shownCode); setMsg('Copié.'); } catch { /* sans gravité */ } }}
                className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-200 underline cursor-pointer"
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
