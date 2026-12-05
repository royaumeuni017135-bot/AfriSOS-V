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
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 8 });
  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const W = 212;
      const left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8));
      const top = Math.min(r.bottom + 4, Math.max(8, window.innerHeight - 260));
      setPos({ top, left });
    }
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    const shut = () => setOpen(false);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => {
      window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut); document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, [open]);

  const pick = async (v: string) => {
    setBusy(true);
    try { await onPick(v); } finally { setBusy(false); setOpen(false); }
  };

  return (
    <div ref={ref} className="relative" data-founder-menu="true">
      <button type="button" aria-label={`${label} : options`} aria-expanded={open} onClick={(e) => { e.stopPropagation(); toggle(); }} data-testid={testId} className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer">
        <span className="w-7 h-7 rounded-full flex items-center justify-center bg-black/55 text-white border border-white/20"><MoreVertical className="w-4 h-4" /></span>
      </button>
      {open && (
        <div role="menu" style={{ position: 'fixed', top: pos.top, left: pos.left, width: 212 }} className="z-[10050] rounded-2xl bg-[var(--card)] text-[var(--text-primary)] border border-[var(--gold)]/50 shadow-2xl p-2" onClick={(e) => e.stopPropagation()}>
          <p className="px-1 pb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--gold)] truncate">{label}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {choices.map((c) => (
              <button key={c.value} type="button" role="menuitem" title={c.hint} disabled={busy} onClick={() => pick(c.value)} className={`min-h-[44px] px-2 rounded-xl flex items-center justify-center gap-1 text-xs font-bold border cursor-pointer disabled:opacity-50 ${current === c.value ? 'border-emerald-500 bg-emerald-500/15' : 'border-[var(--card-border)] hover:bg-[var(--gold)]/10'}`}>
                {current === c.value && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                <span>{c.label}</span>
              </button>
            ))}
          </div>
          {extras.length > 0 && <div className="my-1.5 border-t border-[var(--card-border)]" />}
          {extras.map((x) => (
            <button key={x.label} type="button" role="menuitem" onClick={() => { setOpen(false); x.onClick(); }} className={`w-full min-h-[44px] px-2.5 rounded-xl text-left text-xs font-bold hover:bg-[var(--gold)]/10 cursor-pointer ${x.danger ? 'text-red-500' : ''}`}>{x.label}</button>
          ))}
        </div>
      )}
    </div>
  );
};
