import React from 'react';
import { Sparkles, RefreshCw } from 'lucide-react';
import { VersionData } from '../utils/pwa';

interface VersionUpdateBannerProps {
  versionData: VersionData;
  onApplyUpdate: () => void;
}

export const VersionUpdateBanner: React.FC<VersionUpdateBannerProps> = ({
  versionData,
  onApplyUpdate
}) => {
  return (
    <div className="sticky top-[53px] z-30 w-full bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black px-3 py-2 shadow-lg animate-in slide-in-from-top duration-300">
      <div className="flex items-center justify-between max-w-lg mx-auto text-xs font-semibold">
        <div className="flex items-center gap-2 pr-2">
          <Sparkles className="w-4 h-4 shrink-0 text-black animate-spin" />
          <div>
            <span className="font-extrabold block text-[11px]">🚀 Nouvelle version disponible ({versionData.version})</span>
            <span className="text-[10px] text-gray-900 opacity-90 line-clamp-1">Mise à jour AfriSOS instantanée.</span>
          </div>
        </div>
        <button
          onClick={onApplyUpdate}
          className="flex items-center gap-1 bg-black text-[#D4AF37] hover:bg-gray-900 px-3 py-1.5 rounded-xl font-bold text-[11px] shrink-0 shadow transition-all active:scale-95"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>
  );
};
