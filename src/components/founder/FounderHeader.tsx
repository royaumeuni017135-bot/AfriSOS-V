import React from 'react';
import { Crown, Bell, AlertOctagon, LogOut, ArrowLeft } from 'lucide-react';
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
    <header className="w-full bg-gradient-to-r from-[#0C0F17] via-[#161B27] to-[#0C0F17] light:bg-[#FFFFFF] border-b border-[#D4AF37]/40 light:border-[#E5E0D5] px-3 sm:px-4 py-2.5 flex items-center justify-between shrink-0 shadow-[0_4px_20px_rgba(0,0,0,0.8)] light:shadow-sm z-30">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="p-1 rounded-lg bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
          <AfriSOSLogo variant="symbol" size="sm" />
        </div>
        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#2D220E] via-[#1C160B] to-[#0A0D14] border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.3)] shrink-0">
          <Crown className="w-4 h-4 text-[#D4AF37]" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xs sm:text-base font-black font-serif tracking-wide text-white light:text-[#171513] uppercase truncate">
              AfriSOS — Centre Fondateur
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] text-[8px] sm:text-[9px] font-mono font-extrabold uppercase shrink-0">
              ● ACCÈS SOUVERAIN VÉRIFIÉ
            </span>
          </div>
          <p className="text-[9px] sm:text-[10px] text-gray-400 light:text-[#6B6661] font-mono font-medium truncate">
            Centre de pilotage opérationnel & déploiement
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={() => setActiveTab('alerts')}
          className={`p-2 rounded-xl border text-xs flex items-center gap-1 transition-all relative ${
            activeTab === 'alerts'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
              : 'bg-gray-900/80 light:bg-[#FFFFFF] text-gray-300 light:text-[#171513] border-gray-700/60 light:border-[#E5E0D5] hover:text-white'
          }`}
          title="Alertes Fondateur"
        >
          <Bell className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-bold text-[11px]">Alertes</span>
          {criticalIncidentsCount > 0 && (
            <span className="w-2 h-2 rounded-full bg-red-500 absolute -top-0.5 -right-0.5 animate-ping" />
          )}
        </button>

        <button
          onClick={toggleGlobalCrisis}
          className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-extrabold text-xs transition-all ${
            globalCrisisMode 
              ? 'bg-red-600 text-white border-red-400 shadow-[0_0_20px_rgba(220,38,38,0.6)] animate-pulse' 
              : 'bg-red-500/10 text-red-500 border-red-500/30 hover:bg-red-500/20'
          }`}
        >
          <AlertOctagon className="w-3.5 h-3.5" />
          <span>{globalCrisisMode ? 'CODE ROUGE ACTIF' : 'CODE ROUGE'}</span>
        </button>

        <button
          onClick={onSignOut}
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 hover:bg-red-500/20 font-bold text-xs flex items-center gap-1.5 transition-all"
          title="Déconnexion"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline font-bold">Déconnexion</span>
        </button>

        <button
          onClick={onBack}
          className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] hover:brightness-110 text-black font-extrabold text-xs flex items-center gap-1 shadow-[0_0_15px_rgba(212,175,55,0.3)] transition-all active:scale-95 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-black" />
          <span className="hidden sm:inline font-black">← Retour à AfriSOS</span>
          <span className="sm:hidden font-black">← Retour</span>
        </button>
      </div>
    </header>
  );
};
