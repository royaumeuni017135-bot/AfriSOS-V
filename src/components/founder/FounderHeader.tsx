import React from 'react';
import { Bell, AlertOctagon, LogOut, ArrowLeft } from 'lucide-react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FounderTab } from './founderTypes';

interface FounderHeaderProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount: number;
  globalCrisisMode: boolean;
  toggleGlobalCrisis: () => void;
  onSignOut: () => void;
  onBack: () => void;
}

export const FounderHeader: React.FC<FounderHeaderProps> = ({
  activeTab,
  setActiveTab,
  criticalIncidentsCount,
  globalCrisisMode,
  toggleGlobalCrisis,
  onSignOut,
  onBack
}) => {
  return (
    <header className="w-full bg-[#0C0F17] light:bg-[#FFFFFF] border-b border-[#D4AF37]/40 light:border-[#E5E0D5] px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between shrink-0 shadow-md light:shadow-sm z-30 transition-colors">
      {/* Brand & Identity (No decorative crown, title naturally adjacent to logo) */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 mr-2">
        <div className="p-1 sm:p-1.5 rounded-xl bg-black/40 light:bg-[#F7F4EC] border border-[#D4AF37]/40 light:border-[#E5E0D5] flex items-center justify-center shrink-0 shadow-sm">
          <AfriSOSLogo variant="symbol" size="sm" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <h1 className="text-xs sm:text-base font-black font-serif tracking-wide text-white light:text-[#171513] uppercase truncate">
              AfriSOS — Centre Fondateur
            </h1>
            <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#8A6A12] text-[8px] sm:text-[9px] font-mono font-extrabold uppercase shrink-0 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 inline-block" />
              <span>ACCÈS SOUVERAIN VÉRIFIÉ</span>
            </span>
          </div>
          <p className="hidden sm:block text-[9px] sm:text-[10px] text-gray-400 light:text-[#6B6661] font-mono font-medium truncate">
            Centre de pilotage opérationnel & déploiement
          </p>
        </div>
      </div>

      {/* Action Controls (All strictly functional, >=44px touch targets on Android) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Notifications / Alerts Button */}
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`p-2 sm:px-2.5 sm:py-2 rounded-xl border text-xs flex items-center gap-1.5 transition-all relative min-h-[44px] min-w-[44px] justify-center ${
            activeTab === 'alerts'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black shadow-sm'
              : 'bg-white/5 light:bg-[#FAF7F0] text-gray-300 light:text-[#171513] border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50'
          }`}
          title="Alertes & Notifications Fondateur"
          aria-label="Alertes Fondateur"
        >
          <Bell className="w-4 h-4 text-[#D4AF37] light:text-[#8A6A12]" />
          <span className="hidden md:inline font-bold text-[11px]">Alertes</span>
          {criticalIncidentsCount > 0 && (
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 absolute top-1.5 right-1.5 ring-2 ring-[#0C0F17] light:ring-white animate-pulse" />
          )}
        </button>

        {/* Global Crisis (Code Rouge) - Large screens */}
        <button
          type="button"
          onClick={toggleGlobalCrisis}
          className={`hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-xl border font-mono font-extrabold text-xs transition-all min-h-[44px] ${
            globalCrisisMode 
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
              : 'bg-red-500/10 text-red-500 border-red-500/30 hover:bg-red-500/20'
          }`}
        >
          <AlertOctagon className="w-4 h-4" />
          <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
        </button>

        {/* Déconnexion Button */}
        <button
          type="button"
          onClick={onSignOut}
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 font-bold text-xs flex items-center gap-1.5 transition-all min-h-[44px] min-w-[44px] justify-center"
          title="Déconnexion sécurisée"
          aria-label="Déconnexion"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline font-bold">Déconnexion</span>
        </button>

        {/* Retour Button */}
        <button
          type="button"
          onClick={onBack}
          className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-105 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4 text-black shrink-0" />
          <span className="hidden sm:inline font-black">Retour à AfriSOS</span>
          <span className="sm:hidden font-black">Retour</span>
        </button>
      </div>
    </header>
  );
};
