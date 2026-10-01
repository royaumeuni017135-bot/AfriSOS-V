import React from 'react';
import { Bell, AlertOctagon, ArrowLeft, Sun, Moon, KeyRound } from 'lucide-react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FounderTab } from './founderTypes';

interface FounderHeaderProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount: number;
  globalCrisisMode: boolean;
  toggleGlobalCrisis: () => void;
  founderTheme: 'light' | 'dark';
  toggleFounderTheme: () => void;
  onSignOut?: () => void;
  onBack: () => void;
  onOpenSecurity?: () => void;
  hideBackButton?: boolean;
}

export const FounderHeader: React.FC<FounderHeaderProps> = ({
  activeTab,
  setActiveTab,
  criticalIncidentsCount,
  globalCrisisMode,
  toggleGlobalCrisis,
  founderTheme,
  toggleFounderTheme,
  onBack,
  onOpenSecurity,
  hideBackButton = false
}) => {
  // Back button is strictly hidden in Deployment Center (activeTab === 'deployment') so it only lives at the bottom of the page
  const isBackHidden = hideBackButton || activeTab === 'deployment';

  return (
    <header className="w-full bg-white dark:bg-[#0C0F17] border-b border-[#E5E0D5] dark:border-[#D4AF37]/40 px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between shrink-0 shadow-sm dark:shadow-md z-30 transition-colors">
      {/* Brand & Identity (No decorative crown, title naturally adjacent to logo) */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 mr-2">
        <div className="p-1 sm:p-1.5 rounded-lg bg-[#FAF7F0] dark:bg-[#3A3A3A] border border-[#E5E0D5] dark:border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
          <AfriSOSLogo variant="symbol" size="sm" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <h1 className="text-xs sm:text-base font-black font-serif tracking-wide text-[#171513] dark:text-white uppercase truncate">
              AfriSOS — Centre Fondateur
            </h1>
            <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] text-[8px] sm:text-[9px] font-mono font-extrabold uppercase shrink-0 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 inline-block" />
              <span>ACCÈS SOUVERAIN VÉRIFIÉ</span>
            </span>
          </div>
          <p className="hidden sm:block text-[9px] sm:text-[10px] text-[#57524D] dark:text-gray-400 font-mono font-medium truncate">
            Centre de pilotage opérationnel & déploiement
          </p>
        </div>
      </div>

      {/* Action Controls (All strictly functional, >=44px touch targets on Android) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Global Crisis (Code Rouge) - Large screens */}
        <button
          type="button"
          onClick={toggleGlobalCrisis}
          className={`hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-xl border font-mono font-extrabold text-xs transition-all min-h-[44px] ${
            globalCrisisMode 
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
              : 'bg-red-500/10 text-red-600 dark:text-red-500 border-red-500/30 hover:bg-red-500/20'
          }`}
        >
          <AlertOctagon className="w-4 h-4" />
          <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
        </button>

        {/* Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleFounderTheme}
          className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-gray-800 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-[#D4AF37] hover:border-[#D4AF37] transition-all flex items-center gap-1.5 min-h-[44px] min-w-[44px] justify-center cursor-pointer shadow-2xs"
          title={founderTheme === 'light' ? 'Passer au thème sombre' : 'Passer au thème clair (officiel)'}
          aria-label="Basculer le thème"
        >
          {founderTheme === 'light' ? (
            <Moon className="w-4 h-4 text-[#8A6A12]" />
          ) : (
            <Sun className="w-4 h-4 text-[#D4AF37]" />
          )}
          <span className="hidden xl:inline text-[10px] font-mono font-bold">
            {founderTheme === 'light' ? 'Sombre' : 'Clair'}
          </span>
        </button>

        {/* Security & 2FA Passcode Button */}
        {onOpenSecurity && (
          <button
            type="button"
            onClick={onOpenSecurity}
            className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-gray-800 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-[#D4AF37] hover:border-[#D4AF37] transition-all flex items-center gap-1.5 min-h-[44px] min-w-[44px] justify-center cursor-pointer shadow-2xs"
            title="Sécurité & Code d'Accès Fondateur (2FA / Face ID)"
            aria-label="Sécurité et Code d'Accès"
          >
            <KeyRound className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <span className="hidden xl:inline text-[10px] font-mono font-bold">
              Sécurité 2FA
            </span>
          </button>
        )}

        {/* Notifications / Alerts Button (Compact, positioned to the right) */}
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`p-1.5 sm:px-2 sm:py-1.5 rounded-xl border text-xs flex items-center gap-1 transition-all relative min-h-[44px] min-w-[44px] justify-center ${
            activeTab === 'alerts'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black shadow-sm'
              : 'bg-[#FAF7F0] dark:bg-white/5 text-[#171513] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
          }`}
          title="Alertes & Notifications Fondateur"
          aria-label="Alertes Fondateur"
        >
          <Bell className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
          <span className="hidden md:inline font-bold text-[10px] text-[#171513] dark:text-gray-200">Alertes</span>
          {criticalIncidentsCount > 0 && (
            <span className="w-2 h-2 rounded-full bg-red-500 absolute top-1 right-1 ring-2 ring-white dark:ring-[#0C0F17] animate-pulse" />
          )}
        </button>

        {/* Retour Button (Strictly hidden in deployment center so it can be at the very bottom of the page) */}
        {!isBackHidden && (
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-105 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0 min-h-[44px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-black shrink-0" />
            <span className="hidden sm:inline font-black">Retour à AfriSOS</span>
            <span className="sm:hidden font-black">Retour</span>
          </button>
        )}
      </div>
    </header>
  );
};
