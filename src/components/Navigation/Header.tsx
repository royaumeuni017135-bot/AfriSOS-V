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
  ShieldCheck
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
  theme,
  onToggleTheme,
  deferredPrompt,
  onInstallPwa
}) => {
  const [showCityMenu, setShowCityMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#000000]/90 dark:bg-[#000000]/95 light:bg-[#F5F1E6]/90 border-b border-[#D4AF37]/20 light:border-[#D4AF37]/30 px-3 py-2.5 transition-colors">
      <div className="flex items-center justify-between w-full max-w-lg mx-auto">
        
        {/* Brand Logo & Version */}
        <div className="flex items-center gap-2">
          <AfriSOSLogo 
            variant="symbol" 
            theme={theme === 'light' ? 'light' : 'dark'} 
            size="sm" 
            animated={false} 
          />

          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-black text-base tracking-wider text-white dark:text-white light:text-gray-900 font-serif">
                AFRI<span className="text-[#D4AF37]">SOS</span>
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] font-semibold border border-[#D4AF37]/30">
                v1.0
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
                  <div className="absolute left-0 mt-1.5 w-48 z-50 rounded-2xl bg-[#121212] light:bg-white border border-[#D4AF37]/30 light:border-gray-200 shadow-xl py-1.5 overflow-hidden animate-in fade-in slide-in-from-top-2">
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

          {/* Founder Dashboard Link - Visible only when logged in as founder */}
          {onOpenFounderDashboard && (
            <button
              onClick={onOpenFounderDashboard}
              className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-colors relative"
              title="Tableau de bord Fondateur"
            >
              <Crown className="w-4 h-4" />
            </button>
          )}

          {/* Sentinel Hub Link */}
          {onOpenSentinelHub && (
            <button
              onClick={onOpenSentinelHub}
              className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-colors relative"
              title="Hub Officiel des Sentinelles"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          )}

          {/* Intelligence Engine Link */}
          {onOpenIntelligence && (
            <button
              onClick={onOpenIntelligence}
              className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-colors relative"
              title="AfriSOS Intelligence — Situations & Corrélation"
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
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

          {/* Settings Button */}
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-xl bg-gray-800/60 light:bg-gray-200/80 text-gray-300 light:text-gray-700 hover:text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors"
            title="Paramètres & Configuration"
          >
            <Settings className="w-4 h-4 text-[#D4AF37]" />
          </button>
        </div>

      </div>
    </header>
  );
};
