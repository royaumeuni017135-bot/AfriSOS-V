import React, { useEffect, useRef, useState } from 'react';
import { MoreVertical, Check } from 'lucide-react';

export interface StatusChoice { value: string; label: string; hint?: string }
export interface ExtraAction { label: string; onClick: () => void; danger?: boolean }

interface Props {
  current: string;
  choices: StatusChoice[];
  onPick: (value: string) => void | Promise<void>;
  extras?: ExtraAction[];
  label?: string;
  testId?: string;
}

/** Petit menu « ⋯ » du Fondateur : changer le statut (Actif, Maintenance, Bientôt, Masqué…) comme dans le centre de déploiement. */
export const StatusDotsMenu: React.FC<Props> = ({ current, choices, onPick, extras = [], label = 'Statut', testId }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, [open]);

  const pick = async (v: string) => {
    setBusy(true);
    try { await onPick(v); } finally { setBusy(false); setOpen(false); }
  };

  return (
    <div ref={ref} className="relative" data-founder-menu="true">
      <button type="button" aria-label={`${label} : options`} aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} data-testid={testId} className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center bg-black/55 text-white border border-white/20 cursor-pointer">
        <MoreVertical className="w-5 h-5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-[60] w-60 rounded-2xl bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/50 shadow-2xl p-1.5" onClick={(e) => e.stopPropagation()}>
          <p className="px-2.5 pt-1.5 pb-1 text-xs font-extrabold uppercase tracking-wider text-[var(--gold)]">{label}</p>
          {choices.map((c) => (
            <button key={c.value} type="button" role="menuitem" disabled={busy} onClick={() => pick(c.value)} className="w-full min-h-[44px] px-2.5 rounded-xl flex items-center gap-2 text-left hover:bg-[var(--gold)]/10 cursor-pointer disabled:opacity-50">
              <span className="w-4 shrink-0">{current === c.value && <Check className="w-4 h-4 text-emerald-500" />}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">{c.label}</span>
                {c.hint && <span className="block text-xs text-[var(--text-secondary)] leading-snug">{c.hint}</span>}
              </span>
            </button>
          ))}
          {extras.length > 0 && <div className="my-1 border-t border-[var(--card-border)]" />}
          {extras.map((x) => (
            <button key={x.label} type="button" role="menuitem" onClick={() => { setOpen(false); x.onClick(); }} className={`w-full min-h-[44px] px-2.5 rounded-xl text-left text-sm font-bold hover:bg-[var(--gold)]/10 cursor-pointer ${x.danger ? 'text-red-500' : ''}`}>{x.label}</button>
          ))}
        </div>
      )}
    </div>
  );
};
