import React, { useState } from 'react';
import { 
  MapPin, 
  Bot, 
  Inbox, 
  Moon, 
  Sun, 
  Download,
  ChevronDown,
  Sparkles,
  Crown,
  Settings,
  ShieldCheck,
  Bell,
  Menu
} from 'lucide-react';
import { CityPreset } from '../../types';
import { CITY_PRESETS } from '../../data/mockData';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';

import { ThemeMode } from '../../utils/storage';

interface HeaderProps {
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  unreadNotifsCount: number;
  onOpenInbox: () => void;
  onOpenCopilot: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenSettings?: () => void;
  onOpenDrawer?: () => void;
  theme: ThemeMode;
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
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenFounderDashboard,
  onOpenSettings,
  onOpenDrawer,
  theme,
  onToggleTheme,
  deferredPrompt,
  onInstallPwa
}) => {
  const [showCityMenu, setShowCityMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#050505]/95 light:bg-[#FBF9F4]/95 border-b border-gray-800/80 light:border-[#E5E0D5] px-3 py-2.5 transition-colors">
      <div className="flex items-center justify-between w-full max-w-lg mx-auto gap-2">
        
        {/* Brand Logo & City Selector */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Menu Drawer Toggle Button */}
          {onOpenDrawer && (
            <button
              onClick={onOpenDrawer}
              className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/50 transition-all shadow-sm active:scale-95 shrink-0 flex items-center justify-center"
              title="Ouvrir le menu principal"
              aria-label="Ouvrir le menu principal"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
          )}

          <button 
            onClick={onOpenDrawer} 
            className="flex items-center gap-2 min-w-0 text-left hover:opacity-90 transition-opacity"
            title="Ouvrir le menu principal"
          >
            <AfriSOSLogo 
              variant="symbol" 
              theme={theme === 'light' ? 'light' : 'dark'} 
              size="sm" 
              animated={false} 
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-base tracking-wider font-serif">
                  <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-white/5 text-gray-300 light:text-[#6B6661] font-semibold border border-white/10 light:border-[#E5E0D5] shrink-0">
                  v1.0
                </span>
              </div>
            </div>
          </button>

          {/* City Selector trigger */}
          <div className="relative shrink-0">
            <button
              onClick={() => setShowCityMenu(!showCityMenu)}
              className="flex items-center gap-1 text-[11px] font-medium text-gray-300 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] transition-colors truncate px-1.5 py-1 rounded-lg hover:bg-white/5 light:hover:bg-black/5"
            >
              <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
              <span className="truncate max-w-[80px] sm:max-w-none">{selectedCity.flag} {selectedCity.name}</span>
              <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
            </button>

              {/* City Dropdown Menu */}
              {showCityMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setShowCityMenu(false)} 
                  />
                  <div className="absolute left-0 mt-1.5 w-48 z-50 rounded-2xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl py-1.5 overflow-hidden animate-in fade-in slide-in-from-top-2">
                    <div className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider text-gray-400 light:text-[#8C867E] border-b border-gray-800 light:border-[#E5E0D5]">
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
                            : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#F5F2EB]'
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

        {/* Clean, Android-First Right Actions (Inbox & Settings) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* PWA Install Pill (Compact) */}
          {deferredPrompt && (
            <button
              onClick={onInstallPwa}
              className="flex items-center gap-1 text-[10px] font-bold px-2 py-1.5 rounded-xl bg-gray-800 light:bg-[#EFECE3] text-[#D4AF37] light:text-[#A98720] hover:bg-[#D4AF37] hover:text-black transition-all shadow-sm active:scale-95 shrink-0 border border-gray-700 light:border-[#E5E0D5]"
              title="Installer l'application PWA"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PWA</span>
            </button>
          )}

          {/* Centre de Notifications Link */}
          <button
            onClick={onOpenInbox}
            className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 transition-colors relative active:scale-95 shrink-0 shadow-sm"
            title="Centre de Notifications"
            aria-label="Centre de notifications"
          >
            <Bell className="w-4.5 h-4.5 text-gray-300 light:text-[#171513] hover:text-[#D4AF37]" />
            {unreadNotifsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white shadow-sm">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/50 transition-all shadow-sm active:scale-95 shrink-0 flex items-center justify-center"
            title="Paramètres & Configuration"
            aria-label="Paramètres"
          >
            <Settings className="w-4.5 h-4.5" />
          </button>
        </div>

      </div>
    </header>
  );
};
