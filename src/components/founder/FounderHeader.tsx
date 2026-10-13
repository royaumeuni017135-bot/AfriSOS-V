import React, { useState, useRef, useEffect } from 'react';
import { 
  Bell, 
  AlertOctagon, 
  ArrowLeft, 
  Sun, 
  Moon, 
  KeyRound, 
  CheckCircle2, 
  ChevronRight, 
  Wallet, 
  ShieldCheck, 
  Flag, 
  Siren, 
  Wrench, 
  MessageSquare, 
  Briefcase,
  Crown
} from 'lucide-react';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { FounderTab } from './founderTypes';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';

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
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { counts } = useFounderPendingCounts();

  // Fermeture au clic extérieur ou touche Echap
  useEffect(() => {
    if (!isPanelOpen) return;
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) {
        setIsPanelOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPanelOpen]);

  // Back button is strictly hidden in Deployment Center (activeTab === 'deployment') so it only lives at the bottom of the page
  const isBackHidden = hideBackButton || activeTab === 'deployment';

  // Sources de notifications avec leur module respectif
  const sources = [
    {
      id: 'finance',
      label: 'Recharges Wallet',
      count: counts.finance,
      tab: 'finance' as FounderTab,
      icon: Wallet,
      color: 'text-emerald-500'
    },
    {
      id: 'sentinels',
      label: 'Candidatures sentinelles',
      count: counts.sentinels,
      tab: 'sentinels' as FounderTab,
      icon: ShieldCheck,
      color: 'text-[#D4AF37]'
    },
    {
      id: 'moderation',
      label: 'Publications signalées',
      count: counts.moderation,
      tab: 'moderation' as FounderTab,
      icon: Flag,
      color: 'text-amber-500'
    },
    {
      id: 'emergency',
      label: 'Incidents critiques actifs',
      count: counts.emergency,
      tab: 'emergency' as FounderTab,
      icon: Siren,
      color: 'text-red-500'
    },
    {
      id: 'services',
      label: 'Dépannages',
      count: counts.services,
      tab: 'services' as FounderTab,
      icon: Wrench,
      color: 'text-blue-500'
    },
    {
      id: 'feedback',
      label: 'Support & Retours citoyens',
      count: counts.feedback,
      tab: 'support' as FounderTab,
      icon: MessageSquare,
      color: 'text-purple-500'
    },
    {
      id: 'business',
      label: 'Abonnements',
      count: counts.business,
      tab: 'business' as FounderTab,
      icon: Briefcase,
      color: 'text-indigo-500'
    }
  ];

  // Règle 1 : Ligne à 0 masquée
  const visibleSources = sources.filter(s => s.count > 0);

  // Règle 4 : Le total du badge doit égaler la somme exacte des lignes du panneau
  const badgeTotal = visibleSources.reduce((acc, curr) => acc + curr.count, 0);

  return (
    <header className="w-full bg-white dark:bg-[#0C0F17] border-b border-[#E5E0D5] dark:border-[#D4AF37]/40 px-3.5 sm:px-6 py-3 flex items-center justify-between shrink-0 shadow-sm dark:shadow-md z-30 transition-colors">
      {/* Brand & Identity (No decorative crown, title naturally adjacent to logo) */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0 mr-3">
        <div className="p-1.5 sm:p-2 rounded-lg bg-[#FAF7F0] dark:bg-[#3A3A3A] border border-[#E5E0D5] dark:border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
          <AfriSOSLogo variant="symbol" size="sm" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h1 className="text-xs sm:text-base font-black font-serif tracking-wide text-[#171513] dark:text-white uppercase whitespace-nowrap">
              AfriSOS — Centre Fondateur
            </h1>
            <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] text-[8px] sm:text-[9px] font-mono font-extrabold uppercase shrink-0 flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 inline-block" />
              <span>ACCÈS SOUVERAIN VÉRIFIÉ</span>
            </span>
          </div>
          <p className="hidden sm:block text-[9px] sm:text-[10px] text-[#57524D] dark:text-gray-400 font-mono font-medium whitespace-nowrap mt-0.5">
            Centre de pilotage opérationnel & déploiement
          </p>
        </div>
      </div>

      {/* Action Controls (All strictly functional, >=44px touch targets on Android) */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Rubrique Gouvernance Direct Button */}
        <button
          type="button"
          onClick={() => setActiveTab('poles')}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border font-mono font-black text-xs transition-all min-h-[44px] cursor-pointer shadow-xs ${
            activeTab === 'poles' || activeTab === 'overview'
              ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-[0_0_12px_rgba(212,175,55,0.4)]'
              : 'bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/40 hover:bg-[#D4AF37] hover:text-black'
          }`}
          title="Accéder à la Rubrique Gouvernance"
        >
          <Crown className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Gouvernance</span>
        </button>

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

        {/* Notifications / Alerts Button (Cloche interactive avec panneau) */}
        <div className="relative" ref={panelRef}>
          <button
            type="button"
            onClick={() => setIsPanelOpen(prev => !prev)}
            className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border text-xs flex items-center gap-1.5 transition-all relative min-h-[44px] min-w-[44px] justify-center cursor-pointer ${
              isPanelOpen || activeTab === 'alerts'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-black shadow-sm'
                : 'bg-[#FAF7F0] dark:bg-white/5 text-[#171513] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50'
            }`}
            title="Alertes & Notifications Fondateur"
            aria-label="Alertes et notifications en attente"
            aria-expanded={isPanelOpen}
          >
            <Bell className={`w-3.5 h-3.5 ${isPanelOpen ? 'text-black' : 'text-[#8A6A12] dark:text-[#D4AF37]'}`} />
            <span className="hidden md:inline font-bold text-[10px]">Alertes</span>
            {badgeTotal > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white font-mono font-black text-[9px] flex items-center justify-center absolute -top-1.5 -right-1.5 ring-2 ring-white dark:ring-[#0C0F17] shadow-sm animate-pulse">
                {formatPendingBadge(badgeTotal)}
              </span>
            )}
          </button>

          {/* Panneau contextuel des notifications */}
          {isPanelOpen && (
            <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-24px)] bg-white dark:bg-[#0F141F] border border-[#E5E0D5] dark:border-[#D4AF37]/40 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Entête du panneau */}
              <div className="px-3.5 py-2.5 bg-[#FAF7F0] dark:bg-white/5 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#171513] dark:text-white">
                    Urgences & Attentes
                  </span>
                </div>
                {badgeTotal > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
                    {badgeTotal} au total
                  </span>
                )}
              </div>

              {/* Contenu : liste des sources > 0 ou « Rien en attente » */}
              {visibleSources.length === 0 ? (
                <div className="p-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-90" />
                  <p className="text-sm font-bold text-[#171513] dark:text-white">
                    Rien en attente
                  </p>
                  <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-1">
                    Toutes les demandes et alertes sont traitées.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E0D5] dark:divide-gray-800/60 max-h-[60vh] overflow-y-auto">
                  {visibleSources.map((source) => {
                    const Icon = source.icon;
                    return (
                      <button
                        key={source.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(source.tab);
                          setIsPanelOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-3.5 py-3 hover:bg-[#D4AF37]/10 dark:hover:bg-white/5 transition-colors text-left min-h-[44px] cursor-pointer group active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="p-1.5 rounded-lg bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 shrink-0">
                            <Icon className={`w-4 h-4 ${source.color}`} />
                          </div>
                          <span className="text-xs font-bold text-[#171513] dark:text-gray-200 group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] transition-colors truncate">
                            {source.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-red-500 text-white shadow-xs">
                            {source.count}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#57524D] dark:text-gray-500 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bas de panneau : accès direct au centre d'alertes */}
              <div className="p-2 bg-[#FAF7F0] dark:bg-black/30 border-t border-[#E5E0D5] dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('alerts');
                    setIsPanelOpen(false);
                  }}
                  className="w-full py-1.5 px-3 rounded-lg text-center text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15 transition-colors flex items-center justify-center gap-1.5 min-h-[32px] cursor-pointer"
                >
                  <span>Ouvrir le centre d'alertes global</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
