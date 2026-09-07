import React, { useState, useMemo } from 'react';
import { 
  MapPin, 
  Download,
  ChevronDown,
  ChevronRight,
  Settings,
  Bell,
  Menu,
  User,
  Check,
  Search,
  Globe,
  Lock,
  X,
  Compass,
  Building2,
  Sparkles
} from 'lucide-react';
import { CityPreset } from '../../types';
import { 
  SUPPORTED_COUNTRIES, 
  IVORIAN_COMMUNES_AND_CITIES, 
  SupportedCountry,
  ExtendedCityPreset
} from '../../data/locations';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { ThemeMode } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

interface HeaderProps {
  selectedCity: CityPreset;
  onCityChange: (city: CityPreset) => void;
  unreadNotifsCount: number;
  onOpenInbox: () => void;
  onOpenCopilot?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenSettings?: () => void;
  onOpenProfile?: () => void;
  onOpenDrawer?: () => void;
  theme: ThemeMode;
  onToggleTheme?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedCity,
  onCityChange,
  unreadNotifsCount,
  onOpenInbox,
  onOpenSettings,
  onOpenProfile,
  onOpenDrawer,
  theme,
  deferredPrompt,
  onInstallPwa
}) => {
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [expandedCountry, setExpandedCountry] = useState<string>('CI'); // Côte d'Ivoire open by default
  const [searchQuery, setSearchQuery] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);
  const { user, isAuthenticated, isGuest } = useAuth();
  const { visibleCountriesList } = useCountryRegistry();
  const { isModuleVisible } = useModuleRegistry();

  const showInbox = isModuleVisible('inbox', 'nav');
  const showSettings = isModuleVisible('settings', 'nav');
  const showProfile = isModuleVisible('profile', 'nav');

  // Filter cities in Côte d'Ivoire based on search query
  const filteredIvorianCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return IVORIAN_COMMUNES_AND_CITIES;
    return IVORIAN_COMMUNES_AND_CITIES.filter(c => 
      c.name.toLowerCase().includes(q) ||
      (c.regionName && c.regionName.toLowerCase().includes(q)) ||
      (c.districts && c.districts.some(d => d.toLowerCase().includes(q)))
    );
  }, [searchQuery]);

  // Group cities by category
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
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#050505]/95 light:bg-[#FBF9F4]/95 border-b border-gray-800/80 light:border-[#E5E0D5] px-3.5 py-2.5 transition-colors">
      <div className="flex flex-col w-full max-w-lg mx-auto gap-2.5">
        
        {/* LIGNE 1 : Logo & Wordmark à gauche + Actions rapides à droite */}
        <div className="flex items-center justify-between w-full gap-2">
          
          {/* Gauche : Menu Drawer & Logo / Wordmark AfriSOS */}
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Menu Drawer Toggle Button */}
            {onOpenDrawer && (
              <button
                onClick={onOpenDrawer}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/50 transition-all shadow-sm active:scale-95 shrink-0 flex items-center justify-center"
                title="Ouvrir le menu principal"
                aria-label="Ouvrir le menu principal"
              >
                <Menu className="w-4.5 h-4.5" />
              </button>
            )}

            {/* Logo + Wordmark */}
            <button 
              onClick={onOpenDrawer} 
              className="flex items-center gap-2 min-w-0 text-left hover:opacity-90 transition-opacity active:scale-[0.99]"
              title="AfriSOS"
            >
              <AfriSOSLogo 
                variant="symbol" 
                theme={theme === 'light' ? 'light' : 'dark'} 
                size="sm" 
                animated={false} 
              />

              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-black text-lg tracking-wider font-serif shrink-0">
                  <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-white/5 light:bg-black/5 text-gray-300 light:text-[#6B6661] font-semibold border border-white/10 light:border-[#E5E0D5] shrink-0 hidden xs:inline-block">
                  v1.0
                </span>
              </div>
            </button>
          </div>

          {/* Droite : PWA, Notifications, Paramètres, Profil Avatar */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* PWA Install Button */}
            {deferredPrompt && onInstallPwa && (
              <button
                onClick={onInstallPwa}
                className="flex items-center gap-1 text-[10px] font-bold px-2 py-1.5 rounded-xl bg-gray-800 light:bg-[#EFECE3] text-[#D4AF37] light:text-[#A98720] hover:bg-[#D4AF37] hover:text-black transition-all shadow-sm active:scale-95 shrink-0 border border-gray-700 light:border-[#E5E0D5]"
                title="Installer l'application PWA"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PWA</span>
              </button>
            )}

            {/* Notifications */}
            {showInbox && (
              <button
                onClick={onOpenInbox}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/40 transition-all relative active:scale-95 shrink-0 shadow-sm flex items-center justify-center"
                title="Centre de Notifications"
                aria-label="Centre de notifications"
              >
                <Bell className="w-4.5 h-4.5 text-gray-300 light:text-[#171513] group-hover:text-[#D4AF37]" />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white shadow-sm ring-2 ring-[#050505] light:ring-[#FBF9F4]">
                    {unreadNotifsCount > 9 ? '9+' : unreadNotifsCount}
                  </span>
                )}
              </button>
            )}

            {/* Paramètres */}
            {showSettings && onOpenSettings && (
              <button
                onClick={onOpenSettings}
                className="p-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] hover:border-[#D4AF37]/50 transition-all shadow-sm active:scale-95 shrink-0 flex items-center justify-center"
                title="Paramètres & Configuration"
                aria-label="Paramètres"
              >
                <Settings className="w-4.5 h-4.5" />
              </button>
            )}

            {/* Profil Utilisateur (Avatar rond) */}
            {(showProfile || !!onOpenProfile) && onOpenProfile && (
              <button
                onClick={onOpenProfile}
                className="p-0.5 rounded-full bg-[#101010] light:bg-[#FFFFFF] border border-[#D4AF37]/40 hover:border-[#D4AF37] transition-all shadow-sm active:scale-95 shrink-0 flex items-center justify-center relative group"
                title={user?.name ? `Profil de ${user.name}` : 'Mon Profil'}
                aria-label="Mon profil"
              >
                {user?.avatar && !avatarError ? (
                  <div className="w-7 h-7 rounded-full overflow-hidden border border-white/10 light:border-black/5 bg-gray-900 flex items-center justify-center">
                    <img
                      src={user.avatar}
                      alt={user.name || 'Profil'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                    />
                  </div>
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#1A1A1A] light:bg-[#EFECE3] text-[#D4AF37] font-bold text-[11px] flex items-center justify-center border border-white/5">
                    {user?.name ? (
                      user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
                    ) : (
                      <User className="w-3.5 h-3.5 text-gray-300 light:text-[#171513] group-hover:text-[#D4AF37]" />
                    )}
                  </div>
                )}

                {/* Pastille de statut connecté */}
                {isAuthenticated && !isGuest && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[#050505] light:ring-[#FBF9F4]" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* LIGNE 2 : Bouton déclencheur du Sélecteur Pays / Ville */}
        <div className="relative w-full">
          <button
            onClick={() => setShowCityMenu(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#101010] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all text-left group active:scale-[0.99] shadow-xs"
            aria-label="Sélectionner la zone opérationnelle"
            title="Changer de zone opérationnelle"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] shrink-0 group-hover:bg-[#D4AF37]/20 transition-colors">
                <MapPin className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-white light:text-[#171513] truncate flex items-center gap-1.5">
                  <span className="text-sm shrink-0">{selectedCity.flag}</span>
                  <span className="truncate">{selectedCity.name}</span>
                </span>
                <span className="text-[10px] font-mono text-gray-400 light:text-[#8C867E] px-1.5 py-0.5 rounded bg-white/5 light:bg-[#EFECE3] border border-white/5 light:border-[#E5E0D5] shrink-0">
                  {selectedCity.country}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-[#D4AF37] font-medium hidden xs:inline-block group-hover:underline">
                Changer
              </span>
              <ChevronDown className="w-4 h-4 text-gray-400 light:text-[#6B6661] group-hover:text-[#D4AF37] transition-transform duration-200" />
            </div>
          </button>

          {/* SÉLECTEUR DE PAYS & VILLES EN POPUP MODAL PLEINE LARGEUR */}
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

              {/* Menu Container (Surélevé et élégant) */}
              <div className="fixed inset-x-2 top-14 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[480px] max-h-[82vh] z-50 rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                
                {/* Header du sélecteur */}
                <div className="px-4 py-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between bg-white/[0.02] light:bg-black/[0.02]">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37]">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-serif font-black text-white light:text-[#171513] tracking-wide">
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
                    className="p-1.5 rounded-xl text-gray-400 hover:text-white light:hover:text-[#171513] hover:bg-white/10 light:hover:bg-black/5 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Barre de recherche rapide de commune/ville */}
                <div className="p-3 border-b border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-[#FAF7F0]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 light:text-[#8C867E] absolute left-3 top-3" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher une ville, commune (ex: Cocody, Bouaké, Yamoussoukro)..."
                      className="w-full pl-8.5 pr-8 py-2 rounded-xl bg-[#141414] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#8C867E] focus:border-[#D4AF37] outline-none transition-colors"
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

                {/* Toast / Notification pour pays inactifs */}
                {inactiveNotice && (
                  <div className="mx-3 mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 light:text-amber-700 flex items-center gap-2 animate-in fade-in duration-150">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span>{inactiveNotice}</span>
                  </div>
                )}

                {/* Corps de la liste : Pays repliables & Villes */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 divide-y divide-transparent">
                  
                  {/* 1. SECTION PAYS SUPPORTÉS (Filtre dynamique selon statut non-masqué) */}
                  {visibleCountriesList.map((country) => {
                    const isCountryOpen = expandedCountry === country.code || searchQuery.trim().length > 0;
                    const isCountryActive = country.status === 'ACTIVE' || country.active;

                    return (
                      <div 
                        key={country.code} 
                        className={`rounded-2xl border transition-all overflow-hidden ${
                          isCountryActive 
                            ? 'bg-[#121212] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]' 
                            : 'bg-white/[0.02] light:bg-black/[0.02] border-gray-800/40 light:border-gray-200/60 opacity-75'
                        }`}
                      >
                        {/* Ligne En-tête du Pays (Cliquable pour déplier/replier) */}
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
                                <span className="font-bold text-xs sm:text-sm text-white light:text-[#171513] truncate">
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

                        {/* Contenu déroulant des Villes & Communes (pour Côte d'Ivoire) */}
                        {isCountryActive && isCountryOpen && (
                          <div className="px-2.5 pb-2.5 pt-1 space-y-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-black/20 light:bg-white">
                            
                            {/* SECTION A : MÉTROPOLE D'ABIDJAN (VUE GLOBALE) */}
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
                                              Coordination métropolitaine (13 communes réunies)
                                            </span>
                                          </div>
                                        </div>
                                        {isSelected && (
                                          <div className="flex items-center gap-1 text-[#D4AF37] shrink-0 font-bold text-[11px]">
                                            <Check className="w-4 h-4" />
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* SECTION B : COMMUNES DU GRAND ABIDJAN */}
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

                            {/* SECTION C : GRANDES VILLES DE L'INTÉRIEUR & CAPITALES */}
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

                            {/* Aucun résultat de recherche */}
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
                  <span>Zone active : <strong className="text-white light:text-[#171513]">{selectedCity.flag} {selectedCity.name}</strong></span>
                  <span className="font-mono text-[#D4AF37]">AfriSOS Sentinel v1.0</span>
                </div>

              </div>
            </>
          )}
        </div>

      </div>
    </header>
  );
};
