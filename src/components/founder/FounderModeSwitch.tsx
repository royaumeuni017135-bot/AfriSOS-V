import React, { useEffect, useState } from 'react';
import { Crown, Lock, X } from 'lucide-react';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { useFounderModeActive, useIsRealFounder } from '../../hooks/useFounderMode';
import { activateFounderMode, deactivateFounderMode, founderModeExpiresAt } from '../../utils/founderMode';

/**
 * Interrupteur « Mode Fondateur », caché tout en bas des Paramètres.
 * Invisible pour tout compte qui n'est pas le Fondateur.
 * Activer = saisir le code Fondateur de ce navigateur ; le mode revient seul en mode utilisateur après 12 h.
 */
export const FounderModeSwitch: React.FC = () => {
  const isRealFounder = useIsRealFounder();
  const active = useFounderModeActive();
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [, tick] = useState(0);
  const hasCode = FounderSecurityService.hasFounderPasscode();

  useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => { tick((n) => n + 1); if (Date.now() >= lockedUntil) { setLockedUntil(0); setFails(0); setError(''); } }, 500);
    return () => clearInterval(t);
  }, [lockedUntil]);

  if (!isRealFounder) return null;

  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
  const until = founderModeExpiresAt();
  const hoursLeft = until ? Math.max(1, Math.ceil((until - Date.now()) / 3_600_000)) : 0;

  const close = () => { setAskCode(false); setCode(''); setCode2(''); setError(''); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || secondsLeft > 0 || !code.trim()) return;
    setBusy(true); setError('');
    try {
      if (!hasCode) {
        if (code !== code2) { setError('Les deux codes ne sont pas identiques.'); return; }
        const r = await FounderSecurityService.setupFounderPasscode(code);
        if (!r.success) { setError(r.error || 'Code refusé.'); return; }
        activateFounderMode(); close(); return;
      }
      const ok = await FounderSecurityService.verifyFounderPasscode(code).catch(() => false);
      if (ok) { activateFounderMode(); close(); return; }
      const n = fails + 1; setFails(n); setCode('');
      if (n >= 3) { setLockedUntil(Date.now() + 60_000); setError('Trois essais ratés. Attends 60 secondes.'); }
      else setError(`Code incorrect. ${3 - n} essai${3 - n > 1 ? 's' : ''} restant${3 - n > 1 ? 's' : ''}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-[45vh] pb-32 flex flex-col items-center" data-testid="founder-mode-switch">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        data-testid="founder-mode-toggle"
        onClick={() => { if (active) deactivateFounderMode(); else setAskCode(true); }}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#D4AF37]/25 text-[10px] font-mono uppercase tracking-widest text-gray-500 hover:text-[#D4AF37] hover:border-[#D4AF37]/60 transition-colors"
      >
        <Crown className={`w-3 h-3 ${active ? 'text-[#D4AF37]' : 'opacity-50'}`} />
        {active ? `Mode Fondateur actif · ${hoursLeft} h · toucher pour quitter` : 'Mode Fondateur'}
      </button>

      {askCode && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/70" data-testid="founder-mode-code-modal">
          <form onSubmit={submit} autoComplete="off" className="w-full max-w-sm p-6 rounded-3xl border-2 border-[#D4AF37] bg-white dark:bg-[#0B0F18] text-gray-900 dark:text-white text-center space-y-4 relative">
            <button type="button" onClick={close} aria-label="Fermer" className="absolute top-3 right-3 p-1 text-gray-500"><X className="w-4 h-4" /></button>
            <div className="w-14 h-14 mx-auto rounded-full border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37]">
              {secondsLeft > 0 ? <Lock className="w-6 h-6 text-red-500" /> : <Crown className="w-7 h-7" />}
            </div>
            <h2 className="text-base font-black tracking-widest uppercase font-serif">Mode Fondateur</h2>
            <p className="text-[11px] text-gray-600 dark:text-gray-400">
              {hasCode ? 'Entre ton code Fondateur. Le mode se désactive seul après 12 h.' : 'Crée ton code Fondateur pour ce navigateur (6 caractères minimum).'}
            </p>
            <input type="password" autoFocus value={code} onChange={(e) => setCode(e.target.value)} disabled={secondsLeft > 0} maxLength={64}
              placeholder={hasCode ? 'Code' : 'Nouveau code'} autoComplete="off"
              className="w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-black border border-[#D4AF37]/50 text-center text-lg tracking-wide" />
            {!hasCode && (
              <input type="password" value={code2} onChange={(e) => setCode2(e.target.value)} maxLength={64} placeholder="Répète le code" autoComplete="off"
                className="w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-black border border-[#D4AF37]/50 text-center text-lg tracking-wide" />
            )}
            {error && <div className="text-xs font-bold text-red-600 dark:text-red-400">{error}{secondsLeft > 0 ? ` (${secondsLeft}s)` : ''}</div>}
            <button type="submit" disabled={busy || secondsLeft > 0 || !code.trim()} className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50">
              {hasCode ? 'Activer' : 'Créer et activer'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
