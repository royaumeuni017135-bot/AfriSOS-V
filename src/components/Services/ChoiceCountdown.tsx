import React, { useEffect, useState } from 'react';
import { choiceSecondsLeft, fmtCountdown } from '../../shared/partnerChoice';

/** Compte à rebours du délai de priorité (cercle + minutes). */
export default function ChoiceCountdown({ expiresAt, totalSec, label }: { expiresAt: string; totalSec: number; label?: string }) {
  const [left, setLeft] = useState(() => choiceSecondsLeft(expiresAt));
  useEffect(() => {
    setLeft(choiceSecondsLeft(expiresAt));
    const t = setInterval(() => setLeft(choiceSecondsLeft(expiresAt)), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  const pct = totalSec > 0 ? Math.min(1, left / totalSec) : 0;
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div data-testid="choice-countdown" className="flex items-center gap-3">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="5" />
        <circle cx="28" cy="28" r={r} fill="none" stroke="#D4AF37" strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 28 28)" />
      </svg>
      <div>
        <p className="text-lg font-extrabold font-mono text-[#D4AF37]">{fmtCountdown(left)}</p>
        <p className="text-[10px] opacity-80">{left > 0 ? (label || 'pour que le prestataire réponde') : 'Délai terminé'}</p>
      </div>
    </div>
  );
}
