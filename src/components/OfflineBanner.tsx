import React, { useState, useEffect, useRef } from 'react';
import { WifiOff, Wifi, SignalLow, X } from 'lucide-react';

type BannerState = 'hidden' | 'offline' | 'slow' | 'restored';

interface NetworkConnection {
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getConnection(): NetworkConnection | undefined {
  if (typeof navigator === 'undefined') return undefined;
  const nav = navigator as Navigator & { connection?: NetworkConnection };
  return nav.connection;
}

function isSlowConnection(): boolean {
  const effectiveType = getConnection()?.effectiveType;
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

const AUTO_HIDE_MS: Record<Exclude<BannerState, 'hidden'>, number> = {
  offline: 4000,
  slow: 4000,
  restored: 3000,
};

export const OfflineBanner: React.FC = () => {
  const [state, setState] = useState<BannerState>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    if (isSlowConnection()) return 'slow';
    return 'hidden';
  });
  const hideTimerRef = useRef<number | null>(null);
  const wasOfflineRef = useRef<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const lastSlowNotifiedRef = useRef<boolean>(isSlowConnection());

  const scheduleAutoHide = (nextState: Exclude<BannerState, 'hidden'>) => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null;
      setState('hidden');
    }, AUTO_HIDE_MS[nextState]);
  };

  useEffect(() => {
    // Masquer automatiquement si l'état initial est visible (ex. lancement hors ligne)
    if (state !== 'hidden') {
      scheduleAutoHide(state);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const clearTimer = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    const showPopup = (nextState: Exclude<BannerState, 'hidden'>) => {
      setState(nextState);
      clearTimer();
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        setState('hidden');
      }, AUTO_HIDE_MS[nextState]);
    };

    const handleOffline = () => {
      wasOfflineRef.current = true;
      lastSlowNotifiedRef.current = false;
      showPopup('offline');
    };

    const handleOnline = () => {
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        showPopup('restored');
      } else if (isSlowConnection() && !lastSlowNotifiedRef.current) {
        lastSlowNotifiedRef.current = true;
        showPopup('slow');
      } else {
        clearTimer();
        setState('hidden');
      }
    };

    const handleConnectionChange = () => {
      if (!navigator.onLine) {
        if (!wasOfflineRef.current) {
          wasOfflineRef.current = true;
          showPopup('offline');
        }
        return;
      }
      const slow = isSlowConnection();
      if (slow && !lastSlowNotifiedRef.current) {
        lastSlowNotifiedRef.current = true;
        showPopup('slow');
      } else if (!slow) {
        lastSlowNotifiedRef.current = false;
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const conn = getConnection();
    conn?.addEventListener?.('change', handleConnectionChange);

    return () => {
      clearTimer();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      conn?.removeEventListener?.('change', handleConnectionChange);
    };
  }, []);

  if (state === 'hidden') return null;

  const config: Record<
    Exclude<BannerState, 'hidden'>,
    { label: string; className: string; Icon: React.FC<{ className?: string }> }
  > = {
    offline: {
      label: 'Pas de connexion',
      className: 'bg-[#1A0D0D]/95 text-red-100 border border-red-500/45 shadow-red-950/50',
      Icon: WifiOff,
    },
    slow: {
      label: 'Réseau faible',
      className: 'bg-[#221A08]/95 text-amber-100 border border-amber-400/45 shadow-amber-950/40',
      Icon: SignalLow,
    },
    restored: {
      label: 'Connexion rétablie',
      className: 'bg-[#082215]/95 text-emerald-100 border border-emerald-400/45 shadow-emerald-950/40',
      Icon: Wifi,
    },
  };

  const { label, className, Icon } = config[state];

  const handleDismiss = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setState('hidden');
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="fixed left-0 right-0 z-[9500] flex justify-center px-3 pointer-events-none"
      style={{ top: 'calc(max(env(safe-area-inset-top, 0px), var(--safe-top, 0px)) + 5.25rem)' }}
    >
      <div
        className={`pointer-events-auto inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-full backdrop-blur-md shadow-xl text-xs font-semibold leading-none animate-in fade-in slide-in-from-top-2 duration-200 max-w-[90vw] ${className}`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{label}</span>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Fermer l'alerte réseau"
          className="ml-0.5 p-0.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
