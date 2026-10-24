import React, { useState, useEffect } from 'react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import {
  HomeStudioService,
  DEFAULT_HOME_STUDIO_CONFIG,
  HomeNavigationConfig
} from '../../services/HomeStudioService';
import {
  NAV_TAB_ICONS,
  NAV_FOUNDER_MENU_ICONS,
  NAV_COLLAPSE_ICONS,
  NAV_TAB_ACTIVE_CLASS,
  NAV_TAB_INACTIVE_CLASS,
  getNavTabIconClass,
  NAV_UNREAD_BADGE_CLASS
} from './navSharedIcons';

export type MainTab = 'home' | 'map' | 'report' | 'sentinel' | 'alerts' | 'profile';

interface BottomNavProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  unreadAlertsCount?: number;
  isSuperFounder?: boolean;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
  overrideNavConfig?: HomeNavigationConfig;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount = 0,
  isSuperFounder = false,
  onOpenFounderTerritory,
  onOpenSovereignSignal,
  overrideNavConfig
}) => {
  const { isModuleVisible } = useModuleRegistry();
  const { systemConfig, updateSystemConfig } = useAuth();
  const [showFounderMenu, setShowFounderMenu] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isPopupBlockingNav, setIsPopupBlockingNav] = useState(false);
  const [studioNavConfig, setStudioNavConfig] = useState<HomeNavigationConfig>(
    DEFAULT_HOME_STUDIO_CONFIG.navigation
  );

  useEffect(() => {
    const unsub = HomeStudioService.subscribeConfig((cfg) => {
      if (cfg?.navigation) {
        setStudioNavConfig(cfg.navigation);
      }
    });
    return () => unsub();
  }, []);

  const activeNavConfig = overrideNavConfig || studioNavConfig;
  const navMode = activeNavConfig.mode === 'fixed' ? 'fixed' : 'floating';
  const showCollapseToggle = activeNavConfig.showCollapseToggle !== false;

  // Si le bouton de pliage est désactivé depuis le Studio, s'assurer que la barre reste dépliée
  useEffect(() => {
    if (!showCollapseToggle && isCollapsed) {
      setIsCollapsed(false);
    }
  }, [showCollapseToggle, isCollapsed]);

  // Synchroniser les variables CSS --afrisos-bottom-nav-h et --bottom-nav-h pour éviter tout chevauchement avec SOS et le contenu
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (isPopupBlockingNav) {
      root.style.setProperty('--afrisos-bottom-nav-h', '0px');
      root.style.setProperty('--bottom-nav-h', '0px');
      return;
    }
    const computedH = isCollapsed
      ? '36px'
      : navMode === 'fixed'
      ? (showCollapseToggle ? '84px' : '68px')
      : (showCollapseToggle ? '88px' : '72px');

    root.style.setProperty('--afrisos-bottom-nav-h', computedH);
    root.style.setProperty('--bottom-nav-h', computedH);

    return () => {
      root.style.setProperty('--afrisos-bottom-nav-h', '0px');
      root.style.setProperty('--bottom-nav-h', '0px');
    };
  }, [navMode, isCollapsed, showCollapseToggle, isPopupBlockingNav]);

  useEffect(() => {
    const handlePopupToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ isOpen?: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.isOpen === 'boolean') {
        setIsPopupBlockingNav(customEvent.detail.isOpen);
      }
    };
    window.addEventListener('afrisos:popup-toggle', handlePopupToggle);
    return () => window.removeEventListener('afrisos:popup-toggle', handlePopupToggle);
  }, []);

  const showHome = isModuleVisible('home', 'nav');
  const showMap = isModuleVisible('map', 'nav');
  const showReport = isModuleVisible('report', 'nav');
  const showSentinel = isModuleVisible('sentinel', 'nav');
  const showAlerts = isModuleVisible('alerts', 'nav');

  const handleDeactivateSovereign = async () => {
    if (window.confirm('Voulez-vous désactiver le bouton Signal Souverain ? Vous pourrez le réactiver depuis le tableau de bord.')) {
      await updateSystemConfig({ sovereignSignalEnabled: false });
      setShowFounderMenu(false);
    }
  };

  if (isPopupBlockingNav) {
    return null;
  }

  const isFixedMode = navMode === 'fixed';

  const HomeIcon = NAV_TAB_ICONS.home;
  const MapIcon = NAV_TAB_ICONS.map;
  const ReportIcon = NAV_TAB_ICONS.report;
  const SentinelIcon = NAV_TAB_ICONS.sentinel;
  const AlertsIcon = NAV_TAB_ICONS.alerts;

  const FounderReportIcon = NAV_FOUNDER_MENU_ICONS.report;
  const FounderSovereignIcon = NAV_FOUNDER_MENU_ICONS.sovereign;
  const FounderTerritoryIcon = NAV_FOUNDER_MENU_ICONS.territory;
  const FounderCloseIcon = NAV_FOUNDER_MENU_ICONS.close;

  const CollapseDownIcon = NAV_COLLAPSE_ICONS.down;
  const CollapseUpIcon = NAV_COLLAPSE_ICONS.up;

  return (
    <div
      data-testid="bottom-nav"
      className={`fixed bottom-0 left-0 right-0 z-20 flex flex-col items-center transition-all duration-300 desktop:hidden ${
        isCollapsed
          ? 'pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]'
          : isFixedMode
          ? 'pb-0'
          : 'pb-[max(0.35rem,env(safe-area-inset-bottom,0px))]'
      }`}
      data-nav-mode={navMode}
    >
      {/* Menu popup Founder (Uniquement si nav ouverte ou bouton seul) */}
      {!isCollapsed && showFounderMenu && isSuperFounder && (
        <div className="absolute bottom-22 left-1/2 -translate-x-1/2 bg-[#0C101A] light:bg-white border border-[#D4AF37]/50 rounded-2xl shadow-2xl p-2 w-64 z-30 animate-in fade-in slide-in-from-bottom-2 space-y-1">
          <div className="flex items-center justify-between px-2 py-1 border-b border-gray-800 light:border-gray-200">
            <div className="text-[10px] font-mono text-[#D4AF37] uppercase font-black">
              Centre de Contrôle Founder
            </div>
            <button 
              onClick={() => setShowFounderMenu(false)}
              className="p-1 rounded-full hover:bg-white/10 light:hover:bg-black/5 transition-colors"
              style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <FounderCloseIcon className="w-4 h-4 text-gray-400" />
            </button>
          </div>

          <button onClick={() => { setShowFounderMenu(false); onTabChange('report'); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors">
            <FounderReportIcon className="w-4 h-4 text-[#D4AF37]" />
            <span>Publier un signalement</span>
          </button>

          {systemConfig.sovereignSignalEnabled ? (
            <div className="space-y-1 pt-1 border-t border-gray-800/50 light:border-gray-200/50">
              <button onClick={() => { setShowFounderMenu(false); if (onOpenSovereignSignal) onOpenSovereignSignal(); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-black text-[#D4AF37] hover:bg-[#D4AF37]/10 flex items-center gap-2 transition-colors">
                <FounderSovereignIcon className="w-4 h-4 text-[#D4AF37]" />
                <span>Signal Souverain</span>
              </button>
              <button 
                onClick={handleDeactivateSovereign}
                className="w-full text-left px-3 py-1.5 rounded-lg text-[10px] font-bold text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors mt-1 opacity-70 hover:opacity-100"
              >
                <FounderCloseIcon className="w-3 h-3" />
                <span>Désactiver Signal Souverain</span>
              </button>
            </div>
          ) : (
            <button onClick={() => { setShowFounderMenu(false); if (onOpenFounderTerritory) onOpenFounderTerritory(); }} className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-white light:text-gray-900 hover:bg-gray-800 light:hover:bg-gray-100 flex items-center gap-2 transition-colors">
              <FounderTerritoryIcon className="w-4 h-4 text-[#D4AF37]" />
              <span>Territoires & Carte</span>
            </button>
          )}
        </div>
      )}

      {/* En mode fixe, la poignée de pliage se place juste au-dessus du bord supérieur de la barre */}
      {showCollapseToggle && isFixedMode && !isCollapsed && (
        <button
          onClick={() => setIsCollapsed(true)}
          className="px-3 py-0.5 rounded-t-xl bg-[#080A10] light:bg-[#FBF9F4] border-t border-x border-gray-800 light:border-[#D5CEBF] text-[#D4AF37] flex items-center justify-center shadow-md active:scale-95 transition-all -mb-px z-10"
          title="Réduire la barre"
          aria-label="Réduire la barre de navigation"
        >
          <CollapseDownIcon className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Barre de navigation : Mode Fixe en bas vs Mode Flottant */}
      <nav
        className={
          isFixedMode
            ? `w-full max-w-full bg-[#050505]/98 light:bg-[#FBF9F4]/98 backdrop-blur-md border-t border-gray-800/90 light:border-[#E5E0D5] pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom,0px))] px-3 sm:px-6 shadow-[0_-6px_25px_rgba(0,0,0,0.45)] transition-all duration-300 ${
                isCollapsed ? 'hidden' : 'flex justify-center'
              }`
            : `w-[calc(100%-1.5rem)] sm:w-[calc(100%-2.5rem)] max-w-md bg-[#050505]/95 light:bg-[#FBF9F4]/95 backdrop-blur-md border border-gray-800/80 light:border-[#E5E0D5] rounded-full py-1.5 px-2 sm:px-4 shadow-xl transition-all duration-300 ${
                isCollapsed ? 'hidden' : 'flex'
              }`
        }
      >
        <div className="flex items-center justify-between w-full max-w-md mx-auto relative h-12 px-1">
          {/* 1. Accueil */}
          {showHome && (
            <button onClick={() => onTabChange('home')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'home' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS}`}>
              <HomeIcon className={getNavTabIconClass(activeTab === 'home')} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[56px] text-center">Accueil</span>
            </button>
          )}
          {/* 2. Carte */}
          {showMap && (
            <button onClick={() => onTabChange('map')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'map' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS}`}>
              <MapIcon className={getNavTabIconClass(activeTab === 'map')} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[56px] text-center">Carte</span>
            </button>
          )}
          {/* 3. Signaler (Elevated Center Button) */}
          {showReport && (
            <div className="relative -top-5 flex flex-col items-center">
              <button
                data-testid="nav-report-button"
                onClick={() => {
                  if (isSuperFounder) setShowFounderMenu(prev => !prev);
                  else onTabChange('report');
                }}
                className={`flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#D4AF37] text-black shadow-lg shadow-black/40 border-4 border-[#050505] light:border-[#FBF9F4] transform transition-all active:scale-95 hover:bg-[#E6C65A] ${activeTab === 'report' ? 'ring-2 ring-[#D4AF37] scale-105' : ''}`}
                title="Publier un signalement"
              >
                <ReportIcon className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.2]" />
              </button>
              <span className={`text-[9.5px] sm:text-[10px] font-bold -mt-0.5 ${activeTab === 'report' ? 'text-[#D4AF37] light:text-[#A98720]' : 'text-gray-300 light:text-[#171513]'}`}>
                Signaler
              </span>
            </div>
          )}
          {/* 4. Sentinelles */}
          {showSentinel && (
            <button onClick={() => onTabChange('sentinel')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 transition-all ${activeTab === 'sentinel' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS}`}>
              <SentinelIcon className={getNavTabIconClass(activeTab === 'sentinel')} />
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[60px] text-center">Sentinelles</span>
            </button>
          )}
          {/* 5. Notifications */}
          {showAlerts && (
            <button onClick={() => onTabChange('alerts')} className={`flex flex-col items-center justify-center min-w-[50px] py-1 relative transition-all ${activeTab === 'alerts' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS}`}>
              <AlertsIcon className={getNavTabIconClass(activeTab === 'alerts')} />
              {unreadAlertsCount > 0 && <span className={NAV_UNREAD_BADGE_CLASS} />}
              <span className="text-[9.5px] sm:text-[10px] mt-0.5 font-medium tracking-tighter truncate max-w-[62px] text-center">Notifications</span>
            </button>
          )}
        </div>
      </nav>
      
      {/* Bouton de contrôle (Pliage/Dépliage en mode flottant ou quand la barre est pliée) */}
      {showCollapseToggle && (!isFixedMode || isCollapsed) && (
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`p-1.5 rounded-full bg-[#0A0A0A] light:bg-[#FBF9F4] border border-gray-700 light:border-[#D5CEBF] text-[#D4AF37] flex items-center justify-center shadow-lg active:scale-95 transition-all -mt-0.5 ${isCollapsed ? 'mb-1' : 'mb-0.5'}`}
          title={isCollapsed ? "Ouvrir la barre de navigation" : "Réduire la barre de navigation"}
          aria-label={isCollapsed ? "Ouvrir la barre de navigation" : "Réduire la barre de navigation"}
        >
          {isCollapsed ? <CollapseUpIcon className="w-4 h-4" /> : <CollapseDownIcon className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
};


