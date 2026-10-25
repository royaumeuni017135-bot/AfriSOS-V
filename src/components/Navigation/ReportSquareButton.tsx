import React, { useState } from 'react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { NAV_TAB_ICONS } from './navSharedIcons';
import { FounderReportChoiceMenu } from './FounderReportChoiceMenu';

interface ReportSquareButtonProps {
  onOpenReport: () => void;
  isSuperFounder?: boolean;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
}

export const ReportSquareButton: React.FC<ReportSquareButtonProps> = ({
  onOpenReport,
  isSuperFounder = false,
  onOpenSovereignSignal
}) => {
  const { isModuleVisible } = useModuleRegistry();
  const { systemConfig, updateSystemConfig } = useAuth();
  const [showFounderMenu, setShowFounderMenu] = useState(false);

  const showReport = isModuleVisible('report', 'nav');
  const isSovereignSignalEnabled = systemConfig?.sovereignSignalEnabled !== false;

  if (!showReport) {
    return null;
  }

  const ReportIcon = NAV_TAB_ICONS.report;

  return (
    <div className="relative shrink-0 desktop:hidden">
      <button
        type="button"
        data-testid="nav-report-button"
        onClick={() => {
          if (isSuperFounder && onOpenSovereignSignal && isSovereignSignalEnabled) {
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

      {onOpenSovereignSignal && (
        <FounderReportChoiceMenu
          isOpen={showFounderMenu}
          isSuperFounder={isSuperFounder}
          sovereignSignalEnabled={isSovereignSignalEnabled}
          onClose={() => setShowFounderMenu(false)}
          onSelectIncidentReport={onOpenReport}
          onSelectSovereignSignal={onOpenSovereignSignal}
          onDisableSovereignSignal={
            updateSystemConfig
              ? () => updateSystemConfig({ sovereignSignalEnabled: false })
              : undefined
          }
          mode="popover-top"
        />
      )}
    </div>
  );
};
