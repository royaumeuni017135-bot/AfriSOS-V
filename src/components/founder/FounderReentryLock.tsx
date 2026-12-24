import React, { useEffect, useRef, useState } from 'react';
import { Crown, Lock, ArrowLeft, Fingerprint } from 'lucide-react';
import { FounderSecurityService } from '../../services/founderSecurityService';

interface Props {
  onUnlocked: () => void;
  onBack: () => void;
}

/**
 * Retour dans la zone Fondateur pendant que l'application est restée ouverte :
 * pas d'énigme, seulement le code du Fondateur enregistré dans CE navigateur (haché, PBKDF2).
 * Fermer puis rouvrir l'application redemande la porte complète (énigme, mot secret, code).
 */
export const FounderReentryLock: React.FC<Props> = ({ onUnlocked, onBack }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [, tick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const bio = FounderSecurityService.isBiometricsEnabled();

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => { tick(n => n + 1); if (Date.now() >= lockedUntil) { setLockedUntil(0); setFails(0); setError(''); } }, 500);
    return () => clearInterval(t);
  }, [lockedUntil]);

  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || secondsLeft > 0 || !code.trim()) return;
    setBusy(true); setError('');
    const ok = await FounderSecurityService.verifyFounderPasscode(code).catch(() => false);
    setBusy(false);
    if (ok) { onUnlocked(); return; }
    const n = fails + 1; setFails(n); setCode('');
    if (n >= 3) { setLockedUntil(Date.now() + 60_000); setError('Trois essais ratés. Attends 60 secondes.'); }
    else setError(`Code incorrect. ${3 - n} essai${3 - n > 1 ? 's' : ''} restant${3 - n > 1 ? 's' : ''}.`);
  };

  const useBio = async () => {
    setBusy(true); setError('');
    const ok = await FounderSecurityService.verifyBiometrics().catch(() => false);
    setBusy(false);
    if (ok) onUnlocked(); else setError('Empreinte non reconnue.');
  };

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-[#FFFDF7] text-gray-900 dark:bg-[#030509] dark:text-white">
      <form onSubmit={submit} autoComplete="off" className="w-full max-w-sm p-6 rounded-3xl border-2 border-[#D4AF37] bg-white dark:bg-[#0B0F18] text-center space-y-4 shadow-[0_0_40px_rgba(212,175,55,0.3)]">
        <div className="w-16 h-16 mx-auto rounded-full border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37]">
          {secondsLeft > 0 ? <Lock className="w-7 h-7 text-red-500" /> : <Crown className="w-8 h-8" />}
        </div>
        <h1 className="text-lg font-black tracking-widest uppercase font-serif">Retour au Trône</h1>
        <p className="text-[11px] text-gray-600 dark:text-gray-400">Entre ton code Fondateur.</p>
        <input ref={inputRef} type="password" inputMode="text" value={code} onChange={e => setCode(e.target.value)}
          disabled={secondsLeft > 0} maxLength={64} placeholder="Code" autoComplete="off"
          className="w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-black text-gray-900 dark:text-white border border-[#D4AF37]/50 text-center text-lg tracking-widest outline-none focus:border-[#D4AF37]" />
        {error && <div className="text-xs font-bold text-red-600 dark:text-red-400">{error}{secondsLeft > 0 ? ` (${secondsLeft}s)` : ''}</div>}
        <button type="submit" disabled={busy || secondsLeft > 0 || !code.trim()}
          className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50">Entrer</button>
        {bio && <button type="button" disabled={busy || secondsLeft > 0} onClick={useBio}
          className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-bold flex items-center justify-center gap-2 disabled:opacity-50"><Fingerprint className="w-4 h-4" />Empreinte</button>}
        <button type="button" onClick={onBack} className="text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1 mx-auto"><ArrowLeft className="w-3 h-3" />Retour</button>
      </form>
    </div>
  );
};
