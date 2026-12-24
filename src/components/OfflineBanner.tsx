import React, { useState, useEffect, useRef } from 'react';
import { WifiOff, Wifi, SignalLow } from 'lucide-react';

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

export const OfflineBanner: React.FC = () => {
  const [state, setState] = useState<BannerState>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    if (isSlowConnection()) return 'slow';
    return 'hidden';
  });
  const restoreTimerRef = useRef<number | null>(null);
  const wasOfflineRef = useRef<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  useEffect(() => {
    const clearRestoreTimer = () => {
      if (restoreTimerRef.current !== null) {
        window.clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = null;
      }
    };

    const handleOffline = () => {
      clearRestoreTimer();
      wasOfflineRef.current = true;
      setState('offline');
    };

    const handleOnline = () => {
      clearRestoreTimer();
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setState('restored');
        restoreTimerRef.current = window.setTimeout(() => {
          restoreTimerRef.current = null;
          setState(isSlowConnection() ? 'slow' : 'hidden');
        }, 3000);
      } else {
        setState(isSlowConnection() ? 'slow' : 'hidden');
      }
    };

    const handleConnectionChange = () => {
      if (!navigator.onLine) {
        clearRestoreTimer();
        wasOfflineRef.current = true;
        setState('offline');
        return;
      }
      if (restoreTimerRef.current !== null) return;
      setState(isSlowConnection() ? 'slow' : 'hidden');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const conn = getConnection();
    conn?.addEventListener?.('change', handleConnectionChange);

    return () => {
      clearRestoreTimer();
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
      className: 'bg-[#7F1D1D] text-white border-b border-red-950/40',
      Icon: WifiOff,
    },
    slow: {
      label: 'Réseau faible',
      className: 'bg-[#FEF3C7] text-[#6B4200] border-b border-amber-700/30',
      Icon: SignalLow,
    },
    restored: {
      label: 'Connexion rétablie',
      className: 'bg-[#0F5132] text-white border-b border-emerald-950/30',
      Icon: Wifi,
    },
  };

  const { label, className, Icon } = config[state];

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="fixed top-0 left-0 right-0 z-[9500] pointer-events-none"
      style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), var(--safe-top, 0px))' }}
    >
      <div
        className={`h-[30px] w-full flex items-center justify-center gap-1.5 px-3 text-xs font-semibold leading-none shadow-sm ${className}`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </div>
    </div>
  );
};
