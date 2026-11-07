import React from 'react';
import { VersionData } from '../utils/pwa';

interface VersionUpdateBannerProps {
  versionData: VersionData;
  onApplyUpdate: () => void;
  onDismiss?: () => void;
}

export const VersionUpdateBanner: React.FC<VersionUpdateBannerProps> = ({
  onApplyUpdate,
  onDismiss
}) => {
  return (
    <div
      role="status"
      data-testid="version-update-banner"
      className="fixed top-[var(--afrisos-top-chrome-h,53px)] left-0 right-0 z-40 w-full bg-[#141416]/95 light:bg-[#FAF8F5]/95 border-b border-gray-800 light:border-[#DCD6C8] text-gray-100 light:text-[#171513] px-3 py-1.5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 max-w-lg mx-auto text-xs">
        <span className="font-medium text-[11px] sm:text-xs truncate">
          Une nouvelle version d'AfriSOS est disponible
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onApplyUpdate}
            className="px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-white light:bg-[#171513] light:hover:bg-[#2C2824] light:text-[#FAF8F5] font-semibold text-[11px] transition-colors cursor-pointer"
          >
            Mettre à jour
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fermer"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-gray-400 hover:text-white light:text-[#57524D] light:hover:text-[#171513] hover:bg-white/10 light:hover:bg-black/5 text-xs transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

