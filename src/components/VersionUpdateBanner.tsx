import React, { useEffect } from 'react';
import { VersionData } from '../utils/pwa';

interface VersionUpdateBannerProps {
  versionData: VersionData;
  onApplyUpdate: () => void;
  onDismiss?: () => void;
}

/**
 * Bandeau de mise à jour : rouge vif, point d'exclamation qui clignote et légère vibration
 * (une seule fois, sur les téléphones qui le permettent) pour attirer l'attention.
 */
export const VersionUpdateBanner: React.FC<VersionUpdateBannerProps> = ({
  onApplyUpdate,
  onDismiss
}) => {
  useEffect(() => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([120, 80, 120]);
      }
    } catch { /* la vibration est facultative */ }
  }, []);

  return (
    <div
      role="status"
      data-testid="version-update-banner"
      className="fixed top-[var(--afrisos-top-chrome-h,53px)] left-0 right-0 z-[60] w-full bg-[#E11D2E] border-b border-[#9F1239] text-white px-3 py-2 shadow-lg afrisos-update-banner"
    >
      <style>{`
        @keyframes afrisosUpdateBlink { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .25; transform: scale(1.18); } }
        @keyframes afrisosUpdateGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,.55); } 50% { box-shadow: 0 0 0 7px rgba(255,255,255,0); } }
        .afrisos-update-bang { animation: afrisosUpdateBlink 1s ease-in-out infinite; }
        .afrisos-update-cta { animation: afrisosUpdateGlow 1.4s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) { .afrisos-update-bang, .afrisos-update-cta { animation: none; } }
      `}</style>
      <div className="flex items-center justify-between gap-2 max-w-lg mx-auto text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="afrisos-update-bang w-6 h-6 rounded-full bg-white text-[#E11D2E] font-black text-sm leading-none flex items-center justify-center shrink-0"
          >
            !
          </span>
          <span className="font-bold text-[11px] sm:text-xs truncate">
            Une nouvelle version d'AfriSOS est disponible
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onApplyUpdate}
            className="afrisos-update-cta px-3 py-1.5 rounded-lg bg-white font-black text-[11px] transition-colors cursor-pointer"
            style={{ color: '#111111', backgroundColor: '#FFFFFF' }}
          >
            Mettre à jour
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fermer"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 text-xs transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
