import React, { useState } from 'react';
import { 
  ShieldAlert, 
  MapPin, 
  Bot, 
  Inbox, 
  Moon, 
  Sun, 
  Download,
  ChevronDown,
  Sparkles
} from 'lucide-react';
import { CityPreset } from '../../types';
import { CITY_PRESETS } from '../../data/mockData';

interface HeaderProps {
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  unreadNotifsCount: number;
  onOpenInbox: () => void;
  onOpenCopilot: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  deferredPrompt: any;
  onInstallPwa: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedCity,
  onCityChange,
  unreadNotifsCount,
  onOpenInbox,
  onOpenCopilot,
  theme,
  onToggleTheme,
  deferredPrompt,
  onInstallPwa
}) => {
  const [showCityMenu, setShowCityMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#0B0F17]/90 dark:bg-[#0B0F17]/95 light:bg-[#FBF9F5]/90 border-b border-gray-800/60 light:border-gray-200/80 px-3 py-2.5 transition-colors">
      <div className="flex items-center justify-between w-full max-w-lg mx-auto">
        
        {/* Brand Logo & Version */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#2A200B] to-[#141822] border border-[#D4AF37]/50 shadow-md shadow-[#D4AF37]/10">
            <ShieldAlert className="w-5 h-5 text-[#D4AF37]" />
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4AF37] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F3C649]"></span>
            </span>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-lg tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#FFF0B3] font-serif">
                AfriSOS
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-semibold border border-[#D4AF37]/30">
                BETA
              </span>
            </div>
            
            {/* City Selector trigger */}
            <div className="relative">
              <button
                onClick={() => setShowCityMenu(!showCityMenu)}
                className="flex items-center gap-1 text-[11px] font-medium text-gray-300 dark:text-gray-300 light:text-gray-700 hover:text-[#D4AF37] transition-colors"
              >
                <MapPin className="w-3 h-3 text-[#D4AF37]" />
                <span>{selectedCity.flag} {selectedCity.name}</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>

              {/* City Dropdown Menu */}
              {showCityMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowCityMenu(false)} 
                  />
                  <div className="absolute left-0 mt-1.5 w-48 z-50 rounded-2xl bg-[#141A26] light:bg-white border border-gray-700 light:border-gray-200 shadow-xl py-1.5 overflow-hidden animate-in fade-in slide-in-from-top-2">
                    <div className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider text-gray-400 border-b border-gray-800 light:border-gray-100">
                      Changer de ville
                    </div>
                    {CITY_PRESETS.map((city) => (
                      <button
                        key={city.id}
                        onClick={() => {
                          onCityChange(city);
                          setShowCityMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                          selectedCity.id === city.id
                            ? 'bg-[#D4AF37]/15 text-[#D4AF37] font-bold'
                            : 'text-gray-200 light:text-gray-800 hover:bg-gray-800/50 light:hover:bg-gray-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span>{city.flag}</span>
                          <span>{city.name}</span>
                        </span>
                        <span className="text-[10px] text-gray-500 font-mono">{city.country}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quick Action Icons */}
        <div className="flex items-center gap-1">
          {/* PWA Install Button if prompt available */}
          {deferredPrompt && (
            <button
              onClick={onInstallPwa}
              className="flex items-center gap-1 text-[10px] font-bold px-2 py-1.5 rounded-lg bg-[#D4AF37] text-black hover:bg-[#F3C649] transition-all shadow-sm active:scale-95"
              title="Installer l'application PWA"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Installer</span>
            </button>
          )}

          {/* Copilot Assistant Link */}
          <button
            onClick={onOpenCopilot}
            className="p-2 rounded-xl bg-gray-800/60 light:bg-gray-200/80 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors relative"
            title="AfriSOS Copilot IA"
          >
            <Bot className="w-4 h-4 text-[#D4AF37]" />
            <Sparkles className="w-2.5 h-2.5 text-[#F3C649] absolute top-1 right-1" />
          </button>

          {/* Inbox Link */}
          <button
            onClick={onOpenInbox}
            className="p-2 rounded-xl bg-gray-800/60 light:bg-gray-200/80 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors relative"
            title="Boîte de réception"
          >
            <Inbox className="w-4 h-4" />
            {unreadNotifsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          {/* Theme Toggle Button */}
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-xl bg-gray-800/60 light:bg-gray-200/80 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] transition-colors"
            title={theme === 'dark' ? 'Basculer en thème clair' : 'Basculer en thème sombre'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F3C649]" />
            ) : (
              <Moon className="w-4 h-4 text-gray-800" />
            )}
          </button>
        </div>

      </div>
    </header>
  );
};
