import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PUBLIC_SEO_PAGES } from '../../config/publicSeoPages';
import { PublicPagesEditorModal } from '../founder/PublicPagesEditorModal';
import { parseAppLink, APP_LINK_ERRORS } from '../../utils/openAppLink';
import { QuickPanelModal } from '../founder/QuickPanelModal';
import { 
  X, 
  User, 
  Crown, 
  Briefcase, 
  ShieldCheck, 
  Info,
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
  Building2,
  Clock,
  CloudSun,
  Activity,
  UserSearch,
  PackageSearch
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { SentinelleUser, CityPreset } from '../../types';
import { useSentinelAccess } from '../../hooks/useSentinelAccess';
import { useBarSlot } from '../../hooks/useBarSlot';
import { IVORIAN_COMMUNES_AND_CITIES, SupportedCountry } from '../../data/locations';
import { ThemeMode } from '../../utils/storage';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useAuth, AFRICAN_DEFAULT_AVATAR } from '../../context/AuthContext';
import { useHeaderSyncContext } from '../../context/HeaderSyncContext';
import { ModuleStatus } from '../../types/moduleRegistry';
import { APP_VERSION } from '../../config/appVersion';
import { useAppVersion } from '../../hooks/useAppVersion';
import { useTrustIndex } from '../../hooks/useTrustIndex';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';
import { UserAvatar } from '../shared/UserAvatar';
import { Bot } from 'lucide-react';
import { getUserStatusLabel } from '../../utils/userStatus';
import { ZoneSelectorModal } from '../modals/ZoneSelectorModal';
import { CommunicationsService } from '../../services/communityService';
import { COMMUNICATIONS_SEEN_EVENT } from '../../utils/communicationsEvents';

const FounderStatusBadge: React.FC<{ status: ModuleStatus }> = ({ status }) => {
  if (status === 'ACTIVE') return null;
  // Simple indication discrète (visible seulement par le fondateur), collée en haut à droite
  let text = 'désactivé';
  let color = 'text-red-500 light:text-red-700';
  if (status === 'COMING_SOON') {
    text = 'bientôt disponible';
    color = 'text-[#D4AF37] light:text-[#8C7322]';
  } else if (status === 'MAINTENANCE') {
    text = 'maintenance';
    color = 'text-amber-400 light:text-amber-700';
  } else if (status === 'HIDDEN') {
    text = 'masqué';
    color = 'text-gray-400 light:text-stone-600';
  }
  return (
    <span data-testid="founder-status-badge" className={`absolute top-0.5 right-2 text-[10px] leading-none font-medium lowercase pointer-events-none ${color}`}>
      {text}
    </span>
  );
};

