import { useNavSlot } from '../../hooks/useNavSlot';
import { NavigationConfigService } from '../../services/NavigationConfigService';
import React, { useState, useMemo } from 'react';
import { useFounderModeActive, useIsRealFounder } from '../../hooks/useFounderMode';
import { 
  MapPin, 
  Download,
  Settings,
  Menu,
  Clock,
  Smartphone,
  Globe,
  ChevronDown,
  X,
  Search,
  Sparkles,
  Lock,
  Compass,
  Check,
  Building2
} from 'lucide-react';
import { CityPreset } from '../../types';
import { IVORIAN_COMMUNES_AND_CITIES, SupportedCountry } from '../../data/locations';
import { isSupremeFounder } from '../../config/founder';
import { ThemeMode } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { UserAvatar } from '../shared/UserAvatar';
import { ReportSquareButton } from './ReportSquareButton';
import { FounderFloatingAudioPlayer } from '../founder/FounderFloatingAudioPlayer';

import { ZoneSelectorModal } from '../modals/ZoneSelectorModal';

interface HeaderProps {
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  onOpenCityMenu?: () => void;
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
  onOpenAudioStudio?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedCity,
  onCityChange,
  onOpenCityMenu,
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
  onOpenSovereignSignal,
  onOpenAudioStudio
}) => {
  const { user, firebaseUser, isAuthenticated, isGuest } = useAuth();
  const { isModuleVisible, isSuperFounder: isRegistrySuperFounder } = useModuleRegistry();
  const { visibleCountriesList } = useCountryRegistry();

  const [showCityMenu, setShowCityMenu] = useState(false);
  const [expandedCountry, setExpandedCountry] = useState<string>('CI');
  const [searchQuery, setSearchQuery] = useState('');
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);

  const filteredIvorianCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return IVORIAN_COMMUNES_AND_CITIES;
    return IVORIAN_COMMUNES_AND_CITIES.filter(c => 
      c.name.toLowerCase().includes(q) ||
      (c.regionName && c.regionName.toLowerCase().includes(q)) ||
      (c.districts && c.districts.some(d => d.toLowerCase().includes(q)))
    );
  }, [searchQuery]);

  const metroCities = useMemo(() => filteredIvorianCities.filter(c => c.category === 'metro'), [filteredIvorianCities]);
  const abidjanCommunes = useMemo(() => filteredIvorianCities.filter(c => c.category === 'commune'), [filteredIvorianCities]);
  const interiorCities = useMemo(() => filteredIvorianCities.filter(c => c.category === 'interior'), [filteredIvorianCities]);

  const handleCountryToggle = (country: SupportedCountry) => {
    if (!country.active) {
      setInactiveNotice(`Le réseau opérationnel AfriSOS pour ${country.name} est actuellement en cours de déploiement.`);
      setTimeout(() => setInactiveNotice(null), 3500);
      return;
    }
    setExpandedCountry(prev => prev === country.code ? '' : country.code);
  };

  const handleSelectCity = (city: CityPreset) => {
    onCityChange(city);
    setShowCityMenu(false);
    setSearchQuery('');
  };

  // Contrôle d'accès souverain Fondateur (strictement par identifiant UID ou custom claim)
  const founderModeActive = useFounderModeActive();
  const isRealFounder = useIsRealFounder();
  const isFounderUser = Boolean(
    propIsSuperFounder ||
    isRegistrySuperFounder ||
    (founderModeActive && isSupremeFounder(firebaseUser || user))
  );
  // Le lecteur audio personnel du Fondateur reste toujours accessible au compte Fondateur réel (même avant l'activation du mode Fondateur)
  const canUseFounderAudio = isFounderUser || isRealFounder;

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
  // Si la personne a mis « Profil » dans la barre du bas, il disparaît du coin de l'en-tête
  const navSlotChoice = useNavSlot();
  const profileInBottomBar = navSlotChoice === 'profile' && NavigationConfigService.getInitialPosition() === 'bottom';

  return (
    <div
      data-testid="app-header"
      className="w-full bg-[#050505] light:bg-[#FBF9F4] border-b border-gray-800/80 light:border-transparent px-3 sm:px-6 pt-[max(0.375rem,env(safe-area-inset-top,0px))] pb-1.5 transition-colors shadow-2xs desktop:shadow-none"
    >
      <div className="flex flex-col w-full max-w-4xl mx-auto gap-1.5">
        
        {/* LIGNE 1 : MENU LATÉRAL + MARQUE AFRISOS EN GROS (style Facebook) ------- SECTION ZONE (PC) + ACTIONS (Signaler, Heure, PWA, Settings, Profil) */}
        <div className="flex items-center justify-between w-full gap-2 min-h-[38px]">
          
          {/* Gauche : Menu Latéral (Mobile) + Titre AFRISOS écrit en gros style Facebook */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onOpenDrawer && (
              <button
                onClick={onOpenDrawer}
                className="p-1.5 rounded-xl bg-[#101010] light:bg-[#202020] border border-gray-800 light:border-[#3A3A3A] text-gray-300 light:text-gray-200 hover:text-[#D4AF37] transition-colors shrink-0 flex items-center justify-center w-[38px] h-[38px] shadow-2xs desktop:hidden cursor-pointer"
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

          {/* Droite : Section Zone (toujours sur l'en-tête pour l'affichage PC), Carré rouge Signaler, Heure Locale, PWA, Settings, Profil Avatar */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {/* SECTION ZONE — TOUJOURS SUR L'EN-TÊTE POUR AFFICHAGE PC (sur mobile, déplacée dans le menu latéral) */}
            <div className="hidden desktop:flex items-center shrink-0" data-testid="header-zone-section">
              <button
                type="button"
                data-testid="header-zone-button"
                onClick={() => {
                  if (onOpenCityMenu) {
                    onOpenCityMenu();
                  } else {
                    setShowCityMenu(true);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 text-[#D4AF37] light:text-[#A98720] transition-colors flex items-center gap-2 text-left active:scale-[0.99] h-[36px] shadow-2xs cursor-pointer"
                title="Sélectionner une zone d'opération manuelle"
              >
                <Globe className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
                  Zone
                </span>
                <span className="text-xs font-bold text-[#171513] dark:text-white truncate max-w-[150px]">
                  • {selectedCity.flag} {selectedCity.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              </button>
            </div>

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
                className="p-1.5 rounded-lg bg-gray-800 light:bg-[#EFECE3] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-colors text-[10px] font-bold border border-gray-700 light:border-[#E5E0D5] flex items-center justify-center gap-1 px-2 h-[36px]"
                title="PWA"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">PWA</span>
              </button>
            )}

            {showSettings && onOpenSettings ? (
              <button
                onClick={onOpenSettings}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-colors shrink-0 flex items-center justify-center w-[36px] h-[36px] shadow-2xs"
                title="Paramètres"
                aria-label="Paramètres"
              >
                <Settings className="w-4 h-4" />
              </button>
            ) : null}

            {(showProfile || !!onOpenProfile) && onOpenProfile && !profileInBottomBar && (
              <button
                onClick={onOpenProfile}
                className="p-0.5 rounded-full transition-colors shrink-0 relative group w-[36px] h-[36px] flex items-center justify-center active:scale-95 cursor-pointer shadow-2xs"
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

        {/* LIGNE 2 : SLOGAN ÉLÉGANT EN BAS DE L'EN-TÊTE + MINI-PISTE AUDIO FONDATEUR SOUS LE CERCLE DE PROFIL */}
        <div className="relative flex items-center justify-between gap-2 pt-0.5 pb-0.5 min-h-[26px]">
          <div
            className={`flex-1 min-w-0 flex items-center ${
              canUseFounderAudio ? 'justify-start sm:justify-center' : 'justify-center'
            } gap-2 text-[10.5px] sm:text-xs font-serif italic tracking-wide text-[#D4AF37] light:text-[#7A6200] select-none`}
          >
            <span className="w-4 sm:w-8 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/50 to-transparent shrink-0" />
            <span className="font-medium drop-shadow-2xs truncate">Alertes de ton quartier</span>
            <span className="text-[#FF3B30] font-normal not-italic shrink-0">•</span>
            <span className="font-normal truncate">Sécurité &amp; Solidarité</span>
            <span className="w-4 sm:w-8 h-px bg-gradient-to-l from-transparent via-[#D4AF37]/50 to-transparent shrink-0" />
          </div>
          {canUseFounderAudio && (
            <div className="shrink-0 relative z-[45] flex items-center justify-end">
              <FounderFloatingAudioPlayer
                isSuperFounder={true}
                onOpenStudio={onOpenAudioStudio}
                variant="header-under-profile"
              />
            </div>
          )}
        </div>

      </div>

      {/* MODAL SÉLECTEUR DE PAYS & VILLES MANUEL */}
      <ZoneSelectorModal
        isOpen={showCityMenu}
        onClose={() => setShowCityMenu(false)}
        selectedCity={selectedCity}
        onCityChange={onCityChange}
      />
    </div>
  );
};
