import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const TRIGGER_PX = 70;
const MAX_PULL_PX = 110;

/** Cherche le parent qui défile (ou null si c'est la page elle-même). */
const findScrollParent = (el: HTMLElement | null): HTMLElement | null => {
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
    node = node.parentElement;
  }
  return null;
};

const isAtTop = (el: HTMLElement | null) => {
  const parent = findScrollParent(el);
  return parent ? parent.scrollTop <= 0 : (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
};

/**
 * Tirer la page vers le bas pour l'actualiser.
 * Ne bloque jamais le défilement normal : le geste ne compte que si la page est tout en haut.
 */
export function usePullToRefresh(onRefresh: () => Promise<unknown> | unknown, enabled = true) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);
  const busyRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const run = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await onRefreshRef.current(); } catch { /* l'écran garde ses données précédentes */ }
    // petit délai pour que le retour visuel soit visible même si c'est instantané
    window.setTimeout(() => { busyRef.current = false; setBusy(false); setPull(0); pullRef.current = 0; }, 500);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const onStart = (e: TouchEvent) => {
      if (busyRef.current || e.touches.length !== 1) { startY.current = null; return; }
      startY.current = isAtTop(el) ? e.touches[0].clientY : null;
    };
    const onMove = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) { if (pullRef.current !== 0) { pullRef.current = 0; setPull(0); } return; }
      const value = Math.min(MAX_PULL_PX, dy * 0.5);
      pullRef.current = value;
      setPull(value);
    };
    const onEnd = () => {
      const reached = pullRef.current >= TRIGGER_PX * 0.5 + 10;
      startY.current = null;
      if (reached) { void run(); } else { pullRef.current = 0; setPull(0); }
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [enabled, run]);

  const indicator = (pull > 4 || busy) ? (
    <div
      aria-hidden="true"
      data-testid="pull-refresh-indicator"
      className="pointer-events-none fixed left-1/2 z-[70] -translate-x-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_6px_18px_rgba(0,0,0,0.25)] border border-[#EFE6CF]"
      style={{ top: `calc(var(--safe-top, 0px) + 70px + ${busy ? 20 : pull * 0.4}px)`, opacity: busy ? 1 : Math.min(1, pull / 40) }}
    >
      <RefreshCw className={`h-5 w-5 text-[#A47D18] ${busy ? 'animate-spin' : ''}`} style={busy ? undefined : { transform: `rotate(${pull * 4}deg)` }} />
    </div>
  ) : null;

  return { ref, indicator, refreshing: busy, refreshNow: run };
}

/** Petit bouton rond « Actualiser ». */
export const RefreshRoundButton: React.FC<{ onClick: () => void; spinning?: boolean; label?: string }> = ({ onClick, spinning = false, label = 'Actualiser' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={spinning}
    aria-label={label}
    title={label}
    data-testid="refresh-round-button"
    className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-full border border-white/15 light:border-[#E5E0D5] bg-white/5 light:bg-white text-[#D4AF37] light:text-[#A47D18] disabled:opacity-60 active:scale-95"
  >
    <RefreshCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} />
  </button>
);
