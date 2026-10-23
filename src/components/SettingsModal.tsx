import React from 'react';
import { SettingsView } from './Views/SettingsView';
import { ThemeMode, TextSize, FontFamily } from '../utils/storage';
import { useAuth } from '../context/AuthContext';
import { useModuleRegistry } from '../context/ModuleRegistryContext';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  textSize: TextSize;
  onSelectTextSize: (size: TextSize) => void;
  fontFamily: FontFamily;
  onSelectFontFamily: (font: FontFamily) => void;
  onOpenFounderDashboard?: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  theme,
  onSelectTheme,
  textSize,
  onSelectTextSize,
  fontFamily,
  onSelectFontFamily,
  onOpenFounderDashboard,
  onOpenHelp,
  onOpenSupportChat,
  deferredPrompt,
  onInstallPwa
}) => {
  const { user } = useAuth();
  const { isSuperFounder } = useModuleRegistry();

  if (!isOpen) return null;

  return (
    <div 
      data-desktop-overlay="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 desktop:pl-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      style={{ paddingLeft: '24px' }}
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFFFF] text-[#171513] dark:text-white border border-gray-800 light:border-[#E5E0D5] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-bottom-sheet afrisos-desktop-modal"
        style={{ marginLeft: 'max(24px, auto)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <SettingsView
            user={user}
            theme={theme}
            onSelectTheme={onSelectTheme}
            textSize={textSize}
            onSelectTextSize={onSelectTextSize}
            fontFamily={fontFamily}
            onSelectFontFamily={onSelectFontFamily}
            onBack={onClose}
            isSuperFounder={isSuperFounder}
            onOpenFounderDashboard={onOpenFounderDashboard}
            onOpenHelp={onOpenHelp}
            onOpenSupportChat={onOpenSupportChat}
            deferredPrompt={deferredPrompt}
            onInstallPwa={onInstallPwa}
            isModal={true}
          />
        </div>
      </div>
    </div>
  );
};
