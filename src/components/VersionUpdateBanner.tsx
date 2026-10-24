import React from 'react';
import { RefreshCw } from 'lucide-react';
import { VersionData } from '../utils/pwa';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

interface VersionUpdateBannerProps {
  versionData: VersionData;
  onApplyUpdate: () => void;
}

export const VersionUpdateBanner: React.FC<VersionUpdateBannerProps> = ({
  versionData,
  onApplyUpdate
}) => {
  return (
    <div className="sticky top-[var(--afrisos-top-chrome-h,53px)] z-30 w-full bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37] text-black px-3 py-2 shadow-lg animate-in slide-in-from-top duration-300">
      <div className="flex items-center justify-between max-w-lg mx-auto text-xs font-semibold">
        <div className="flex items-center gap-2 pr-2">
          <div className="p-0.5 rounded-md bg-[#3A3A3A] light:bg-[#FAF7F0] border border-white/10 light:border-black/10 flex items-center justify-center shrink-0">
            <AfriSOSLogo variant="symbol" size="sm" animated={true} />
          </div>
          <div>
            <span className="font-extrabold block text-[11px]">🚀 AfriSOS {versionData.version} est disponible</span>
            <span className="text-[10px] text-gray-900 opacity-90 line-clamp-1">Cliquez pour appliquer la mise à jour instantanée.</span>
          </div>
        </div>
        <button
          onClick={onApplyUpdate}
          className="flex items-center gap-1 bg-black light:bg-[#FAF7F0] text-[#D4AF37] light:text-[#8C7322] hover:bg-gray-900 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] px-3 py-1.5 rounded-xl font-bold text-[11px] shrink-0 shadow transition-all active:scale-95"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>
  );
};
