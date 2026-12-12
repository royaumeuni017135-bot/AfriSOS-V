import React from 'react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { useSentinelAccess } from '../../hooks/useSentinelAccess';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { isSupremeFounder } from '../../config/founder';
import { MainTab } from './BottomNav';
import {
  NAV_TAB_ICONS,
  NAV_TAB_ACTIVE_CLASS,
  NAV_TAB_INACTIVE_CLASS,
  getNavTabIconClass,
  NAV_UNREAD_BADGE_CLASS
} from './navSharedIcons';

interface TopTabBarProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  unreadAlertsCount?: number;
}

export const TopTabBar: React.FC<TopTabBarProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount = 0
}) => {
  const { isModuleVisible, getModuleStatus, isSuperFounder: registryIsSuperFounder } = useModuleRegistry();
  const authCtx = useAuth() as { user?: any; firebaseUser?: any; isSuperFounder?: boolean };
  const { user, firebaseUser, isSuperFounder: authIsSuperFounder } = authCtx;

  const founderModeActive = useFounderModeActive();
  const isFounder = Boolean(
    founderModeActive && (
    authIsSuperFounder ||
    registryIsSuperFounder ||
    isSupremeFounder(firebaseUser || user) ||
    user?.role === 'FOUNDER' ||
    user?.role === 'SUPER_ADMIN')
  );
  const sentinelStatus = typeof getModuleStatus === 'function' ? getModuleStatus('sentinel') : 'ACTIVE';

  const showHome = isModuleVisible('home', 'nav') || true;
  const showMap = isModuleVisible('map', 'nav') || true;
  // Sentinelles n'existe que pour les personnes qui y ont droit
  const showSentinel = useSentinelAccess();
  const showAlerts = isModuleVisible('alerts', 'nav') || true;

  const HomeIcon = NAV_TAB_ICONS.home;
  const MapIcon = NAV_TAB_ICONS.map;
  const SentinelIcon = NAV_TAB_ICONS.sentinel;
  const AlertsIcon = NAV_TAB_ICONS.alerts;

  return (
    <nav
      data-testid="top-tab-bar"
      data-top-tab-bar="true"
      aria-label="Barre d'onglets principale"
      className="w-full bg-[#050505] light:bg-[#FBF9F4] border-b border-gray-800/80 light:border-[#E5E0D5] px-2 sm:px-4 desktop:hidden select-none"
    >
      <div className="flex items-stretch justify-around w-full max-w-2xl mx-auto h-[48px]">
        {/* 1. Accueil */}
        {showHome && (
          <button
            type="button"
            data-testid="top-tab-home"
            onClick={() => onTabChange('home')}
            className={`flex-1 flex flex-col items-center justify-center h-[48px] min-w-[56px] py-1 px-1 relative transition-colors cursor-pointer ${
              activeTab === 'home' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
            }`}
          >
            <HomeIcon className={getNavTabIconClass(activeTab === 'home')} />
            <span className="text-[10px] mt-0.5 font-semibold tracking-tighter truncate max-w-[72px] text-center">
              Accueil
            </span>
            {activeTab === 'home' && (
              <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-t-full bg-[#D4AF37] light:bg-[#A98720]" />
            )}
          </button>
        )}

        {/* 2. Carte */}
        {showMap && (
          <button
            type="button"
            data-testid="top-tab-map"
            onClick={() => onTabChange('map')}
            className={`flex-1 flex flex-col items-center justify-center h-[48px] min-w-[56px] py-1 px-1 relative transition-colors cursor-pointer ${
              activeTab === 'map' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
            }`}
          >
            <MapIcon className={getNavTabIconClass(activeTab === 'map')} />
            <span className="text-[10px] mt-0.5 font-semibold tracking-tighter truncate max-w-[72px] text-center">
              Carte
            </span>
            {activeTab === 'map' && (
              <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-t-full bg-[#D4AF37] light:bg-[#A98720]" />
            )}
          </button>
        )}

        {/* 3. Sentinelles */}
        {showSentinel && (
          <button
            type="button"
            data-testid="top-tab-sentinel"
            onClick={() => onTabChange('sentinel')}
            className={`flex-1 flex flex-col items-center justify-center h-[48px] min-w-[56px] py-1 px-1 relative transition-colors cursor-pointer ${
              activeTab === 'sentinel' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
            }`}
          >
            <SentinelIcon className={getNavTabIconClass(activeTab === 'sentinel')} />
            <span className="text-[10px] mt-0.5 font-semibold tracking-tighter truncate max-w-[76px] text-center">
              Sentinelles
            </span>
            {activeTab === 'sentinel' && (
              <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-t-full bg-[#D4AF37] light:bg-[#A98720]" />
            )}
          </button>
        )}

        {/* 4. Notifications */}
        {showAlerts && (
          <button
            type="button"
            data-testid="top-tab-alerts"
            onClick={() => onTabChange('alerts')}
            className={`flex-1 flex flex-col items-center justify-center h-[48px] min-w-[56px] py-1 px-1 relative transition-colors cursor-pointer ${
              activeTab === 'alerts' ? NAV_TAB_ACTIVE_CLASS : NAV_TAB_INACTIVE_CLASS
            }`}
          >
            <div className="relative flex items-center justify-center">
              <AlertsIcon className={getNavTabIconClass(activeTab === 'alerts')} />
              {unreadAlertsCount > 0 && (
                <span
                  data-testid="top-tab-alerts-badge"
                  className={`${NAV_UNREAD_BADGE_CLASS} -top-0.5 -right-1.5`}
                />
              )}
            </div>
            <span className="text-[10px] mt-0.5 font-semibold tracking-tighter truncate max-w-[80px] text-center">
              Notifications
            </span>
            {activeTab === 'alerts' && (
              <span className="absolute bottom-0 left-3 right-3 h-0.5 rounded-t-full bg-[#D4AF37] light:bg-[#A98720]" />
            )}
          </button>
        )}
      </div>
    </nav>
  );
};
