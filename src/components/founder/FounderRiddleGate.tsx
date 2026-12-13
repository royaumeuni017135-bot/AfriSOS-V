import React, { useEffect, useState } from 'react';
import { Lock, KeyRound, ArrowLeft, Copy, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { isFounderHostKnown } from '../../utils/founderHostRedirect';
import { FounderGateService, GateRiddle, GateStatus, CodeStep } from '../../services/FounderGateService';

interface Props {
  status: GateStatus;
  onPassed: () => void;
  onTrap: () => void;
  onBack?: () => void;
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

  // Décor figé : sa taille est mémorisée à l'ouverture et ne rétrécit pas quand le clavier du téléphone s'ouvre
  // (sinon le décor remonte). Il ne change que si l'écran tourne (largeur différente).
  const [decorSize, setDecorSize] = useState(() => ({ w: window.innerWidth, h: Math.max(window.innerHeight, window.screen?.height || 0) }));
  useEffect(() => {
    const onResize = () => {
      setDecorSize((prev) => {
        if (Math.abs(window.innerWidth - prev.w) < 40) return prev; // clavier : on ne touche à rien
        return { w: window.innerWidth, h: Math.max(window.innerHeight, window.screen?.height || 0) };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div className="fixed inset-0 z-[500] overflow-y-auto bg-gradient-to-b from-[#FFFDF7] via-[#FAF5E6] to-[#FFFDF7] text-gray-900 dark:from-[#0B0B10] dark:via-[#14110A] dark:to-[#0B0B10] dark:text-white">
      <style>{`
        @keyframes rgFloat { 0%,100% { transform: translateY(0) rotate(0deg); opacity: .18; } 50% { transform: translateY(-22px) rotate(12deg); opacity: .45; } }
        @keyframes rgOrbitA { from { transform: rotateX(68deg) rotateZ(0deg); } to { transform: rotateX(68deg) rotateZ(360deg); } }
        @keyframes rgOrbitB { from { transform: rotateY(68deg) rotateZ(0deg); } to { transform: rotateY(68deg) rotateZ(-360deg); } }
        @keyframes rgRise { from { opacity: 0; transform: translateY(18px) scale(.97); } to { opacity: 1; transform: none; } }
        @keyframes rgGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(212,175,55,.0); } 50% { box-shadow: 0 0 22px 2px rgba(212,175,55,.45); } }
        @keyframes rgHexPulse { 0%,100% { opacity: .35; } 50% { opacity: .9; } }
        @keyframes rgTrace { 0% { stroke-dashoffset: 400; } 55%,100% { stroke-dashoffset: 0; } }
        @keyframes rgNode { 0%,100% { opacity: .3; transform: scale(1); } 50% { opacity: 1; transform: scale(1.8); } }
        @keyframes rgSpin { to { transform: rotate(360deg); } }
        .rg-hex { animation: rgHexPulse 5s ease-in-out infinite; }
        .rg-trace { stroke-dasharray: 400; animation: rgTrace 4.5s ease-in-out infinite alternate; }
        .rg-d2 { animation-delay: .6s; } .rg-d3 { animation-delay: 1.2s; } .rg-d4 { animation-delay: 1.8s; } .rg-d5 { animation-delay: 2.4s; } .rg-d6 { animation-delay: 3s; }
        .rg-node { transform-box: fill-box; transform-origin: center; animation: rgNode 2.4s ease-in-out infinite; }
        .rg-hud-a { animation: rgSpin 40s linear infinite; }
        .rg-hud-b { animation: rgSpin 24s linear infinite reverse; }
        .rg-float { animation: rgFloat 6s ease-in-out infinite; }
        .rg-orbit-a { animation: rgOrbitA 5s linear infinite; }
        .rg-orbit-b { animation: rgOrbitB 7s linear infinite; }
        .rg-glow { animation: rgGlow 2.8s ease-in-out infinite; }
        .rg-stagger > * { animation: rgRise .6s ease-out both; }
        .rg-stagger > *:nth-child(2) { animation-delay: .12s; }
        .rg-stagger > *:nth-child(3) { animation-delay: .24s; }
        .rg-stagger > *:nth-child(4) { animation-delay: .36s; }
        @media (prefers-reduced-motion: reduce) { .rg-hex, .rg-trace, .rg-node, .rg-hud-a, .rg-hud-b, .rg-float, .rg-orbit-a, .rg-orbit-b, .rg-glow, .rg-stagger > * { animation: none !important; } }
      `}</style>
      {/* Décor high-tech « vibranium » : réseau hexagonal, circuits qui se tracent, cadran HUD en rotation, runes géométriques, noyaux qui pulsent (purement visuel) */}
      <div aria-hidden="true" data-testid="riddle-decor" className="pointer-events-none fixed left-0 top-0 overflow-hidden" style={{ width: decorSize.w, height: decorSize.h }}>
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" fill="none">
          <defs>
            <pattern id="rgHex" width="56" height="97" patternUnits="userSpaceOnUse" patternTransform="scale(0.9)">
              <path d="M28 0 L56 16 L56 48 L28 64 L0 48 L0 16 Z M28 64 L28 97 M0 48 L0 81 L28 97 L56 81 L56 48" stroke="rgba(124,58,237,.22)" strokeWidth="1" />
            </pattern>
            <radialGradient id="rgFade" cx="50%" cy="45%" r="60%"><stop offset="0%" stopColor="#fff" stopOpacity="0.15" /><stop offset="100%" stopColor="#fff" stopOpacity="1" /></radialGradient>
          </defs>
          <rect width="400" height="800" fill="url(#rgHex)" className="rg-hex" />
          {/* Circuits qui se tracent */}
          <g stroke="#D4AF37" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.7">
            <path className="rg-trace" d="M0 120 H70 L95 145 H170 L190 125 H260" />
            <path className="rg-trace rg-d2" d="M400 210 H330 L305 235 H240 L222 217 H180" />
            <path className="rg-trace rg-d3" d="M0 640 H60 L84 616 H150 L172 638 H230" />
            <path className="rg-trace rg-d4" d="M400 700 H340 L316 676 H250 L232 694 H190" />
            <path className="rg-trace rg-d5" d="M40 0 V60 L62 82 V150" />
            <path className="rg-trace rg-d6" d="M360 800 V740 L338 718 V650" />
          </g>
          {/* Noyaux d'énergie aux extrémités */}
          <g fill="#7C3AED">
            <circle className="rg-node" cx="260" cy="125" r="3.5" />
            <circle className="rg-node rg-d2" cx="180" cy="217" r="3.5" />
            <circle className="rg-node rg-d3" cx="230" cy="638" r="3.5" />
            <circle className="rg-node rg-d4" cx="190" cy="694" r="3.5" />
          </g>
          {/* Cadran HUD en rotation derrière le cadenas */}
          <g transform="translate(200 120)">
            <g className="rg-hud-a" style={{ transformOrigin: '0 0' }}>
              <circle r="150" stroke="rgba(212,175,55,.45)" strokeWidth="1.2" strokeDasharray="2 9" />
              <circle r="132" stroke="rgba(212,175,55,.3)" strokeWidth="1" />
              <path d="M0 -150 V-138 M150 0 H138 M0 150 V138 M-150 0 H-138" stroke="#D4AF37" strokeWidth="2.5" />
            </g>
            <g className="rg-hud-b" style={{ transformOrigin: '0 0' }}>
              <circle r="112" stroke="rgba(124,58,237,.55)" strokeWidth="1.4" strokeDasharray="30 12 6 12" />
              <circle r="96" stroke="rgba(124,58,237,.3)" strokeWidth="1" strokeDasharray="1 6" />
            </g>
          </g>
          {/* Runes géométriques (inventées, faites de traits simples) */}
          <g stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
            <g className="rg-float" style={{ animationDelay: '0s' }}><path d="M40 330 l14 -14 l14 14 l-14 14 z M54 316 v28" /></g>
            <g className="rg-float" style={{ animationDelay: '1.2s' }}><path d="M330 360 h26 M343 347 v26 M333 350 l20 20" /></g>
            <g className="rg-float" style={{ animationDelay: '2.1s' }}><path d="M60 520 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0 M74 506 v-12 M74 548 v12" /></g>
            <g className="rg-float" style={{ animationDelay: '.7s' }}><path d="M320 560 l12 -20 l12 20 z M320 580 h24" /></g>
            <g className="rg-float" style={{ animationDelay: '1.7s' }}><path d="M180 760 h40 M190 748 h20 M200 748 v24" /></g>
          </g>
          {/* Impulsions de données qui courent le long d'un circuit */}
          <circle r="3" fill="#FAF7F0" className="rg-pulse"><animateMotion dur="4s" repeatCount="indefinite" path="M0 120 H70 L95 145 H170 L190 125 H260" /></circle>
          <circle r="3" fill="#FAF7F0" className="rg-pulse"><animateMotion dur="5s" begin="1.2s" repeatCount="indefinite" path="M400 700 H340 L316 676 H250 L232 694 H190" /></circle>
        </svg>
      </div>
      <div className="relative min-h-full max-w-lg mx-auto px-5 py-8 flex flex-col gap-5 rg-stagger">
        {/* Retour : seulement hors adresse fondateur séparée (site de test) ; jamais sur l'adresse secrète de Production */}
        {onBack && !isFounderHostKnown() && (
          <button type="button" data-testid="riddle-back-btn" onClick={onBack} className="self-start min-h-[44px] flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Retour
          </button>
        )}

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
