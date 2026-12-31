import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Lock, X } from 'lucide-react';
import { FounderSecurityService } from '../../services/founderSecurityService';
import { useFounderModeActive, useIsRealFounder } from '../../hooks/useFounderMode';
import { activateFounderMode, founderModeExpiresAt } from '../../utils/founderMode';

/**
 * « Prolonger le mode Fondateur » : visible seulement pour le vrai Fondateur, quand le mode est actif.
 * On choisit la durée à AJOUTER, puis on redonne le code Fondateur. Le total ne dépasse jamais 168 h (7 jours) à partir de maintenant.
 * N'utilise que les fonctions existantes de founderMode.ts (aucune modification de ce fichier).
 */
const CHOICES = [1, 3, 6, 12, 24, 48, 72, 120];
const MAX_TOTAL_H = 168;

const fmtEnd = (ms: number) =>
  new Date(ms).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

export const FounderModeExtend: React.FC = () => {
  const isRealFounder = useIsRealFounder();
  const active = useFounderModeActive();
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState<number>(12);
  const [custom, setCustom] = useState('');
  const [code, setCode] = useState('');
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

  if (!isRealFounder || !active || !hasCode) return null;

  const now = Date.now();
  const until = founderModeExpiresAt(now);
  const remainingH = until ? Math.max(0, (until - now) / 3_600_000) : 0;
  const customN = custom.trim() === '' ? null : Math.floor(Number(custom));
  const wanted = customN !== null ? customN : hours;
  const maxAdd = Math.max(0, Math.floor(MAX_TOTAL_H - remainingH));
  const valid = Number.isFinite(wanted) && wanted >= 1 && wanted <= maxAdd;
  const newEnd = valid ? until + wanted * 3_600_000 : 0;
  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));

  const close = () => { setOpen(false); setCode(''); setError(''); setCustom(''); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || secondsLeft > 0 || !code.trim() || !valid) return;
    setBusy(true); setError('');
    try {
      const ok = await FounderSecurityService.verifyFounderPasscode(code).catch(() => false);
      if (ok) {
        const currentUntil = founderModeExpiresAt();
        if (!currentUntil) { setError('Le mode Fondateur vient de se terminer : réactive-le d\'abord.'); return; }
        activateFounderMode(Date.now(), currentUntil - Date.now() + wanted * 3_600_000);
        close();
        return;
      }
      const n = fails + 1; setFails(n); setCode('');
      if (n >= 3) { setLockedUntil(Date.now() + 60_000); setError('Trois essais ratés. Attends 60 secondes.'); }
      else setError(`Code incorrect. ${3 - n} essai${3 - n > 1 ? 's' : ''} restant${3 - n > 1 ? 's' : ''}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="founder-extend-open"
        onClick={() => setOpen(true)}
        className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <span className="min-w-0">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5"><Clock className="w-4 h-4" /> Prolonger le mode Fondateur</span>
          <span className="block mt-0.5 text-[12px] font-mono font-bold text-gray-400 light:text-[#57524D]">Il reste environ {Math.max(1, Math.ceil(remainingH))} h</span>
        </span>
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={close}>
          <form
            onSubmit={submit}
            autoComplete="off"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Prolonger le mode Fondateur"
            data-testid="founder-extend-modal"
            className="relative w-full max-w-sm max-h-[85vh] overflow-y-auto p-5 rounded-3xl border-2 border-[#D4AF37] bg-[#0A0A0A] light:bg-[#FFFFFF] text-gray-100 light:text-[#171513] space-y-3"
          >
            <button type="button" onClick={close} aria-label="Fermer" className="absolute top-1 right-1 min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-400 light:text-[#57524D]"><X className="w-5 h-5" /></button>
            <h2 className="text-sm font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] pr-10">Prolonger le mode Fondateur</h2>
            <p className="text-xs text-gray-300 light:text-[#57524D]">Combien de temps veux-tu <b>ajouter</b> ? Total maximum : {MAX_TOTAL_H} h à partir de maintenant.</p>

            <div className="flex flex-wrap gap-2">
              {CHOICES.map((h) => (
                <button
                  key={h}
                  type="button"
                  disabled={h > maxAdd}
                  aria-pressed={customN === null && hours === h}
                  onClick={() => { setHours(h); setCustom(''); }}
                  className={`min-h-[44px] min-w-[56px] px-3 rounded-xl text-sm font-bold border disabled:opacity-40 ${
                    customN === null && hours === h ? 'bg-[#D4AF37] border-[#D4AF37] text-[#171513]' : 'border-gray-600 light:border-[#E5E0D5] text-gray-200 light:text-[#171513]'
                  }`}
                >
                  {h} h
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-300 light:text-[#57524D]">
              Autre durée :
              <input
                inputMode="numeric"
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                placeholder="heures"
                className="w-24 min-h-[44px] px-3 rounded-xl bg-black light:bg-white border border-[#D4AF37]/50 text-center text-base text-gray-100 light:text-[#171513]"
              />
            </label>

            {valid
              ? <p className="text-xs font-bold text-green-400 light:text-green-700">Nouvelle fin : {fmtEnd(newEnd)}</p>
              : <p className="text-xs font-bold text-amber-300 light:text-amber-700">{maxAdd < 1 ? 'Le maximum est déjà atteint.' : `Choisis entre 1 et ${maxAdd} h.`}</p>}

            <input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={secondsLeft > 0}
              maxLength={64}
              placeholder="Code Fondateur"
              autoComplete="off"
              data-testid="founder-extend-code"
              className="w-full min-h-[48px] px-4 rounded-xl bg-black light:bg-white border border-[#D4AF37]/50 text-center text-lg tracking-wide text-gray-100 light:text-[#171513]"
            />
            {error && <div className="text-xs font-bold text-red-400 light:text-red-700">{error}{secondsLeft > 0 ? ` (${secondsLeft}s)` : ''}</div>}
            <button
              type="submit"
              data-testid="founder-extend-submit"
              disabled={busy || secondsLeft > 0 || !code.trim() || !valid}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] text-[#171513] font-black disabled:opacity-40 flex items-center justify-center gap-2"
            >
              {secondsLeft > 0 && <Lock className="w-4 h-4" />} Prolonger
            </button>
          </form>
        </div>,
        document.body
      )}
    </>
  );
};
