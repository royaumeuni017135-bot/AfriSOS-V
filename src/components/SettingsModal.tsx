import React from 'react';
import { lazyView } from '../utils/lazyView';
import { ThemeMode, TextSize, FontFamily } from '../utils/storage';
import { useAuth } from '../context/AuthContext';
import { useModuleRegistry } from '../context/ModuleRegistryContext';

const SettingsView = lazyView(() => import('./Views/SettingsView').then((m) => ({ default: m.SettingsView })));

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
      className="fixed inset-0 z-50 flex items-center justify-center p-0 desktop:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full h-full desktop:h-auto desktop:max-w-lg bg-[#050505] light:bg-[#FBF9F4] text-[#171513] dark:text-white border-0 desktop:border border-gray-800 light:border-[#E5E0D5] rounded-none desktop:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-full desktop:max-h-[92vh] animate-bottom-sheet afrisos-desktop-modal"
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
