import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  User, 
  Crown, 
  Briefcase, 
  ShieldCheck, 
  Compass, 
  Inbox, 
  Settings, 
  Smartphone, 
  Sparkles, 
  ChevronRight,
  ChevronDown,
  Shield,
  MapPin,
  HelpCircle,
  MessageSquare,
  PhoneCall,
  Users,
  TrendingUp,
  Wallet,
  Newspaper,
  LogOut,
  Map as MapIcon,
  ShieldAlert,
  Globe,
  Search,
  Lock,
  Check,
  Building2
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { SentinelleUser, CityPreset } from '../../types';
import { IVORIAN_COMMUNES_AND_CITIES, SupportedCountry } from '../../data/locations';
import { ThemeMode } from '../../utils/storage';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { ModuleStatus } from '../../types/moduleRegistry';
import { APP_VERSION } from '../../config/appVersion';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';
import { UserAvatar } from '../shared/UserAvatar';
import { getUserStatusLabel } from '../../utils/userStatus';

const FounderStatusBadge: React.FC<{ status: ModuleStatus }> = ({ status }) => {
  if (status === 'ACTIVE') return null;
  let text = 'DÉSACTIVÉ';
  let color = 'bg-red-500/20 light:bg-red-50 text-red-300 light:text-red-800 border-red-500/40 light:border-red-300';
  if (status === 'COMING_SOON') {
    text = 'BIENTÔT DISPONIBLE';
    color = 'bg-[#D4AF37]/20 light:bg-[#8C7322]/15 text-[#D4AF37] light:text-[#8C7322] border-[#D4AF37]/40 light:border-[#8C7322]/40';
  } else if (status === 'MAINTENANCE') {
    text = 'MAINTENANCE';
    color = 'bg-amber-500/20 light:bg-amber-50 text-amber-300 light:text-amber-800 border-amber-500/40 light:border-amber-300';
  } else if (status === 'HIDDEN') {
    text = 'MASQUÉ';
    color = 'bg-gray-700/50 light:bg-stone-200 text-gray-300 light:text-stone-700 border-gray-600 light:border-stone-300';
  }
  return (
    <span className={`text-[8px] font-mono font-black px-1.5 py-0.5 rounded border uppercase shrink-0 ${color}`}>
      {text}
    </span>
  );
};

interface LeftDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: SentinelleUser;
  selectedCity: CityPreset;
  onCityChange?: (city: CityPreset) => void;
  theme: ThemeMode;
  onOpenProfile: () => void;
  onOpenWallet?: () => void;
  onOpenMonetization: () => void;
  onOpenPro: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenCommunications?: () => void;
  onOpenExplore?: () => void;
  onOpenPublications?: () => void;
  onOpenTripProtection?: () => void;
  onOpenFamily?: () => void;
  onOpenServices?: () => void;
  onOpenMap?: () => void;
  onOpenCopilot?: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenPwaDiagnostic?: () => void;
  onOpenFounderDashboard?: () => void;
  isSuperFounder?: boolean;
  onOpenScamReport?: () => void;
  isScamHunterActive?: boolean;
}

