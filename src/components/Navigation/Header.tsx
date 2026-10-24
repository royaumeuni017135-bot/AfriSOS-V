import React from 'react';
import { 
  MapPin, 
  Download,
  Settings,
  Menu,
  Clock,
  Smartphone
} from 'lucide-react';
import { CityPreset } from '../../types';
import { PublicationService } from '../../services/PublicationService';
import { ThemeMode } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { UserAvatar } from '../shared/UserAvatar';
import { ReportSquareButton } from './ReportSquareButton';

interface HeaderProps {
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  criticalAlertsCount?: number;
  activeAlertsCount?: number;
  unreadNotifsCount?: number;
  onOpenInbox?: () => void;
  onOpenCopilot?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenFounderApp?: () => void;
  isSuperFounder?: boolean;
  onOpenSettings?: () => void;
  onOpenProfile?: () => void;
  onOpenDrawer?: () => void;
  onGoHome?: () => void;
  theme: ThemeMode;
  onToggleTheme?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
  showReportSquareButton?: boolean;
  onOpenReport?: () => void;
  onOpenFounderTerritory?: () => void;
  onOpenSovereignSignal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  criticalAlertsCount: propCriticalAlertsCount,
  activeAlertsCount: propActiveAlertsCount,
  onOpenSettings,
  onOpenProfile,
  onOpenDrawer,
  onGoHome,
  onOpenFounderApp,
  isSuperFounder: propIsSuperFounder,
  deferredPrompt,
  onInstallPwa,
  showReportSquareButton = false,
  onOpenReport,
  onOpenFounderTerritory,
  onOpenSovereignSignal
}) => {
  const { user, firebaseUser, isAuthenticated, isGuest } = useAuth();
  const { isModuleVisible, isSuperFounder: isRegistrySuperFounder } = useModuleRegistry();

  // Contrôle d'accès souverain Fondateur et Cofondateur
  const userEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isFounderUser = Boolean(
    propIsSuperFounder ||
    isRegistrySuperFounder ||
    ((firebaseUser || (user && user?.email)) && (
      user?.role === 'FOUNDER' ||
      (user as any)?.displayRole === 'COFOUNDER' ||
      (user as any)?.isFounder === true ||
      (user as any)?.isCoFounder === true ||
      PublicationService.isFounder(userEmail, user)
    ))
  );

  // Synchronisation dynamique partagée : GPS réel, météo réelle, heure réelle, alertes réelles
  const syncData = useHeaderSyncContext();

  const {
    locationStatus,
    locationText,
    weatherStatus,
    weatherData,
    localTimeStr,
    criticalAlertsCount: syncCriticalAlertsCount,
    activeAlertsCount: syncActiveAlertsCount
  } = syncData;

  const criticalAlertsCount = propCriticalAlertsCount !== undefined ? propCriticalAlertsCount : syncCriticalAlertsCount;
  const activeAlertsCount = propActiveAlertsCount !== undefined ? propActiveAlertsCount : syncActiveAlertsCount;

  const showSettings = isModuleVisible('settings', 'nav');
  const showProfile = isModuleVisible('profile', 'nav');

  return (
    <div
      data-testid="app-header"
      className="w-full bg-[#050505] light:bg-[#FBF9F4] border-b border-gray-800/80 light:border-[#E5E0D5] px-3 sm:px-6 pt-[max(0.375rem,env(safe-area-inset-top,0px))] pb-1.5 transition-colors shadow-sm desktop:shadow-none"
    >
      <div className="flex flex-col w-full max-w-4xl mx-auto gap-1.5">
        
        {/* LIGNE 1 : MENU LATÉRAL + MARQUE AFRISOS EN GROS (style Facebook) ------- ACTIONS (Signaler, PWA, Settings, Profil) */}
        <div className="flex items-center justify-between w-full gap-2 min-h-[38px]">
          
          {/* Gauche : Menu Latéral (Mobile) + Titre AFRISOS écrit en gros style Facebook */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onOpenDrawer && (
              <button
                onClick={onOpenDrawer}
                className="p-1.5 rounded-xl bg-[#101010] light:bg-[#202020] border border-gray-800 light:border-[#3A3A3A] text-gray-300 light:text-gray-200 hover:text-[#D4AF37] transition-all shrink-0 flex items-center justify-center min-w-[38px] min-h-[38px] shadow-2xs desktop:hidden cursor-pointer"
                title="Ouvrir le menu principal"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <span
              onClick={onGoHome}
              data-testid="header-brand-wordmark"
              className={`font-serif font-black tracking-wider text-xl sm:text-2xl leading-none select-none truncate ${
                onGoHome ? 'cursor-pointer active:opacity-80' : ''
              }`}
            >
              <span className="text-[#D4AF37]">AFRI</span>
              <span className="text-[#FF3B30]">SOS</span>
            </span>
          </div>

          {/* Droite : Carré rouge Signaler (si barre du bas dormante), PWA, Settings, Profil Avatar */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {showReportSquareButton && onOpenReport && (
              <ReportSquareButton
                onOpenReport={onOpenReport}
                isSuperFounder={isFounderUser}
                onOpenFounderTerritory={onOpenFounderTerritory}
                onOpenSovereignSignal={onOpenSovereignSignal}
              />
            )}

            {deferredPrompt && onInstallPwa && (
              <button
                onClick={onInstallPwa}
                className="p-1.5 rounded-lg bg-gray-800 light:bg-[#EFECE3] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all text-[10px] font-bold border border-gray-700 light:border-[#E5E0D5] flex items-center gap-1 px-2"
                title="PWA"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PWA</span>
              </button>
            )}

            {/* Si Fondateur connecté : Remplacement visuel strict de la roue ⚙️ par le bouton APP */}
            {isFounderUser && onOpenFounderApp ? (
              <button
                type="button"
                onClick={() => {
                  if (isFounderUser && onOpenFounderApp) {
                    onOpenFounderApp();
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B38F26] text-black font-mono font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md hover:brightness-110 active:scale-95 transition-all shrink-0 min-h-[36px] border border-[#F5D061]/50 cursor-pointer"
                title="APP — Aperçu & Contrôle Souverain"
                aria-label="APP — Aperçu & Contrôle"
              >
                <Smartphone className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>APP</span>
              </button>
            ) : showSettings && onOpenSettings ? (
              <button
                onClick={onOpenSettings}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all shrink-0 flex items-center justify-center min-w-[36px] min-h-[36px] shadow-2xs"
                title="Paramètres"
                aria-label="Paramètres"
              >
                <Settings className="w-4 h-4" />
              </button>
            ) : null}

            {(showProfile || !!onOpenProfile) && onOpenProfile && (
              <button
                onClick={onOpenProfile}
                className="p-0.5 rounded-full transition-all shrink-0 relative group min-w-[36px] min-h-[36px] flex items-center justify-center active:scale-95 cursor-pointer shadow-2xs"
                title={user?.name ? `Profil de ${user.name}` : 'Mon Profil'}
                aria-label="Mon profil"
              >
                <UserAvatar 
                  user={user}
                  src={user?.avatar} 
                  name={user?.name}
                  frameId={user?.avatarFrameId} 
                  auraId={user?.avatarAuraId}
                  accessoryId={user?.avatarAccessoryId}
                  size={28}
                />
                {isAuthenticated && !isGuest && (
                  <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-[#050505]" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* LIGNE 2 : INFORMATIONS SYNCHRONES COMPACTES (Localisation | Météo | Heure | Alertes) */}
        <div className="flex items-center justify-between gap-2 sm:gap-5 px-2.5 py-1 rounded-xl bg-[#0E0E0E]/90 light:bg-[#FFFFFF] border border-gray-800/60 light:border-[#E5E0D5] text-[10.5px] sm:text-xs font-mono leading-none shadow-2xs">
          
          {/* 1. Localisation GPS réelle */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1 font-bold text-[#171513] dark:text-white truncate">
            <MapPin className={`w-3.5 h-3.5 shrink-0 ${
              locationStatus === 'AVAILABLE' ? 'text-[#D4AF37]' :
              locationStatus === 'LOCATING' ? 'text-blue-400 animate-pulse' : 'text-gray-400'
            }`} />
            <span className="tracking-tight font-sans text-[11px] sm:text-xs whitespace-nowrap">
              {locationText}
            </span>
          </div>

          {/* 2. Météo réelle compacte */}
          <div className="flex items-center gap-1 text-gray-200 light:text-[#171513] shrink-0 font-medium">
            <span>{weatherData ? `${weatherData.icon} ${weatherData.temp}°C` : (weatherStatus === 'LOADING' ? '🌤️ ...' : '🌤️ --')}</span>
          </div>

          {/* 3. Heure locale */}
          <div className="flex items-center gap-1 text-amber-300 light:text-[#A98720] shrink-0 font-bold">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{localTimeStr}</span>
          </div>

          {/* 4. Alertes compactes */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`w-2 h-2 rounded-full ${
              criticalAlertsCount > 0 ? 'bg-red-500 animate-ping' :
              activeAlertsCount > 0 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`} />
            <span className="text-[10px] sm:text-[11px] font-bold text-gray-200 light:text-[#171513]">
              {criticalAlertsCount > 0 ? `${criticalAlertsCount} crit.` : (activeAlertsCount > 0 ? `${activeAlertsCount} al.` : '0 crit.')}
            </span>
          </div>

        </div>

      </div>
    </div>
  );
};
