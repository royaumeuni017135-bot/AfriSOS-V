import React, { useState, useMemo, useEffect } from 'react';
import { 
  MapPin, 
  Download,
  ChevronDown,
  Settings,
  Menu,
  User,
  Check,
  Search,
  Globe,
  Lock,
  X,
  Compass,
  Building2,
  Sparkles,
  Clock,
  Smartphone
} from 'lucide-react';
import { CityPreset } from '../../types';
import { 
  IVORIAN_COMMUNES_AND_CITIES, 
  SupportedCountry
} from '../../data/locations';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { PublicationService } from '../../services/PublicationService';
import { ThemeMode } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { APP_VERSION } from '../../config/appVersion';
import { UserAvatar } from '../shared/UserAvatar';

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
}

export const Header: React.FC<HeaderProps> = ({
  selectedCity,
  onCityChange,
  criticalAlertsCount: propCriticalAlertsCount,
  activeAlertsCount: propActiveAlertsCount,
  onOpenSettings,
  onOpenProfile,
  onOpenDrawer,
  onGoHome,
  onOpenFounderApp,
  isSuperFounder: propIsSuperFounder,
  theme,
  deferredPrompt,
  onInstallPwa
}) => {
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [expandedCountry, setExpandedCountry] = useState<string>('CI'); // Côte d'Ivoire par défaut
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);

  // Hide bottom nav while city menu is open
  useEffect(() => {
    if (showCityMenu) {
      window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: true } }));
      return () => {
        window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: false } }));
      };
    }
  }, [showCityMenu]);

  const { user, firebaseUser, isAuthenticated, isGuest } = useAuth();
  const { visibleCountriesList } = useCountryRegistry();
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
    weatherText,
    weatherStatus,
    weatherData,
    localTimeStr,
    alertsStatus,
    alertsText,
    criticalAlertsCount: syncCriticalAlertsCount,
    activeAlertsCount: syncActiveAlertsCount
  } = syncData;

  const criticalAlertsCount = propCriticalAlertsCount !== undefined ? propCriticalAlertsCount : syncCriticalAlertsCount;
  const activeAlertsCount = propActiveAlertsCount !== undefined ? propActiveAlertsCount : syncActiveAlertsCount;

  const showSettings = isModuleVisible('settings', 'nav');
  const showProfile = isModuleVisible('profile', 'nav');

  // Filtrage des villes en Côte d'Ivoire pour le sélecteur manuel de zone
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

  return (
    <header className="sticky top-0 z-40 w-full bg-[#050505] light:bg-[#FBF9F4] border-b border-gray-800/80 light:border-[#E5E0D5] px-3.5 sm:px-6 py-3 transition-colors rounded-b-2xl desktop:rounded-none shadow-sm desktop:shadow-none">
      <div className="flex flex-col w-full max-w-4xl mx-auto gap-2">
        
        {/* LIGNE 1 : AFRISOS + SLOGAN ------- ACTIONS (Zone, PWA, Settings, Profil) */}
        <div className="flex items-center justify-between w-full gap-2 min-h-[38px]">
          
          {/* Gauche : Drawer, Logo, App Name, Slogan */}
          <div className="flex items-center gap-2 min-w-0">
            {onOpenDrawer && (
              <button
                onClick={onOpenDrawer}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#202020] border border-gray-800 light:border-[#3A3A3A] text-gray-300 light:text-gray-200 hover:text-[#D4AF37] transition-all shrink-0 flex items-center justify-center min-w-[36px] min-h-[36px] shadow-2xs desktop:hidden"
                title="Ouvrir le menu principal"
                aria-label="Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            <div className="flex flex-col min-w-0">
              <button 
                onClick={() => {
                  const isPc = typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerHeight >= 600;
                  if (isPc) {
                    if (onGoHome) onGoHome();
                  } else if (onOpenDrawer) {
                    onOpenDrawer();
                  }
                }} 
                className="flex items-center gap-1.5 min-w-0 text-left hover:opacity-90 active:scale-[0.99] cursor-pointer"
                title={typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerHeight >= 600 ? "Accueil AfriSOS" : "AfriSOS"}
              >
                <div className="p-1 rounded-lg bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
                  <AfriSOSLogo 
                    variant="symbol" 
                    theme={theme} 
                    size="sm" 
                    animated={false} 
                  />
                </div>

                <span className="font-black text-base sm:text-lg tracking-wider font-serif shrink-0">
                  <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
                </span>
              </button>

              <span className="text-[10px] sm:text-[10.5px] font-medium text-gray-400 light:text-[#6B6661] truncate -mt-0.5">
                Le SOS à portée de main
              </span>
            </div>
          </div>

          {/* Droite : Zone Button, PWA, Settings, Profil Avatar */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowCityMenu(true)}
              className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#A98720] hover:underline px-2 py-1 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center gap-1 active:scale-95 shadow-2xs"
              title="Sélectionner une zone d'opération manuelle"
            >
              <span>Zone</span>
              <ChevronDown className="w-3 h-3" />
            </button>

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
                className="p-0.5 rounded-full transition-all shrink-0 relative group min-w-[34px] min-h-[34px] flex items-center justify-center active:scale-95 cursor-pointer shadow-2xs"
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
        <div className="flex items-center justify-between gap-2.5 sm:gap-5 px-3 py-1.5 rounded-xl bg-[#0E0E0E]/90 light:bg-[#FFFFFF] border border-gray-800/60 light:border-[#E5E0D5] text-[10.5px] sm:text-xs font-mono leading-none shadow-2xs">
          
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

      {/* MODAL SÉLECTEUR DE PAYS & VILLES MANUEL */}
        {showCityMenu && (
          <>
            {/* Backdrop */}
            <div 
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
              onClick={() => {
                setShowCityMenu(false);
                setSearchQuery('');
              }} 
            />

            {/* Menu Container avec scroll indépendant et marges latérales de 16px */}
            <div className="fixed left-4 right-4 top-14 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[460px] max-w-[calc(100vw-32px)] max-h-[82vh] z-50 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 afrisos-desktop-dropdown">
              
              {/* Header du sélecteur */}
              <div className="px-4 py-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between bg-white/[0.02] light:bg-black/[0.02]">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37]">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-serif font-black text-[#171513] dark:text-white tracking-wide">
                      Territoire & Zone d'Opération
                    </h3>
                    <p className="text-[10px] text-gray-400 light:text-[#8C867E]">
                      Sélectionnez votre pays et votre commune d'intervention
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setShowCityMenu(false);
                    setSearchQuery('');
                  }}
                  className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 text-white light:bg-gray-200 light:hover:bg-gray-300 light:text-gray-900 border border-white/20 light:border-gray-300 shadow-sm flex items-center justify-center transition-all active:scale-95 shrink-0"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5 stroke-[2.5]" />
                </button>
              </div>

              {/* Barre de recherche */}
              <div className="p-3 border-b border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-[#FAF7F0]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 light:text-[#8C867E] absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher une commune, ville (ex: Cocody, Bouaké, Yamoussoukro)..."
                    className="w-full pl-8.5 pr-8 py-2 rounded-xl bg-[#141414] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none transition-colors"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-gray-400 hover:text-white light:hover:text-black p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Notice pays inactif */}
              {inactiveNotice && (
                <div className="mx-3 mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 light:text-amber-700 flex items-center gap-2 animate-in fade-in duration-150">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>{inactiveNotice}</span>
                </div>
              )}

              {/* Liste scrollable indépendante */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 divide-y divide-transparent">
                {visibleCountriesList.map((country) => {
                  const isCountryOpen = expandedCountry === country.code || searchQuery.trim().length > 0;
                  const isCountryActive = country.status === 'ACTIVE' || country.active;

                  return (
                    <div 
                      key={country.code} 
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        isCountryActive 
                          ? 'bg-[#0A0A0A] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]' 
                          : 'bg-white/[0.02] light:bg-black/[0.02] border-gray-800/40 light:border-gray-200/60 opacity-75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCountryToggle(country)}
                        className={`w-full flex items-center justify-between px-3.5 py-3 text-left transition-colors ${
                          isCountryActive 
                            ? 'hover:bg-white/5 light:hover:bg-[#F2ECE1] cursor-pointer' 
                            : 'hover:bg-white/[0.02] cursor-default'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xl shrink-0">{country.flag}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs sm:text-sm text-[#171513] dark:text-white truncate">
                                {country.name}
                              </span>
                              {isCountryActive && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 light:text-emerald-600 border border-emerald-500/20">
                                  Actif
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400 light:text-[#8C867E] block">
                              {isCountryActive 
                                ? `${country.availableCitiesCount || 24} communes & villes couvertes` 
                                : country.region || 'Afrique de l\'Ouest'
                              }
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isCountryActive ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 light:text-amber-700 border border-amber-500/20 flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              <span>{country.statusBadge || 'Bientôt disponible'}</span>
                            </span>
                          ) : (
                            <ChevronDown 
                              className={`w-4 h-4 text-gray-400 light:text-[#6B6661] transition-transform duration-200 ${
                                isCountryOpen ? 'rotate-180 text-[#D4AF37]' : ''
                              }`} 
                            />
                          )}
                        </div>
                      </button>

                      {isCountryActive && isCountryOpen && (
                        <div className="px-2.5 pb-2.5 pt-1 space-y-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-white">
                          
                          {metroCities.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <div className="px-2 text-[10px] font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                                <Compass className="w-3 h-3" />
                                <span>Zone Globale de Coordination</span>
                              </div>
                              <div className="space-y-1">
                                {metroCities.map(city => {
                                  const isSelected = selectedCity.id === city.id;
                                  return (
                                    <button
                                      key={city.id}
                                      onClick={() => handleSelectCity(city)}
                                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left transition-all ${
                                        isSelected
                                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                          : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0]'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="text-base shrink-0">{city.flag}</span>
                                        <div className="min-w-0">
                                          <span className="block truncate font-bold">{city.name}</span>
                                          <span className="text-[10px] text-gray-400 light:text-[#8C867E] block truncate">
                                            Coordination métropolitaine
                                          </span>
                                        </div>
                                      </div>
                                      {isSelected && (
                                        <Check className="w-4 h-4 text-[#D4AF37] shrink-0" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {abidjanCommunes.length > 0 && (
                            <div className="space-y-1 pt-1.5">
                              <div className="px-2 text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <Building2 className="w-3 h-3 text-gray-400" />
                                  <span>Communes du Grand Abidjan</span>
                                </span>
                                <span className="text-[9px] font-mono text-gray-400">
                                  {abidjanCommunes.length} communes
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                {abidjanCommunes.map(city => {
                                  const isSelected = selectedCity.id === city.id;
                                  return (
                                    <button
                                      key={city.id}
                                      onClick={() => handleSelectCity(city)}
                                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-left transition-all ${
                                        isSelected
                                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                          : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0] border border-transparent'
                                      }`}
                                    >
                                      <div className="min-w-0 pr-1">
                                        <span className="block truncate font-bold text-xs">{city.name}</span>
                                        <span className="text-[9.5px] text-gray-400 light:text-[#8C867E] block truncate">
                                          {city.districts ? `${city.districts.length} quartiers` : city.regionName}
                                        </span>
                                      </div>
                                      {isSelected && (
                                        <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {interiorCities.length > 0 && (
                            <div className="space-y-1 pt-1.5">
                              <div className="px-2 text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#6B6661] flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <MapPin className="w-3 h-3 text-[#D4AF37]" />
                                  <span>Villes de l'Intérieur & Capitales</span>
                                </span>
                                <span className="text-[9px] font-mono text-gray-400">
                                  {interiorCities.length} villes
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                                {interiorCities.map(city => {
                                  const isSelected = selectedCity.id === city.id;
                                  return (
                                    <button
                                      key={city.id}
                                      onClick={() => handleSelectCity(city)}
                                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs text-left transition-all ${
                                        isSelected
                                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-bold border border-[#D4AF37]/40 shadow-xs'
                                          : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-[#FAF7F0] border border-transparent'
                                      }`}
                                    >
                                      <div className="min-w-0 pr-1">
                                        <span className="block truncate font-bold text-xs">{city.name}</span>
                                        <span className="text-[9.5px] text-gray-400 light:text-[#8C867E] block truncate">
                                          {city.regionName || city.country}
                                        </span>
                                      </div>
                                      {isSelected && (
                                        <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {filteredIvorianCities.length === 0 && (
                            <div className="p-4 text-center text-xs text-gray-400">
                              Aucune commune ou ville ne correspond à "{searchQuery}".
                            </div>
                          )}

                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Footer informatif */}
              <div className="px-4 py-2.5 bg-black/40 light:bg-[#FAF7F0] border-t border-gray-800 light:border-[#E5E0D5] flex items-center justify-between text-[10px] text-gray-400 light:text-[#8C867E]">
                <span>Zone sélectionnée : <strong className="text-[#171513] dark:text-white">{selectedCity.flag} {selectedCity.name}</strong></span>
                <span className="font-mono text-[#D4AF37]">AfriSOS Sentinel v{APP_VERSION}</span>
              </div>

            </div>
          </>
        )}

    </header>
  );
};