export const LeftDrawer: React.FC<LeftDrawerProps> = ({
  isOpen,
  onClose,
  user,
  selectedCity,
  onCityChange,
  theme,
  onOpenProfile,
  onOpenWallet,
  onOpenMonetization,
  onOpenPro,
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenCommunications,
  onOpenExplore,
  onOpenPublications,
  onOpenTripProtection,
  onOpenFamily,
  onOpenServices,
  onOpenMap,
  onOpenCopilot,
  onOpenSettings,
  onOpenHelp,
  onOpenSupportChat,
  onOpenPwaDiagnostic,
  onOpenFounderDashboard,
  isSuperFounder,
  onOpenScamReport,
  isScamHunterActive
}) => {

  const { isModuleVisible, getModuleStatus } = useModuleRegistry();
  const { visibleCountriesList } = useCountryRegistry();
  const { isGuest, isAuthenticated, signOutUser, triggerAuthRequiredModal, user: authUser, firebaseUser } = useAuth();
  const { totalPendingCount, formatBadge } = useFounderPendingCounts();
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);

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
    onCityChange?.(city);
    setShowCityMenu(false);
    setSearchQuery('');
  };

  const isSentinelModuleActive = getModuleStatus('sentinel') === 'ACTIVE';
  const effectiveUser = (!isGuest && user && user.id !== 'guest_user_id') ? (authUser || user) : null;
  const statusLabel = getUserStatusLabel(effectiveUser, {
    isSentinelModuleActive,
    authCreationTime: firebaseUser?.metadata?.creationTime
  });

  useEffect(() => {
    const uid = firebaseUser?.uid || authUser?.id || user?.id;
    if (!uid || !db) {
      setSupportUnreadCount(0);
      return;
    }

    try {
      const q = query(
        collection(db, 'supportConversations'),
        where('userId', '==', uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let count = 0;
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.status !== 'CLOSED' && (data.unreadByUser || 0) > 0) {
            count += Number(data.unreadByUser) || 0;
          }
        });
        setSupportUnreadCount(count);
      }, (err) => console.warn('[LeftDrawer] Support unread notice:', err.message));
      return () => unsub();
    } catch (e) {
      console.warn('[LeftDrawer] Support unread query error:', e);
    }
  }, [firebaseUser?.uid, user?.id]);

  const showSectionSecurity = isModuleVisible('drawer_security_vigilance', 'drawer');
  const showSectionDiscovery = isModuleVisible('drawer_discovery_services', 'drawer');
  const showSectionMySpace = isModuleVisible('drawer_my_space_offers', 'drawer');
  const showSectionAppSupport = isModuleVisible('drawer_app_support', 'drawer');

  const showMap = showSectionSecurity && isModuleVisible('map', 'drawer');
  const showFamily = showSectionSecurity && isModuleVisible('family', 'drawer');
  const showTripProtection = showSectionSecurity && isModuleVisible('trip_protection', 'drawer');
  const showCopilot = showSectionSecurity && isModuleVisible('copilot', 'drawer');

  const showSentinel = isModuleVisible('sentinel', 'drawer');
  const showIntelligence = showSectionDiscovery && isModuleVisible('intelligence', 'drawer');
  const showInbox = showSectionDiscovery && isModuleVisible('inbox', 'drawer');
  const showExplore = showSectionDiscovery && isModuleVisible('explore', 'drawer');
  const showPublications = showSectionDiscovery && isModuleVisible('publications', 'drawer');
  const showServices = showSectionDiscovery && isModuleVisible('services', 'drawer');

  const showPro = showSectionMySpace && isModuleVisible('pro_dashboard', 'drawer');
  const showWallet = showSectionMySpace && isModuleVisible('wallet', 'drawer');
  const showMonetization = showSectionMySpace && isModuleVisible('monetization', 'drawer');

  const showSettings = showSectionAppSupport && isModuleVisible('settings', 'drawer');
  const showHelp = showSectionAppSupport && isModuleVisible('support', 'drawer');
  const showSupportChat = showSectionAppSupport && isModuleVisible('support_chat', 'drawer');
  const showPwa = showSectionAppSupport && isSuperFounder && isModuleVisible('pwa_diagnostic', 'drawer');
  const showFounder = isSuperFounder && isModuleVisible('founder_throne', 'drawer');

  // Disable background scrolling when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="drawer fixed inset-0 z-[9999] flex animate-in fade-in duration-200">
      
      {/* 1. Backdrop Overlay */}
      <div 
        className="drawer-backdrop fixed inset-0 bg-black/75 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* 2. Left Slide-out Panel (Occupies ~82% of screen width, max 320px) */}
      <aside 
        className="relative w-[82%] max-w-[320px] h-full bg-[#0A0A0A] light:bg-[#FBF9F4] border-r border-gray-800/90 light:border-[#E5E0D5] shadow-2xl flex flex-col z-20 overflow-hidden rounded-tr-lg rounded-br-lg animate-in slide-in-from-left duration-300 ease-out text-[#171513] dark:text-white"
        aria-label="Menu principal"
      >
        
        {/* Drawer Header */}
        <div className="p-4 border-b border-gray-800/80 light:border-[#3A3A3A] flex items-center justify-between bg-[#050505] light:bg-[#1E1E1E]">
          <div className="flex items-center gap-2.5">
            <div className="p-1 rounded-lg bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
              <AfriSOSLogo 
                variant="symbol" 
                theme={theme} 
                size="sm" 
                animated={false} 
              />
            </div>
            <div className="flex flex-col">
              <span className="font-serif font-black tracking-wider text-sm text-white leading-none">
                <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
              </span>
              <span className="text-[10px] text-gray-400 font-medium mt-0.5 leading-none">
                Le SOS à portée de main
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] transition-colors active:scale-95"
            aria-label="Fermer le menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 scroll-smooth">
          
          {/* A. MINI-CARTE PROFIL (Haut du Drawer) */}
          {(!isGuest && user && user.id !== 'guest_user_id') ? (
            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
              <div className="flex items-start gap-3">
                <UserAvatar 
                  user={user}
                  src={user.avatar} 
                  name={user.name}
                  frameId={user.avatarFrameId} 
                  auraId={user.avatarAuraId}
                  accessoryId={user.avatarAccessoryId}
                  size={48}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <h3 className="text-sm font-black text-[#171513] dark:text-white truncate">
                      {user.name}
                    </h3>
                    {(isSentinelModuleActive && (user.role === 'SENTINEL' || (user.sentinelStatus as string) === 'APPROVED' || user.sentinelStatus === 'ACTIVE')) && (
                      <span title="Sentinelle Certifiée">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#6B6661] font-medium mt-0.5">
                    <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{selectedCity.name}</span>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
                      {statusLabel}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 light:text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                      {user.trustScore}/100 Confiance
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="w-full pt-2.5 border-t border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-xs font-bold text-[#D4AF37] light:text-[#A98720] hover:underline active:opacity-80"
              >
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span>Voir mon profil</span>
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-800/80 light:bg-gray-200 border border-gray-700 light:border-gray-300 flex items-center justify-center shrink-0 text-gray-400 light:text-gray-600">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-black text-[#171513] dark:text-white truncate">
                    Non connecté
                  </h3>
                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#6B6661] font-medium mt-0.5">
                    <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{selectedCity.name}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BOUTON ZONE (Entre le profil et la section Sécurité & Vigilance, avec son contenu exact) */}
          <div className="w-full" data-testid="drawer-zone-section">
            <button
              type="button"
              data-testid="drawer-zone-button"
              onClick={() => setShowCityMenu(true)}
              className="w-full p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 text-[#D4AF37] light:text-[#A98720] transition-all flex items-center justify-between text-left active:scale-[0.99] min-h-[44px] shadow-2xs cursor-pointer"
              title="Sélectionner une zone d'opération manuelle"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
                      Zone
                    </span>
                    <span className="text-xs font-bold text-[#171513] dark:text-white truncate">
                      • {selectedCity.flag} {selectedCity.name}
                    </span>
                  </div>
                  <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                    Territoire &amp; Zone d&apos;Opération
                  </span>
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
            </button>
          </div>

          {/* B. SECTION 1: SÉCURITÉ & VIGILANCE */}
          {showSectionSecurity && (showMap || showTripProtection || showFamily || showCopilot) && (
            <div className="space-y-1.5" data-testid="drawer-security-section">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                SÉCURITÉ & VIGILANCE
              </span>

              <div className="space-y-1">
                {/* Carte Interactive & Radars */}
                {showMap && onOpenMap && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMap();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99] min-h-[44px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <MapIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Carte Interactive & Radars
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('map')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Incidents, alertes & territoires réels
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Protection de Trajet */}
                {showTripProtection && onOpenTripProtection && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenTripProtection();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-red-500/10 text-red-400 group-hover:bg-red-500 group-hover:text-black transition-colors shrink-0">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Protection de Trajet
                          </span>
                          {(isSuperFounder || getModuleStatus('trip_protection') === 'COMING_SOON') && (
                            <FounderStatusBadge status={getModuleStatus('trip_protection')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Escorte GPS & évitement
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Cercle Familial */}
                {showFamily && onOpenFamily && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenFamily();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-black transition-colors shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Cercle Familial
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('family')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Suivi & sécurité proches
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Assistant IA Copilot */}
                {showCopilot && onOpenCopilot && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCopilot();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black transition-colors shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Raphaël AI
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('copilot')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Intelligence, évolution & compétences
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* C. SECTION 2: DÉCOUVERTE & SERVICES */}
          {showSectionDiscovery && (showExplore || showPublications || showServices || showIntelligence || showInbox || (isScamHunterActive && Boolean(onOpenScamReport))) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                DÉCOUVERTES & SERVICES
              </span>

              <div className="space-y-1">
                {/* Publications Citoyennes */}
                {showPublications && onOpenPublications && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPublications();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Newspaper className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Fil Communautaire en Direct
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('publications')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Fil d'actualités, photos & vidéos
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Explorer la Métropole */}
                {showExplore && onOpenExplore && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenExplore();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Explorer la Métropole
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('explore')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Quartiers, fiches & consignes
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Services & Secours */}
                {showServices && onOpenServices && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenServices();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-orange-500/10 text-orange-400 group-hover:bg-orange-500 group-hover:text-black transition-colors shrink-0">
                        <PhoneCall className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Services & Dépannage
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('services')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Numéros d'urgence & secours 24/7
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Intelligence Territoriale */}
                {showIntelligence && onOpenIntelligence && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenIntelligence();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors shrink-0">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Intelligence Territoriale
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('intelligence')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Analyses & Cartographie
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Communications & Alertes */}
                {showInbox && onOpenCommunications && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCommunications();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-black transition-colors shrink-0">
                        <Inbox className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Communications & Alertes
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('inbox')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Annonces & informations officielles
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Chasseur d'arnaques (Scam Hunter) - Bêta */}
                {isScamHunterActive && onOpenScamReport && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenScamReport();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 group-hover:bg-amber-500 group-hover:text-black transition-colors shrink-0">
                        <ShieldAlert className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Chasseur d'arnaques
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400">
                            BÊTA
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Signaler un numéro, lien ou abus
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* D. SECTION 3: MON ESPACE & OFFRES */}
          {showSectionMySpace && (showWallet || showMonetization || showPro) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                MON ESPACE & OFFRES
              </span>

              <div className="space-y-1">
                {/* Wallet */}
                {showWallet && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenWallet?.();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Wallet
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('wallet')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Crédit prépayé & services
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Abonnement & Offres */}
                {showMonetization && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMonetization();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Crown className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Abonnement & Offres
                          </span>
                          {(isSuperFounder || getModuleStatus('monetization') === 'COMING_SOON') && (
                            <FounderStatusBadge status={getModuleStatus('monetization')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Pass Sécurité & Pro
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Espace Pro */}
                {showPro && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPro();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Espace Pro
                          </span>
                          {(isSuperFounder || getModuleStatus('pro_dashboard') === 'COMING_SOON') && (
                            <FounderStatusBadge status={getModuleStatus('pro_dashboard')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Command & Enterprise
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* E. SECTION 4: APPLICATION & SUPPORT */}
          {showSectionAppSupport && (showSettings || showHelp || showSupportChat || showPwa) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                APPLICATION & SUPPORT
              </span>

              <div className="space-y-1">
                {/* Paramètres */}
                {showSettings && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-gray-800 light:bg-[#EFECE3] text-gray-300 light:text-[#171513] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Settings className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Paramètres
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('settings')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Thème, langue, sécurité
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Aide & assistance */}
                {showHelp && onOpenHelp && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenHelp();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors shrink-0">
                        <HelpCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Aide & assistance
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('support')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          FAQ, guides, recherche
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Contacter l'assistance */}
                {showSupportChat && onOpenSupportChat && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSupportChat();
                    }}
                    className="w-full p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 hover:border-[#D4AF37] transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37] text-black font-bold shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-[#D4AF37] block">
                            Messagerie Assistance
                          </span>
                          {supportUnreadCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white animate-pulse">
                              {supportUnreadCount}
                            </span>
                          )}
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('support_chat')} />
                          )}
                        </div>
                        <span className="text-[10px] text-[#D4AF37]/80 block truncate">
                          Chat direct avec un conseiller
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Diagnostic PWA */}
                {showPwa && onOpenPwaDiagnostic && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPwaDiagnostic();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 group-hover:bg-purple-500 group-hover:text-black transition-colors shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Diagnostic PWA
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('pwa_diagnostic')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Statut cache & SW
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

              </div>
            </div>
          )}

          {/* Centre Fondateur / THE THRONE (Indépendant pour rester accessible au Fondateur) */}
          {showFounder && onOpenFounderDashboard && (
            <button
              onClick={() => {
                onClose();
                onOpenFounderDashboard();
              }}
              className="w-full p-3 rounded-2xl bg-gradient-to-r from-[#21170A] via-[#16130B] to-[#0D121B] light:bg-gradient-to-r light:from-amber-100 light:via-[#FAF7F0] light:to-amber-50 border-2 border-[#D4AF37]/70 hover:border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.25)] transition-all flex items-center justify-between text-left group active:scale-[0.98] relative overflow-hidden my-1"
            >
              <div className="absolute top-0 right-0 w-16 h-16 bg-[#D4AF37]/10 rounded-full blur-xl pointer-events-none" />
              
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#997819] text-black font-black flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform">
                  <Crown className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black font-serif text-[#D4AF37] light:text-[#7A5B00] uppercase tracking-wide block">
                      THE THRONE
                    </span>
                    <span className="text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#7A5B00] border border-[#D4AF37]/40 uppercase">
                      SOUVERAIN
                    </span>
                    {totalPendingCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white shadow-xs animate-pulse">
                        {formatBadge(totalPendingCount)}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-gray-300 light:text-[#6B6661] block font-mono">
                    Centre de Commandement AfriSOS
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#D4AF37] light:text-[#7A5B00] group-hover:translate-x-1 transition-transform relative z-10" />
            </button>
          )}

        </div>

        {/* Drawer Footer */}
        <div className="p-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-[#050505] light:bg-[#FFFFFF] text-center space-y-2">
          {(!isGuest && user && user.id !== 'guest_user_id') ? (
            <button
              type="button"
              onClick={async () => {
                onClose();
                await signOutUser();
              }}
              className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 light:bg-red-600 light:hover:bg-red-700 border border-red-500 text-white font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] min-h-[44px] shadow-lg"
            >
              <LogOut className="w-4 h-4 text-white" />
              <span>Se Déconnecter</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                triggerAuthRequiredModal('Connexion au compte citoyen');
              }}
              className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] min-h-[44px] shadow-lg"
            >
              <User className="w-4 h-4 text-black" />
              <span>Se Connecter / Rejoindre AfriSOS</span>
            </button>
          )}

          <p className="text-[10px] font-mono font-bold text-gray-500 light:text-[#57524D]">
            AfriSOS v{APP_VERSION} • Infrastructure Territory
          </p>
        </div>

      </aside>

      {/* MODAL SÉLECTEUR DE PAYS & VILLES MANUEL (Contenu exact du bouton Zone) */}
      {showCityMenu && (
        <>
          <div 
            className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => {
              setShowCityMenu(false);
              setSearchQuery('');
            }} 
          />

          <div
            data-testid="drawer-zone-modal"
            className="fixed left-4 right-4 top-14 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[460px] max-w-[calc(100vw-32px)] max-h-[82vh] z-[10001] rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 afrisos-desktop-dropdown"
          >
            {/* Header du sélecteur */}
            <div className="px-4 py-3.5 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between bg-white/[0.02] light:bg-black/[0.02]">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37]">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-serif font-black text-[#171513] dark:text-white tracking-wide">
                    Territoire &amp; Zone d&apos;Opération
                  </h3>
                  <p className="text-[10px] text-gray-400 light:text-[#8C867E]">
                    Sélectionnez votre pays et votre commune d&apos;intervention
                  </p>
                </div>
              </div>

              <button
                type="button"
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
                    type="button"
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
              {(visibleCountriesList || []).map((country) => {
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
                              : country.region || "Afrique de l'Ouest"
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
                                    type="button"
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
                                    type="button"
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
                                <span>Villes de l&apos;Intérieur &amp; Capitales</span>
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
                                    type="button"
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
                            Aucune commune ou ville ne correspond à &quot;{searchQuery}&quot;.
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
    </div>
  );
};
