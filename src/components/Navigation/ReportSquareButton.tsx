import React, { useState } from 'react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import {
  NAV_TAB_ICONS,
  NAV_FOUNDER_MENU_ICONS
} from './navSharedIcons';

interface ReportSquareButtonProps {
  onOpenReport: () => void;
  isSuperFounder?: boolean;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
}

export const ReportSquareButton: React.FC<ReportSquareButtonProps> = ({
  onOpenReport,
  isSuperFounder = false,
  onOpenFounderTerritory,
  onOpenSovereignSignal
}) => {
  const { isModuleVisible } = useModuleRegistry();
  const { systemConfig, updateSystemConfig } = useAuth();
  const [showFounderMenu, setShowFounderMenu] = useState(false);

  const showReport = isModuleVisible('report', 'nav');

  const handleDeactivateSovereign = async () => {
    if (window.confirm('Voulez-vous désactiver le bouton Signal Souverain ? Vous pourrez le réactiver depuis le tableau de bord.')) {
      await updateSystemConfig({ sovereignSignalEnabled: false });
      setShowFounderMenu(false);
    }
  };

  if (!showReport) {
    return null;
  }

  const ReportIcon = NAV_TAB_ICONS.report;
  const FounderReportIcon = NAV_FOUNDER_MENU_ICONS.report;
  const FounderSovereignIcon = NAV_FOUNDER_MENU_ICONS.sovereign;
  const FounderTerritoryIcon = NAV_FOUNDER_MENU_ICONS.territory;
  const FounderCloseIcon = NAV_FOUNDER_MENU_ICONS.close;

  return (
    <div className="relative shrink-0 desktop:hidden">
      <button
        type="button"
        data-testid="nav-report-button"
        onClick={() => {
          if (isSuperFounder) {
            setShowFounderMenu(prev => !prev);
          } else {
            onOpenReport();
          }
        }}
        className="min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#E2B83C] light:from-[#B8902B] light:to-[#C69C31] hover:from-[#E2B83C] hover:to-[#F5D061] light:hover:from-[#C69C31] light:hover:to-[#D4AF37] text-[#1B1712] border border-[#F5D061]/60 light:border-[#8C7322]/40 shadow-md shadow-[#D4AF37]/20 light:shadow-amber-900/10 flex flex-col items-center justify-center transition-all active:scale-95 cursor-pointer"
        title="Signaler un incident"
        aria-label="Signaler"
      >
        <ReportIcon className="w-5 h-5 stroke-[2.2] text-[#1B1712]" />
        <span className="text-[9px] font-black leading-none mt-0.5 tracking-tight text-[#1B1712]">
          Signaler
        </span>
      </button>

      {showFounderMenu && isSuperFounder && (
        <div
          data-testid="report-founder-menu"
          className="absolute top-12 right-0 bg-[#0C101A] light:bg-white border border-[#D4AF37]/50 rounded-2xl shadow-2xl p-2 w-64 z-50 animate-in fade-in slide-in-from-top-2 space-y-1"
        >
          <div className="flex items-center justify-between px-2 py-1 border-b border-gray-800 light:border-gray-200">
            <div className="text-[10px] font-mono text-[#D4AF37] uppercase font-black">
              Centre de Contrôle Founder
            </div>
            <button
              type="button"
              onClick={() => setShowFounderMenu(false)}
              className="p-1 rounded-full hover:bg-white/10 light:hover:bg-black/5 transition-colors"
              style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <FounderCloseIcon className="w-4 h-4 text-gray-400" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowFounderMenu(false);
              onOpenReport();
            }}
            className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors"
          >
            <FounderReportIcon className="w-4 h-4 text-[#D4AF37]" />
            <span>Publier un signalement</span>
          </button>

          {systemConfig?.sovereignSignalEnabled ? (
            <div className="space-y-1 pt-1 border-t border-gray-800/50 light:border-gray-200/50">
              <button
                type="button"
                onClick={() => {
                  setShowFounderMenu(false);
                  if (onOpenSovereignSignal) onOpenSovereignSignal();
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-black text-[#D4AF37] hover:bg-[#D4AF37]/10 flex items-center gap-2 transition-colors"
              >
                <FounderSovereignIcon className="w-4 h-4 text-[#D4AF37]" />
                <span>Signal Souverain</span>
              </button>
              <button
                type="button"
                onClick={handleDeactivateSovereign}
                className="w-full text-left px-3 py-1.5 rounded-lg text-[10px] font-bold text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors mt-1 opacity-70 hover:opacity-100"
              >
                <FounderCloseIcon className="w-3 h-3" />
                <span>Désactiver Signal Souverain</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowFounderMenu(false);
                if (onOpenFounderTerritory) onOpenFounderTerritory();
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors"
            >
              <FounderTerritoryIcon className="w-4 h-4 text-[#D4AF37]" />
              <span>Territoires & Carte</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