// Mémoire de la position de défilement du menu latéral (conservée pendant la session)
let savedDrawerScrollTop = 0;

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
  onOpenMissingPersons?: () => void;
  onOpenLostFound?: () => void;
  onOpenCommunityTrust?: () => void;
  onOpenMap?: () => void;
  onOpenCopilot?: () => void;
  onOpenDailySummary?: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenAbout?: () => void;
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
  onOpenMissingPersons,
  onOpenLostFound,
  onOpenCommunityTrust,
  onOpenMap,
  onOpenCopilot,
  onOpenDailySummary,
  onOpenSettings,
  onOpenHelp,
  onOpenSupportChat,
  onOpenAbout,
  onOpenPwaDiagnostic,
  onOpenFounderDashboard,
  isSuperFounder,
  onOpenScamReport,
  isScamHunterActive
}) => {
  const appVersionState = useAppVersion();

  const { isModuleVisible, getModuleStatus, isSuperFounder: registryIsSuperFounder } = useModuleRegistry();
  // En mode utilisateur, le fondateur voit exactement ce que voit un citoyen (isSuperFounder dépend du Mode Fondateur)
  const effectiveIsSuperFounder = Boolean(isSuperFounder || registryIsSuperFounder);
  const checkDrawerVisible = (moduleId: string): boolean =>
    effectiveIsSuperFounder || isModuleVisible(moduleId, 'drawer');
  const { visibleCountriesList } = useCountryRegistry();
  const { isGuest, isAuthenticated, signOutUser, triggerAuthRequiredModal, user: authUser, firebaseUser } = useAuth();
  const {
    locationStatus,
    locationText,
    weatherStatus,
    weatherData,
    localTimeStr,
    criticalAlertsCount,
    activeAlertsCount
  } = useHeaderSyncContext();
  const { totalPendingCount, formatBadge } = useFounderPendingCounts();
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);

  const [showCityMenu, setShowCityMenu] = useState(false);
  const [isZoneMetricsExpanded, setIsZoneMetricsExpanded] = useState(false);
  const [expandedCountry, setExpandedCountry] = useState<string>('CI');
  const [searchQuery, setSearchQuery] = useState('');
  const [isPublicPagesOpen, setIsPublicPagesOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<{ path: string; label: string } | null>(null);
  const [isOpenLinkOpen, setIsOpenLinkOpen] = useState(false);
  const [isQuickOpen, setIsQuickOpen] = useState(false);
  // Menu plus court : seule la section Sécurité est ouverte au départ, les autres se déplient d'un toucher
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ security: true, discovery: false, myspace: false, support: true });
  const toggleSection = (k: string) => setOpenSections(prev => ({ ...prev, [k]: !prev[k] }));
  const [openLinkValue, setOpenLinkValue] = useState('');
  const [openLinkError, setOpenLinkError] = useState('');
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
  const drawerIsFounder = Boolean(user && (user.role === 'FOUNDER' || (user as any).isFounder === true || (user as any).role === 'SUPER_FOUNDER'));
  const realTrustIndex = useTrustIndex(effectiveUser?.id, Boolean(effectiveUser) && !drawerIsFounder);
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

  const showSectionSecurity = checkDrawerVisible('drawer_security_vigilance');
  const showSectionDiscovery = checkDrawerVisible('drawer_discovery_services');
  const showSectionMySpace = checkDrawerVisible('drawer_my_space_offers');
  const showSectionAppSupport = checkDrawerVisible('drawer_app_support');

  // La page choisie pour la barre du bas n'est plus répétée dans le menu (elle y revient si on en choisit une autre).
  // La Carte est déjà dans la barre du bas : jamais dans le menu.
  const barSlot = useBarSlot();
  const showMap = false;
  const showFamily = showSectionSecurity && checkDrawerVisible('family') && barSlot !== 'family';
  const showTripProtection = showSectionSecurity && checkDrawerVisible('trip_protection') && barSlot !== 'trip_protection';
  const showCopilot = showSectionSecurity && checkDrawerVisible('copilot');

  const showSentinel = checkDrawerVisible('sentinel');
  // Sentinelles n'apparaît dans le menu que s'il a perdu sa place dans la barre du bas (page favorite choisie et utilisable)
  const sentinelAccess = useSentinelAccess();
  const sentinelLostNavPlace = barSlot !== 'sentinel';
  const showIntelligence = showSectionDiscovery && checkDrawerVisible('intelligence');
  const showInbox = showSectionDiscovery && checkDrawerVisible('inbox');

  // Pastille « annonces non lues » sur Communications & Alertes (jamais mélangée aux notifications)
  const [commUnread, setCommUnread] = useState<number>(0);
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !showInbox) {
      setCommUnread(0);
      return;
    }
    let stopped = false;
    const refresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      CommunicationsService.list().then((r) => { if (!stopped) setCommUnread(r.unread); }).catch(() => {});
    };
    const onSeen = () => setCommUnread(0);
    refresh();
    const timer = setInterval(refresh, 120000);
    window.addEventListener(COMMUNICATIONS_SEEN_EVENT, onSeen);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener(COMMUNICATIONS_SEEN_EVENT, onSeen);
    };
  }, [firebaseUser?.uid, showInbox]);
  const showExplore = showSectionDiscovery && checkDrawerVisible('explore') && barSlot !== 'explore';
  const showPublications = showSectionDiscovery && checkDrawerVisible('publications') && barSlot !== 'publications';
  const showServices = showSectionDiscovery && checkDrawerVisible('services') && barSlot !== 'services';
  const showMissingPersons = showSectionDiscovery && checkDrawerVisible('missing_persons') && barSlot !== 'missing_persons';
  const showLostFound = effectiveIsSuperFounder || (showSectionDiscovery && isModuleVisible('lost_found', 'drawer'));
  const showCommunityTrust = showSectionDiscovery && checkDrawerVisible('community_trust');

  const showPro = showSectionMySpace && checkDrawerVisible('pro_dashboard');
  const showWallet = showSectionMySpace && checkDrawerVisible('wallet');
  const showMonetization = showSectionMySpace && checkDrawerVisible('monetization');

  const showSettings = showSectionAppSupport && checkDrawerVisible('settings');
  const showHelp = showSectionAppSupport && checkDrawerVisible('support');
  const showSupportChat = showSectionAppSupport && checkDrawerVisible('support_chat');
  // « Qui est derrière AfriSOS » : dernier bouton du menu (visibilité suivie par le module « about »)
  const showAboutPage = showSectionAppSupport && isModuleVisible('about');
  const showPwa = showSectionAppSupport && effectiveIsSuperFounder && checkDrawerVisible('pwa_diagnostic');
  const showFounder = effectiveIsSuperFounder && checkDrawerVisible('founder_throne');
  // Pages publiques (SEO) : raccourcis réservés au Fondateur, sous « Diagnostic PWA »
  const showPublicPages = showSectionAppSupport && effectiveIsSuperFounder;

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

  const drawerScrollRef = useRef<HTMLDivElement | null>(null);

  // Restaure la position de défilement à la réouverture du menu (retour depuis Paramètres, etc.)
  useLayoutEffect(() => {
    if (!isOpen) return;
    const el = drawerScrollRef.current;
    if (el && savedDrawerScrollTop > 0) {
      try {
        el.scrollTo({ top: savedDrawerScrollTop, behavior: 'instant' as ScrollBehavior });
      } catch {
        el.scrollTop = savedDrawerScrollTop;
      }
    }
  }, [isOpen]);

  const publicPagesModal = isPublicPagesOpen && showPublicPages && typeof document !== 'undefined' ? createPortal(
    <div
      data-testid="public-pages-modal"
      data-desktop-overlay="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={() => setIsPublicPagesOpen(false)}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#0B0B0C] light:bg-white border border-[#D4AF37]/40 p-5 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white light:text-[#171513]">Pages publiques</h3>
          <button type="button" onClick={() => setIsPublicPagesOpen(false)} aria-label="Fermer" className="px-3 py-1.5 rounded-full bg-white/10 light:bg-black/5 text-xs font-bold text-white light:text-[#171513] cursor-pointer">Fermer ✕</button>
        </div>
        <p className="text-[11px] text-gray-400 light:text-[#6B6661]">Ces pages sont lues par Google. Touche le nom pour l'ouvrir, ou « Modifier » pour changer ses textes.</p>
        {PUBLIC_SEO_PAGES.map((pg) => (
          <div key={pg.path} className="flex items-stretch gap-2">
            <button
              type="button"
              data-testid={`public-page-${pg.path.slice(1)}`}
              onClick={() => { try { window.open(pg.path, '_blank', 'noopener'); } catch { window.location.assign(pg.path); } }}
              className="flex-1 min-w-0 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-black text-left flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <span className="truncate">{pg.label}</span>
              <span className="font-mono text-[10px] opacity-70 shrink-0 hidden min-[400px]:inline">{pg.path}</span>
            </button>
            <button
              type="button"
              data-testid={`public-page-edit-${pg.path.slice(1)}`}
              onClick={() => setEditingPage({ path: pg.path, label: pg.label })}
              className="shrink-0 min-h-[44px] px-3 rounded-xl bg-white/10 light:bg-black/5 border border-[#D4AF37]/40 text-white light:text-[#171513] text-xs font-black cursor-pointer active:scale-95 transition-transform"
            >
              Modifier
            </button>
          </div>
        ))}
      </div>
    </div>,
    document.body
  ) : null;

  const openLinkModal = isOpenLinkOpen && showPublicPages && typeof document !== 'undefined' ? createPortal(
    <div
      data-testid="open-link-modal"
      data-desktop-overlay="true"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      onClick={() => setIsOpenLinkOpen(false)}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#0B0B0C] light:bg-white border border-[#D4AF37]/40 p-5 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white light:text-[#171513]">Ouvrir un lien</h3>
          <button type="button" onClick={() => setIsOpenLinkOpen(false)} aria-label="Fermer" className="px-3 py-1.5 rounded-full bg-white/10 light:bg-black/5 text-xs font-bold text-white light:text-[#171513] cursor-pointer">Fermer</button>
        </div>
        <p className="text-[11px] text-gray-400 light:text-[#6B6661]">Colle un lien AfriSOS (par exemple une invitation « contact proche ») puis valide : la page s'ouvre ici.</p>
        <input
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          data-testid="open-link-input"
          value={openLinkValue}
          onChange={(e) => { setOpenLinkValue(e.target.value); setOpenLinkError(''); }}
          placeholder="https://afrisos.online/c/…"
          className="w-full min-h-[44px] px-3 rounded-xl bg-white/10 light:bg-black/5 border border-white/10 light:border-black/10 text-xs text-white light:text-[#171513]"
        />
        {openLinkError && <p data-testid="open-link-error" className="text-[11px] font-bold text-red-400">{openLinkError}</p>}
        <button
          type="button"
          data-testid="open-link-submit"
          onClick={() => {
            const r = parseAppLink(openLinkValue, window.location.hostname);
            if (r.ok === false) { setOpenLinkError(APP_LINK_ERRORS[r.reason]); return; }
            window.location.assign(r.target);
          }}
          className="w-full min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer active:scale-95 transition-all"
        >
          Ouvrir
        </button>
      </div>
    </div>,
    document.body
  ) : null;

  const pageEditorModal = editingPage && showPublicPages ? <PublicPagesEditorModal path={editingPage.path} label={editingPage.label} onClose={() => setEditingPage(null)} /> : null;

  const quickModal = isQuickOpen && showPublicPages ? <QuickPanelModal onClose={() => setIsQuickOpen(false)} /> : null;

  if (!isOpen) return (<>{publicPagesModal}{openLinkModal}{quickModal}{pageEditorModal}</>);

  return (
    <div className="drawer fixed inset-0 z-[9999] flex animate-in fade-in duration-200">
      
      {/* 1. Backdrop Overlay : voile d'ombre noire léger + floutage doux sur la partie ouverte de l'écran */}
      <div 
        className="drawer-backdrop fixed inset-0 bg-black/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* 2. Left Slide-out Panel (Occupies ~82% of screen width, max 320px) */}
      <aside 
        className="relative w-[82%] max-w-[320px] h-full bg-[#0A0A0A] light:bg-[#FBF9F4] border-r border-gray-800/90 light:border-[#E5E0D5] shadow-[14px_0_44px_rgba(0,0,0,0.48)] flex flex-col z-20 overflow-hidden rounded-tr-lg rounded-br-lg animate-in slide-in-from-left duration-300 ease-out text-[#171513] dark:text-white"
        aria-label="Menu principal"
      >
        
        {/* Drawer Header */}
        <div className="afrisos-safe-drawer-header p-4 border-b border-gray-800/80 light:border-[#3A3A3A] flex items-center justify-between bg-[#050505] light:bg-[#1E1E1E] shrink-0">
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
            className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] transition-colors active:scale-95 cursor-pointer"
            aria-label="Fermer le menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          ref={drawerScrollRef}
          onScroll={(e) => { savedDrawerScrollTop = e.currentTarget.scrollTop; }}
          className="flex-1 overflow-y-auto p-4 space-y-5 scroll-smooth"
        >
          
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
                      {drawerIsFounder ? `${user.trustScore}/100 Confiance` : (realTrustIndex !== null ? `${realTrustIndex}/100 Confiance` : 'Confiance : en calcul')}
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
                <UserAvatar
                  user={authUser || user}
                  src={(authUser || user)?.avatar || AFRICAN_DEFAULT_AVATAR}
                  name={(authUser || user)?.name}
                  frameId={(authUser || user)?.avatarFrameId}
                  auraId={(authUser || user)?.avatarAuraId}
                  accessoryId={(authUser || user)?.avatarAccessoryId}
                  size={48}
                />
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

          {/* BOUTON ZONE ET SOUS-MODULE DE ZONE (Localisation, Météo, Heure, Vigilance) */}
          <div className="w-full space-y-2" data-testid="drawer-zone-section">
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

            {onOpenDailySummary && checkDrawerVisible('daily_summary') && (
              <button
                type="button"
                data-testid="drawer-daily-summary-button"
                onClick={() => {
                  onClose();
                  onOpenDailySummary();
                }}
                className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99] min-h-[44px] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#171513] dark:text-white block">Sommaire du jour</span>
                    <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">Le point de situation de ta zone</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
              </button>
            )}

          </div>

          {/* B. SECTION 1: SÉCURITÉ & VIGILANCE */}
          {showSectionSecurity && (showMap || showTripProtection || showFamily || showCopilot) && (
            <div className="space-y-1.5" data-testid="drawer-security-section">
              <div className="relative flex items-center justify-between px-1">
                <button type="button" data-testid="drawer-section-toggle-security" aria-expanded={openSections.security} onClick={() => toggleSection('security')} className="w-full min-h-[44px] px-3 rounded-xl flex flex-row-reverse items-center justify-between gap-2 text-left text-xs font-mono font-bold uppercase tracking-wider text-[#8a6d12] dark:text-[#D4AF37] light:text-[#7A5B00] bg-transparent border border-[#D4AF37]/30 active:bg-[#D4AF37]/10 transition-colors">
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openSections.security ? '' : '-rotate-90'}`} />
                  SÉCURITÉ & VIGILANCE
                </button>
                {effectiveIsSuperFounder && (
                  <FounderStatusBadge status={getModuleStatus('drawer_security_vigilance')} />
                )}
              </div>

              <div className={`space-y-1.5 pt-1 ml-4 pl-2 border-l border-[#D4AF37]/30 ${openSections.security ? '' : 'hidden'}`}>
                {/* Sentinelles : visible ici seulement s'il a perdu sa place dans la barre du bas */}
                {showSentinel && sentinelAccess && sentinelLostNavPlace && onOpenSentinelHub && (
                  <button
                    data-testid="drawer-sentinel-item"
                    onClick={() => {
                      onClose();
                      onOpenSentinelHub();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Sentinelles</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">Veille citoyenne & missions</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Carte Interactive & Radars */}
                {showMap && onOpenMap && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMap();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99] min-h-[44px]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black transition-colors shrink-0">
                        <Bot className="w-4 h-4" />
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
          {((showSectionDiscovery && (showExplore || showPublications || showServices || showMissingPersons || showIntelligence || showInbox || ((isScamHunterActive || effectiveIsSuperFounder) && Boolean(onOpenScamReport)))) || showLostFound) && (
            <div className="space-y-1.5">
              <div className="relative flex items-center justify-between px-1">
                <button type="button" data-testid="drawer-section-toggle-discovery" aria-expanded={openSections.discovery} onClick={() => toggleSection('discovery')} className="w-full min-h-[44px] px-3 rounded-xl flex flex-row-reverse items-center justify-between gap-2 text-left text-xs font-mono font-bold uppercase tracking-wider text-[#8a6d12] dark:text-[#D4AF37] light:text-[#7A5B00] bg-transparent border border-[#D4AF37]/30 active:bg-[#D4AF37]/10 transition-colors">
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openSections.discovery ? '' : '-rotate-90'}`} />
                  DÉCOUVERTES & SERVICES
                </button>
                {effectiveIsSuperFounder && (
                  <FounderStatusBadge status={getModuleStatus('drawer_discovery_services')} />
                )}
              </div>

              <div className={`space-y-1.5 pt-1 ml-4 pl-2 border-l border-[#D4AF37]/30 ${openSections.discovery ? '' : 'hidden'}`}>
                {/* Publications Citoyennes */}
                {showPublications && onOpenPublications && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPublications();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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

                {/* Objets perdus et retrouvés */}
                {showLostFound && onOpenLostFound && (
                  <button
                    data-testid="drawer-lost-found-item"
                    onClick={() => { onClose(); onOpenLostFound(); }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <PackageSearch className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Objets perdus et retrouvés</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">Entraide entre quartiers</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Personnes disparues */}
                {showMissingPersons && onOpenMissingPersons && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMissingPersons();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-black transition-colors shrink-0">
                        <UserSearch className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Personnes disparues
                          </span>
                          {effectiveIsSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('missing_persons')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Avis de recherche citoyens modérés
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {showCommunityTrust && onOpenCommunityTrust && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCommunityTrust();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition-colors shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Communauté de confiance
                          </span>
                          {effectiveIsSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('community_trust')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Parrainage, voisinage, transparence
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                          {commUnread > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white">
                              {commUnread}
                            </span>
                          )}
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

                {/* Chasseur d'arnaques (Scam Hunter) */}
                {isScamHunterActive && onOpenScamReport && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenScamReport();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
              <div className="relative flex items-center justify-between px-1">
                <button type="button" data-testid="drawer-section-toggle-myspace" aria-expanded={openSections.myspace} onClick={() => toggleSection('myspace')} className="w-full min-h-[44px] px-3 rounded-xl flex flex-row-reverse items-center justify-between gap-2 text-left text-xs font-mono font-bold uppercase tracking-wider text-[#8a6d12] dark:text-[#D4AF37] light:text-[#7A5B00] bg-transparent border border-[#D4AF37]/30 active:bg-[#D4AF37]/10 transition-colors">
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openSections.myspace ? '' : '-rotate-90'}`} />
                  MON ESPACE & OFFRES
                </button>
                {effectiveIsSuperFounder && (
                  <FounderStatusBadge status={getModuleStatus('drawer_my_space_offers')} />
                )}
              </div>

              <div className={`space-y-1.5 pt-1 ml-4 pl-2 border-l border-[#D4AF37]/30 ${openSections.myspace ? '' : 'hidden'}`}>
                {/* Wallet */}
                {showWallet && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenWallet?.();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Boutique
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('wallet')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Jetons, offres & abonnements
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
              <div className="relative flex items-center justify-between px-1">
                <button type="button" data-testid="drawer-section-toggle-support" aria-expanded={openSections.support} onClick={() => toggleSection('support')} className="w-full min-h-[44px] px-3 rounded-xl flex flex-row-reverse items-center justify-between gap-2 text-left text-xs font-mono font-bold uppercase tracking-wider text-[#8a6d12] dark:text-[#D4AF37] light:text-[#7A5B00] bg-transparent border border-[#D4AF37]/30 active:bg-[#D4AF37]/10 transition-colors">
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${openSections.support ? '' : '-rotate-90'}`} />
                  APPLICATION & SUPPORT
                </button>
                {effectiveIsSuperFounder && (
                  <FounderStatusBadge status={getModuleStatus('drawer_app_support')} />
                )}
              </div>

              <div className={`space-y-1.5 pt-1 ml-4 pl-2 border-l border-[#D4AF37]/30 ${openSections.support ? '' : 'hidden'}`}>
                {/* Paramètres */}
                {showSettings && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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
                    className="relative w-full p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 hover:border-[#D4AF37] transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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

                {/* Qui est derrière AfriSOS : juste après la Messagerie */}
                {showAboutPage && onOpenAbout && (
                  <button
                    data-testid="drawer-about-item"
                    onClick={() => {
                      onClose();
                      onOpenAbout();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Info className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Qui est derrière AfriSOS</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">Le fondateur, nos engagements, contact</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Diagnostic PWA */}
                {showPwa && onOpenPwaDiagnostic && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPwaDiagnostic();
                    }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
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

                {/* Tableau rapide (lecture seule) — Fondateur seulement */}
                {showPublicPages && (
                  <button
                    type="button"
                    data-testid="drawer-quick-panel"
                    onClick={() => setIsQuickOpen(true)}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition-colors shrink-0">
                        <Activity className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Tableau rapide</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">SMS, paiement, version, état du site</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Ouvrir un lien (invitation contact proche…) — Fondateur seulement */}
                {showPublicPages && (
                  <button
                    type="button"
                    data-testid="drawer-open-link"
                    onClick={() => { setOpenLinkValue(''); setOpenLinkError(''); setIsOpenLinkOpen(true); }}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 group-hover:bg-sky-500 group-hover:text-black transition-colors shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Ouvrir un lien</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">Coller une invitation ou un lien AfriSOS</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Pages publiques (SEO) — Fondateur seulement */}
                {showPublicPages && (
                  <button
                    type="button"
                    data-testid="drawer-public-pages"
                    onClick={() => setIsPublicPagesOpen(true)}
                    className="relative w-full p-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] shadow-[0_1px_0_rgba(0,0,0,0.3)] light:shadow-[0_1px_0_#E5E0D5] active:translate-y-px hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition-colors shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">Pages publiques</span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">À propos, FAQ… (visibles par Google)</span>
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
        <div className="afrisos-safe-drawer-footer p-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-[#050505] light:bg-[#FFFFFF] text-center space-y-2 shrink-0">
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
            AfriSOS {appVersionState.displayVersion} • Infrastructure Territory
          </p>
        </div>

      </aside>

      {/* MODAL SÉLECTEUR DE PAYS & VILLES MANUEL */}
      <ZoneSelectorModal
        isOpen={showCityMenu}
        onClose={() => setShowCityMenu(false)}
        selectedCity={selectedCity}
        testId="drawer-zone-modal"
        onCityChange={(city) => {
          onCityChange?.(city);
          setShowCityMenu(false);
        }}
      />
      {publicPagesModal}
      {openLinkModal}
      {quickModal}
      {pageEditorModal}
    </div>
  );
};
