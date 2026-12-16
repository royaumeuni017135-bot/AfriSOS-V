import React, { useState, useEffect } from 'react';
import { NetworkBadge } from '../common/NetworkBadge';
import { InfoBubble } from '../ui/InfoBubble';
import { AccountPasswordSection } from '../shared/AccountPasswordSection';
import { getReduceMotion, setReduceMotion } from '../../utils/reduceMotion';
import { getPcModeOverride, setPcModeOverride, type PcModeOverride } from '../../utils/pcModeOverride';
import { 
  ArrowLeft, 
  Settings, 
  User, 
  ShieldCheck, 
  Sliders, 
  Sun, 
  Moon, 
  Bell, 
  Smartphone, 
  RefreshCw, 
  LogOut, 
  Crown, 
  Copy, 
  Check, 
  Terminal, 
  Lock, 
  MapPin, 
  CheckCircle2, 
  AlertTriangle, 
  Radio, 
  X,
  LogIn,
  ChevronRight,
  LifeBuoy,
  Info,
  Eye,
  EyeOff,
  Database,
  Globe,
  Share2,
  ExternalLink,
  MessageCircle,
  Zap,
  Sparkles,
  Navigation,
  Users,
  PhoneCall,
  ArrowUp,
  ArrowDown,
  Monitor
} from 'lucide-react';
import { SentinelleUser, CityPreset } from '../../types';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { 
  ThemeMode, 
  getStoredPreferences, 
  savePreferences, 
  flushCloudSettingsSync,
  AppPreferences, 
  TextSize, 
  FontFamily,
  getDisabledFonts,
  HomeQuickActionId,
  normalizeQuickActionsOrder,
  setDisabledFonts
} from '../../utils/storage';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { useAuth } from '../../context/AuthContext';
import { PushNotificationService, PushStatus } from '../../services/PushNotificationService';
import { APP_VERSION, BUILD_TIME } from '../../config/appVersion';
import { useAppVersion } from '../../hooks/useAppVersion';
import { isSupremeFounder, useSupremeFounderClaim } from '../../config/founder';
import { STYLE_CATALOG } from '../../shared/styleShop';
import { StyleService } from '../../services/communityService';
import { PublicationService } from '../../services/PublicationService';
import { PageHeader } from '../Navigation/PageHeader';
import { createPortal } from 'react-dom';
import { QUICK_PAGE_OPTIONS, QUICK_ORIGINAL_IDS } from '../../config/quickPages';
import { NAV_SLOT_OPTIONS, normalizeNavSlot, DEFAULT_NAV_SLOT } from '../../config/navSlot';
import { useSentinelAccess } from '../../hooks/useSentinelAccess';
import { useModuleRegistry, useFeatureBlocked } from '../../context/ModuleRegistryContext';
import { NotificationSoundPicker } from '../settings/NotificationSoundPicker';
import { DataSaverToggle } from '../settings/DataSaverToggle';
import { UserAvatar } from '../shared/UserAvatar';
import { getUserStatusLabel } from '../../utils/userStatus';
import { FounderModeSwitch } from '../founder/FounderModeSwitch';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { NavigationConfigService, NavBarPosition, NavBarStyle } from '../../services/NavigationConfigService';

export interface SettingsViewProps {
  onBack: () => void;
  user?: SentinelleUser;
  selectedCity?: CityPreset;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  textSize: TextSize;
  onSelectTextSize: (size: TextSize) => void;
  fontFamily: FontFamily;
  onSelectFontFamily: (font: FontFamily) => void;
  onOpenFounderDashboard?: () => void;
  onOpenProfileEdit?: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenLegalTexts?: () => void;
  onOpenAbout?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
  isSuperFounder?: boolean;
  isModal?: boolean;
}

type GpsStatusType = 'Disponible' | 'Refusée' | 'Indisponible' | 'En attente';

const AVAILABLE_FONTS: { id: FontFamily; name: string; sample: string; previewClass: string }[] = [
  { 
    id: 'inter', 
    name: 'Inter', 
    sample: 'Le SOS à portée de main. Lisibilité moderne.', 
    previewClass: 'font-preview-inter' 
  },
  { 
    id: 'roboto', 
    name: 'Roboto', 
    sample: 'Le SOS à portée de main. Standard Android.', 
    previewClass: 'font-preview-roboto' 
  },
  { 
    id: 'jakarta', 
    name: 'Plus Jakarta Sans', 
    sample: 'Le SOS à portée de main. Clarté géométrique.', 
    previewClass: 'font-preview-jakarta' 
  },
  { 
    id: 'caveat', 
    name: 'Caveat (Manuscrite)', 
    sample: 'Le SOS à portée de main. Tracé manuscrit vivant.', 
    previewClass: 'font-preview-caveat' 
  },
  { 
    id: 'dancing', 
    name: 'Dancing Script (Cursive)', 
    sample: 'Le SOS à portée de main. Écriture cursive fluide.', 
    previewClass: 'font-preview-dancing' 
  },
  { 
    id: 'marck', 
    name: 'Marck Script (Script)', 
    sample: 'Le SOS à portée de main. Style calligraphique.', 
    previewClass: 'font-preview-marck' 
  },
  { 
    id: 'pacifico', 
    name: 'Pacifico (Cursive Douce)', 
    sample: 'Le SOS à portée de main. Style chaleureux.', 
    previewClass: 'font-preview-pacifico' 
  },
  { 
    id: 'satisfy', 
    name: 'Satisfy (Cursive Élégante)', 
    sample: 'Le SOS à portée de main. Écriture fluide.', 
    previewClass: 'font-preview-satisfy' 
  },
  { 
    id: 'greatvibes', 
    name: 'Great Vibes (Calligraphie Royale)', 
    sample: 'Le SOS à portée de main. Prestige et distinction.', 
    previewClass: 'font-preview-greatvibes' 
  },
  { 
    id: 'kalam', 
    name: 'Kalam (Scribe Africain / Main)', 
    sample: 'Le SOS à portée de main. Tracé authentique.', 
    previewClass: 'font-preview-kalam' 
  },
  { 
    id: 'sacramento', 
    name: 'Sacramento (Script Fine)', 
    sample: 'Le SOS à portée de main. Légèreté élégante.', 
    previewClass: 'font-preview-sacramento' 
  },
  { 
    id: 'playfair', 
    name: 'Playfair Display (Serif)', 
    sample: 'Le SOS à portée de main. Serif haute distinction.', 
    previewClass: 'font-preview-playfair' 
  },
  { 
    id: 'barlow', 
    name: 'Barlow Condensed (Compacte)', 
    sample: 'Le SOS à portée de main. Densité optimisée.', 
    previewClass: 'font-preview-barlow' 
  },
  { 
    id: 'system', 
    name: 'Système', 
    sample: 'Le SOS à portée de main. Typographie native.', 
    previewClass: 'font-preview-system' 
  }
];

function getFontLabel(fontId: FontFamily): string {
  switch (fontId) {
    case 'inter': return 'Inter';
    case 'roboto': return 'Roboto';
    case 'jakarta': return 'Plus Jakarta Sans';
    case 'caveat': return 'Caveat (Manuscrite)';
    case 'dancing': return 'Dancing Script (Cursive)';
    case 'marck': return 'Marck Script (Script)';
    case 'pacifico': return 'Pacifico (Cursive Douce)';
    case 'satisfy': return 'Satisfy (Cursive Élégante)';
    case 'greatvibes': return 'Great Vibes (Calligraphie)';
    case 'kalam': return 'Kalam (Scribe Africain)';
    case 'sacramento': return 'Sacramento (Script Fine)';
    case 'playfair': return 'Playfair Display (Serif)';
    case 'barlow': return 'Barlow Condensed (Compacte)';
    case 'system': return 'Système';
    default: return 'Système';
  }
}

function getFontPreviewClass(fontId: FontFamily): string {
  switch (fontId) {
    case 'inter': return 'font-preview-inter';
    case 'roboto': return 'font-preview-roboto';
    case 'jakarta': return 'font-preview-jakarta';
    case 'caveat': return 'font-preview-caveat';
    case 'dancing': return 'font-preview-dancing';
    case 'marck': return 'font-preview-marck';
    case 'pacifico': return 'font-preview-pacifico';
    case 'satisfy': return 'font-preview-satisfy';
    case 'greatvibes': return 'font-preview-greatvibes';
    case 'kalam': return 'font-preview-kalam';
    case 'sacramento': return 'font-preview-sacramento';
    case 'playfair': return 'font-preview-playfair';
    case 'barlow': return 'font-preview-barlow';
    case 'system': return 'font-preview-system';
    default: return 'font-preview-system';
  }
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  user: initialUser,
  selectedCity,
  theme,
  onSelectTheme,
  textSize,
  onSelectTextSize,
  fontFamily,
  onSelectFontFamily,
  onOpenFounderDashboard,
  onOpenProfileEdit,
  onOpenHelp,
  onOpenSupportChat,
  onOpenLegalTexts,
  onOpenAbout,
  deferredPrompt,
  onInstallPwa,
  isSuperFounder = false,
  isModal = false
}) => {
  const appVersionState = useAppVersion();
  const { user: authUser, firebaseUser, isGuest, signInWithGoogle, signOutUser, updateUserProfile } = useAuth();
  const { getModule, getModuleStatus, isModuleVisible, isModuleOperationalForCitizen } = useModuleRegistry();
  const sentinelAccess = useSentinelAccess();
  const themeOff = useFeatureBlocked('settings_theme');
  const notifOff = useFeatureBlocked('settings_notifications');
  const offlineOff = useFeatureBlocked('settings_offline');
  const isSentinelModuleActive = isModuleVisible('sentinel');
  const showCopilot = isModuleVisible('copilot');
  const showSupport = isModuleVisible('support');
  const showSupportChat = isModuleVisible('support_chat');
  const showAbout = isModuleVisible('about');
  const currentUser = initialUser || authUser;
  const statusLabel = getUserStatusLabel(currentUser, {
    isSentinelModuleActive,
    authCreationTime: firebaseUser?.metadata?.creationTime
  });
  const userEmail = (currentUser?.email || firebaseUser?.email || '').toLowerCase().trim();
  // Outils de test (notification, apparence SOS) : réservés au SEUL Fondateur Suprême
  // (reconnu par UID ou claim, jamais par e-mail ; ni cofondateurs, ni utilisateurs normaux).
  const hasSupremeFounderClaim = useSupremeFounderClaim();
  const founderModeActive = useFounderModeActive();
  const [founderWallpaperId, setFounderWallpaperId] = useState<string>((currentUser as any)?.styleWallpaper || '');
  const canTestPush = Boolean(
    !isGuest &&
    founderModeActive &&
    (hasSupremeFounderClaim || isSupremeFounder(firebaseUser) || isSupremeFounder(currentUser))
  );
  const [isDemoModeActive, setIsDemoModeActive] = useState<boolean>(() => IncidentRepository.isDemoMode());
  const [pcModeOverrideState, setPcModeOverrideState] = useState<PcModeOverride>(() => getPcModeOverride());
  const [reduceMotionOn, setReduceMotionOn] = useState<boolean>(() => getReduceMotion());
  const [disabledFonts, setDisabledFontsState] = useState<string[]>(getDisabledFonts());
  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);
  const [navBarPosition, setNavBarPosition] = useState<NavBarPosition>(() =>
    NavigationConfigService.getInitialPosition()
  );
  const [navBarStyle, setNavBarStyle] = useState<NavBarStyle>(() =>
    NavigationConfigService.getInitialStyle()
  );
  const [isPcMode, setIsPcMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isMobileOrTabletUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
    if (isMobileOrTabletUa && window.innerWidth <= 1024) return false;
    return window.innerWidth >= 900 && window.innerHeight >= 600;
  });

  useEffect(() => {
    const updatePcMode = () => {
      if (typeof window === 'undefined') return;
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      const isMobileOrTabletUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
      if (isMobileOrTabletUa && window.innerWidth <= 1024) {
        setIsPcMode(false);
        return;
      }
      setIsPcMode(window.innerWidth >= 900 && window.innerHeight >= 600);
    };
    window.addEventListener('resize', updatePcMode);
    return () => window.removeEventListener('resize', updatePcMode);
  }, []);

  useEffect(() => {
    const unsubNav = NavigationConfigService.subscribeBarPosition((pos) => {
      setNavBarPosition(pos);
    });
    const unsubStyle = NavigationConfigService.subscribeBarStyle((style) => {
      setNavBarStyle(style);
    });
    return () => {
      unsubNav();
      unsubStyle();
    };
  }, []);

  const handleSelectNavBarPosition = (pos: NavBarPosition) => {
    if (isPcMode) return;
    setNavBarPosition(pos);
    NavigationConfigService.setUserBarPosition(pos);
  };

  const handleSelectNavBarStyle = (style: NavBarStyle) => {
    if (isPcMode) return;
    setNavBarStyle(style);
    NavigationConfigService.setUserBarStyle(style);
  };

  useEffect(() => {
    const unsubscribe = subscribeToContactSettings((settings) => {
      setContactSettings(settings);
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!db) return;
    try {
      const docRef = doc(db, 'systemConfig', 'fonts');
      const unsubscribe = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const list = Array.isArray(data?.disabledFonts) ? data.disabledFonts : [];
          setDisabledFontsState(list);
          setDisabledFonts(list); // Sync fallback in localStorage
        }
      }, (err) => {
        console.warn('[SettingsView] System fonts listener notice:', err?.message || err);
      });
      return () => unsubscribe();
    } catch (error) {
      console.error('[SettingsView] Error subscribing to system fonts:', error);
    }
  }, []);

  // Préférences d'alertes & notifications synchronisées
  const [prefs, setPrefs] = useState<AppPreferences>(() => getStoredPreferences());
  // « Ajouter une page » aux Actions rapides : 1) on choisit la page, 2) on choisit quel raccourci elle remplace
  const [addPageOpen, setAddPageOpen] = useState(false);
  const [addPagePicked, setAddPagePicked] = useState<string | null>(null);

  useEffect(() => {
    const handlePrefsUpdated = (e: any) => {
      setPrefs(e?.detail?.appPrefs || e?.detail || getStoredPreferences());
    };
    window.addEventListener('afrisos_preferences_updated', handlePrefsUpdated);
    window.addEventListener('afrisos_cloud_settings_restored', handlePrefsUpdated);
    return () => {
      window.removeEventListener('afrisos_preferences_updated', handlePrefsUpdated);
      window.removeEventListener('afrisos_cloud_settings_restored', handlePrefsUpdated);
    };
  }, []);

  const handleTogglePref = (key: keyof AppPreferences) => {
    const updatedValue = !prefs[key];
    const newPrefs = savePreferences({ [key]: updatedValue });
    setPrefs(newPrefs);
  };

  // Configuration et ordre des Actions rapides (Accueil)
  const isQuickActionAvailable = (moduleId: string, parentSectionId: string): { visible: boolean; isComingSoon: boolean } => {
    if (typeof isModuleVisible === 'function' && !isModuleVisible(parentSectionId, 'drawer')) {
      return { visible: false, isComingSoon: false };
    }
    const mod = typeof getModule === 'function' ? getModule(moduleId) : undefined;
    const status = typeof getModuleStatus === 'function' ? getModuleStatus(moduleId) : 'ACTIVE';
    if (status === 'HIDDEN' || status === 'INACTIVE' || mod?.isCitizenVisible === false) {
      return { visible: false, isComingSoon: false };
    }
    if (typeof isModuleVisible === 'function' && !isModuleVisible(moduleId, 'drawer')) {
      return { visible: false, isComingSoon: false };
    }
    return { visible: true, isComingSoon: status === 'COMING_SOON' };
  };

  const quickActionCatalog: Array<{
    id: HomeQuickActionId;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    iconColorClass: string;
    visible: boolean;
    isComingSoon: boolean;
  }> = [
    {
      id: 'trip_protection',
      label: 'Mon trajet',
      subtitle: 'Protection itinéraire',
      icon: <Navigation className="w-4 h-4 text-sky-400 light:text-sky-600" />,
      iconColorClass: 'bg-sky-500/10 border-sky-500/20',
      ...isQuickActionAvailable('trip_protection', 'drawer_security_vigilance')
    },
    {
      id: 'family',
      label: 'Cercle familial',
      subtitle: 'Suivi & sécurité proches',
      icon: <Users className="w-4 h-4 text-purple-400 light:text-purple-600" />,
      iconColorClass: 'bg-purple-500/10 border-purple-500/20',
      ...isQuickActionAvailable('family', 'drawer_security_vigilance')
    },
    {
      id: 'services',
      label: 'Services & Dépannage',
      subtitle: "Numéros d'urgence & secours 24/7",
      icon: <PhoneCall className="w-4 h-4 text-emerald-400 light:text-emerald-600" />,
      iconColorClass: 'bg-emerald-500/10 border-emerald-500/20',
      ...isQuickActionAvailable('services', 'drawer_discovery_services')
    },
    {
      id: 'raphael_ia',
      label: 'Raphaël IA',
      subtitle: 'Copilote de sécurité',
      icon: <Sparkles className="w-4 h-4 text-[#D4AF37]" />,
      iconColorClass: 'bg-[#D4AF37]/10 border-[#D4AF37]/25',
      ...isQuickActionAvailable('copilot', 'drawer_security_vigilance')
    }
  ];

  const currentQuickActionsOrder = normalizeQuickActionsOrder(prefs.quickActionsOrder);
  const visibleQuickActions = quickActionCatalog
    .filter((item) => item.visible)
    .sort((a, b) => currentQuickActionsOrder.indexOf(a.id) - currentQuickActionsOrder.indexOf(b.id));

  const handleMoveQuickAction = (targetId: HomeQuickActionId, action: 'up' | 'down' | 'first') => {
    const visibleIds = visibleQuickActions.map((item) => item.id);
    const currentIndex = visibleIds.indexOf(targetId);
    if (currentIndex === -1) return;

    const nextVisibleIds = [...visibleIds];
    if (action === 'first') {
      if (currentIndex === 0) return;
      nextVisibleIds.splice(currentIndex, 1);
      nextVisibleIds.unshift(targetId);
    } else if (action === 'up') {
      if (currentIndex === 0) return;
      const temp = nextVisibleIds[currentIndex - 1];
      nextVisibleIds[currentIndex - 1] = nextVisibleIds[currentIndex];
      nextVisibleIds[currentIndex] = temp;
    } else if (action === 'down') {
      if (currentIndex >= nextVisibleIds.length - 1) return;
      const temp = nextVisibleIds[currentIndex + 1];
      nextVisibleIds[currentIndex + 1] = nextVisibleIds[currentIndex];
      nextVisibleIds[currentIndex] = temp;
    }

    const visibleSet = new Set(visibleIds);
    let visibleCursor = 0;
    const updatedOrder = currentQuickActionsOrder.map((id) => {
      if (visibleSet.has(id)) {
        const replacement = nextVisibleIds[visibleCursor];
        visibleCursor += 1;
        return replacement;
      }
      return id;
    });

    const newPrefs = savePreferences({ quickActionsOrder: normalizeQuickActionsOrder(updatedOrder) });
    setPrefs(newPrefs);
  };

  // État Push Notifications Android réelles (Phase 13.1)
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null);
  const [pushLoading, setPushLoading] = useState<boolean>(false);
  const [pushFeedback, setPushFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const refreshPushStatus = async () => {
    try {
      const status = await PushNotificationService.getPushStatus();
      setPushStatus(status);
      setNotifPerm(status.permission);
    } catch (e) {
      console.warn('[SettingsView] Push status check failed:', e);
    }
  };

  useEffect(() => {
    refreshPushStatus();
  }, []);

  const handleSubscribePush = async () => {
    setPushLoading(true);
    setPushFeedback(null);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : undefined;
      const res = await PushNotificationService.subscribeToPush(currentUser.id, idToken);
      if (res.success) {
        setPushFeedback({
          type: 'success',
          message: 'Notifications système Android activées avec succès !'
        });
        await refreshPushStatus();
      } else {
        setPushFeedback({
          type: 'error',
          message: res.error || "Impossible d'activer les notifications."
        });
      }
    } catch (err: any) {
      setPushFeedback({
        type: 'error',
        message: err?.message || 'Erreur inattendue.'
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleUnsubscribePush = async () => {
    setPushLoading(true);
    setPushFeedback(null);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken() : undefined;
      const res = await PushNotificationService.unsubscribeFromPush(currentUser.id, idToken);
      if (res.success) {
        setPushFeedback({
          type: 'info',
          message: 'Notifications système désactivées.'
        });
        await refreshPushStatus();
      } else {
        setPushFeedback({
          type: 'error',
          message: res.error || 'Erreur lors de la désactivation.'
        });
      }
    } catch (err: any) {
      setPushFeedback({
        type: 'error',
        message: err?.message || 'Erreur.'
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushLoading(true);
    setPushFeedback(null);
    try {
      const idToken = firebaseUser ? await firebaseUser.getIdToken().catch(() => undefined) : undefined;
      const email = currentUser?.email || firebaseUser?.email || undefined;
      const res = await PushNotificationService.sendTestNotification(currentUser.id, idToken, email);
      if (res.success) {
        setPushFeedback({
          type: 'success',
          message: "Notification envoyée ! Mettez l'application en arrière-plan ou fermez-la pour vérifier la réception Android."
        });
      } else {
        setPushFeedback({
          type: 'error',
          message: res.error || "Erreur lors de l'envoi de la notification test."
        });
      }
    } catch (err: any) {
      setPushFeedback({
        type: 'error',
        message: err?.message || 'Erreur.'
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestSosAppearance = async () => {
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      setPushFeedback({ type: 'error', message: 'Notifications non supportées.' });
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification(`🚨 SOS - Test d'affichage`, {
      body: 'Ceci est un test local uniquement.',
      icon: '/icons/icon-sos-192.png',
      badge: '/icons/badge-sos-96.png',
      tag: 'afrisos_sos_test',
      requireInteraction: true,
      vibrate: [500, 200, 500, 200, 500]
    } as any);
    setPushFeedback({ type: 'success', message: 'Test SOS affiché localement.' });
  };

  // État GPS réel
  const [gpsStatus, setGpsStatus] = useState<GpsStatusType>('En attente');
  const [isCheckingGps, setIsCheckingGps] = useState(false);
  const [isFontPickerOpen, setIsFontPickerOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>(() => {
    return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  });

  useEffect(() => {
    if (typeof Notification !== 'undefined') {
      setNotifPerm(Notification.permission);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('Indisponible');
      return;
    }

    if ('permissions' in navigator && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((permissionStatus) => {
        if (!isMounted) return;
        if (permissionStatus.state === 'granted') {
          setGpsStatus('Disponible');
        } else if (permissionStatus.state === 'denied') {
          setGpsStatus('Refusée');
        } else {
          setGpsStatus('En attente');
        }

        permissionStatus.onchange = () => {
          if (!isMounted) return;
          if (permissionStatus.state === 'granted') {
            setGpsStatus('Disponible');
          } else if (permissionStatus.state === 'denied') {
            setGpsStatus('Refusée');
          } else {
            setGpsStatus('En attente');
          }
        };
      }).catch(() => {
        if (isMounted) setGpsStatus('geolocation' in navigator ? 'En attente' : 'Indisponible');
      });
    } else {
      setGpsStatus('En attente');
    }

    return () => {
      isMounted = false;
    };
  }, []);

  const [gpsMessage, setGpsMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Test réel du capteur : d'abord haute précision (laisse le temps au premier signal), puis précision normale.
  const handleCheckGps = async () => {
    if (isCheckingGps) return;
    setIsCheckingGps(true);
    setGpsMessage(null);
    try {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setGpsStatus('Indisponible');
        setGpsMessage({ ok: false, text: "Cet appareil ou ce navigateur ne propose pas la localisation." });
        return;
      }
      const readOnce = (high: boolean, timeout: number) =>
        new Promise<{ pos?: GeolocationPosition; err?: GeolocationPositionError }>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ pos }),
            (err) => resolve({ err }),
            { enableHighAccuracy: high, timeout, maximumAge: 0 }
          );
        });
      let r = await readOnce(true, 15000);
      if (!r.pos && r.err && r.err.code !== r.err.PERMISSION_DENIED) {
        r = await readOnce(false, 10000);
      }
      if (r.pos) {
        const acc = Math.round(r.pos.coords.accuracy || 0);
        setGpsStatus('Disponible');
        setGpsMessage({ ok: true, text: acc ? `Signal GPS reçu (précision ±${acc} m).` : 'Signal GPS reçu.' });
      } else if (r.err && r.err.code === r.err.PERMISSION_DENIED) {
        setGpsStatus('Refusée');
        setGpsMessage({ ok: false, text: "Localisation refusée. Autorise-la dans les réglages du navigateur ou du téléphone (Localisation → Autoriser), puis réessaie." });
      } else {
        setGpsStatus('Indisponible');
        setGpsMessage({ ok: false, text: "Aucun signal reçu. Active la localisation du téléphone, va près d'une fenêtre ou à l'air libre, puis réessaie." });
      }
    } catch {
      setGpsStatus('Indisponible');
      setGpsMessage({ ok: false, text: "Le test GPS a échoué. Réessaie dans un instant." });
    } finally {
      setIsCheckingGps(false);
    }
  };

  // Gestion du cache local
  const [cacheCleared, setCacheCleared] = useState(false);
  const [isConfirmingClearCache, setIsConfirmingClearCache] = useState(false);
  const [storageSize, setStorageSize] = useState<string>('0 KB');

  const handlePrepareClearCache = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        const usageBytes = estimate.usage || 0;
        if (usageBytes > 1024 * 1024) {
          setStorageSize(`${(usageBytes / (1024 * 1024)).toFixed(1)} MB`);
        } else {
          setStorageSize(`${(usageBytes / 1024).toFixed(1)} KB`);
        }
      } else {
        setStorageSize('Cache actif');
      }
    } catch {
      setStorageSize('Cache actif');
    }
    setIsConfirmingClearCache(true);
  };

  const handleConfirmClearCache = async () => {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
      // Retire l'ancien service worker : il sera réinstallé proprement au rechargement.
      // La session (connexion) et les préférences ne sont pas touchées.
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      /* on continue : le rechargement reste utile */
    }
    setIsConfirmingClearCache(false);
    setCacheCleared(true);
    setTimeout(() => {
      try { window.location.reload(); } catch { setCacheCleared(false); }
    }, 900);
  };

  // Gestion du profil citoyen
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [isSignOutConfirming, setIsSignOutConfirming] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.name || '');
      setEditBio(currentUser.bio || '');
    }
  }, [currentUser]);

  const handleSaveProfile = async () => {
    if (!editName.trim()) return;
    setProfileSaveError(null);
    try {
      await updateUserProfile({
        name: editName.trim(),
        bio: editBio.trim()
      });
      setIsEditingProfile(false);
    } catch (err: any) {
      const msg = typeof err?.message === 'string' && err.message.trim().length > 0
        ? err.message.trim()
        : "Erreur lors de l'enregistrement de la biographie.";
      setProfileSaveError(msg);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setIsSignOutConfirming(false);
    onBack();
  };

  // Outils Fondateur
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyDomain = (domain: string) => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(domain);
      setCopiedDomain(domain);
      setTimeout(() => setCopiedDomain(null), 2500);
    }
  };

  // État PWA
  const isStandalone = typeof window !== 'undefined' && (
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    (window.navigator as any).standalone === true
  );

  return (
    <div
      data-testid="settings-view-root"
      className={
        isModal
          ? 'w-full max-w-2xl mx-auto space-y-4 animate-in fade-in duration-200 p-3.5 sm:p-5'
          : 'h-full w-full flex flex-col bg-[#050505] text-[#F5F1E6] light:bg-[#FBF9F4] light:text-[#171513] overflow-hidden animate-in fade-in duration-200'
      }
    >
      {/* Entête Paramètres Partagé (pleine largeur bord à bord sur Android, modèle Services & Dépannage) */}
      <PageHeader
        title="Paramètres"
        subtitle="Configuration, sécurité et accessibilité"
        icon={Settings}
        onBack={onBack}
        className={isModal ? '' : 'mx-0 mt-0 rounded-none mb-0 shrink-0'}
        rightAction={
          <span className="text-[10px] leading-[14px] font-mono px-2 py-0.5 px-[8px] py-[2px] rounded-full bg-[var(--gold)]/15 text-[var(--gold)] border border-[var(--gold)]/30 font-bold whitespace-nowrap">
            {appVersionState.displayVersion} PROD
          </span>
        }
      />

      <div
        data-testid="settings-scroll-body"
        className={
          isModal
            ? 'w-full space-y-4'
            : 'flex-1 overflow-y-auto p-3.5 sm:p-4 pb-36 space-y-4 w-full desktop:max-w-2xl desktop:mx-auto desktop:px-6'
        }
      >

      {/* ==========================================
          ① COMPTE ET IDENTITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <User className="w-4 h-4" />
            <span>Compte & Identité</span>
          </span>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
            isGuest 
              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' 
              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
          }`}>
            {isGuest ? 'Mode Invité' : 'Citoyen Connecté'}
          </span>
        </div>

        {isGuest ? (
          /* MODE INVITÉ : Une seule invitation claire à la connexion */
          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl bg-gray-900/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs space-y-1">
              <p className="font-bold text-gray-200 light:text-[#171513]">Session locale sans compte</p>
              <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
                Vos préférences d'urgence et alertes sont conservées localement sur cet appareil. Pour certifier vos signalements et synchroniser votre réputation sentinelle, associez votre compte.
              </p>
            </div>

            <button
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-black text-sm flex items-center justify-center gap-2.5 shadow-md active:scale-[0.99] transition-all min-h-[48px]"
            >
              <LogIn className="w-4 h-4" />
              <span>Se connecter avec Google</span>
            </button>
          </div>
        ) : (
          /* MODE CONNECTÉ : Profil citoyen officiel et déconnexion sécurisée */
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37]/30 to-amber-900/30 border border-[#D4AF37]/40 flex items-center justify-center text-lg font-black text-[#D4AF37] overflow-hidden shrink-0">
                {/* Même photo que dans l'en-tête de l'application : même source (compte connecté) et même composant */}
                <UserAvatar
                  user={authUser || currentUser}
                  src={(authUser || currentUser)?.avatar}
                  name={(authUser || currentUser)?.name}
                  frameId={(authUser || currentUser)?.avatarFrameId}
                  auraId={(authUser || currentUser)?.avatarAuraId}
                  accessoryId={(authUser || currentUser)?.avatarAccessoryId}
                  size={48}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-[#171513] dark:text-white truncate">
                    {currentUser?.name || 'Citoyen AfriSOS'}
                  </h3>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                    {statusLabel}
                  </span>
                </div>
                <p className="text-xs text-gray-400 light:text-[#57524D] truncate">
                  {currentUser?.email}
                </p>
              </div>

              {!isEditingProfile && (
                <button
                  onClick={() => {
                    if (onOpenProfileEdit) {
                      onOpenProfileEdit();
                    } else {
                      setIsEditingProfile(true);
                    }
                  }}
                  className="py-2 px-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-bold text-gray-900 dark:text-gray-100 hover:text-[#D4AF37] dark:hover:text-[#D4AF37] transition-all min-h-[44px] cursor-pointer shadow-2xs"
                >
                  Éditer profil
                </button>
              )}
            </div>

            {/* Formulaire d'édition du profil */}
            {isEditingProfile && (
              <div className="p-3.5 rounded-xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider mb-1">
                    Nom public
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-black light:bg-white border border-gray-700 light:border-[#E5E0D5] text-[#171513] dark:text-white text-xs font-medium focus:border-[#D4AF37] outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider mb-1">
                    Biographie citoyenne
                  </label>
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    rows={2}
                    placeholder="Présentation ou rôle territorial..."
                    className="w-full p-2.5 rounded-lg bg-black light:bg-white border border-gray-700 light:border-[#E5E0D5] text-[#171513] dark:text-white text-xs font-medium focus:border-[#D4AF37] outline-none resize-none"
                  />
                </div>
                {profileSaveError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold">
                    {profileSaveError}
                  </div>
                )}
                <div className="flex gap-2 justify-end pt-1">
                  <button
                    onClick={() => {
                      setProfileSaveError(null);
                      setIsEditingProfile(false);
                    }}
                    className="py-2 px-3 rounded-lg bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs min-h-[44px] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    className="py-2 px-4 rounded-lg bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] min-h-[44px]"
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            )}

            {/* Bouton Déconnexion (Uniquement si connecté) */}
            <div className="pt-2 border-t border-gray-200 dark:border-gray-800/60">
              <button
                type="button"
                onClick={() => signOutUser(() => onBack())}
                className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px] cursor-pointer shadow-md"
              >
                <LogOut className="w-4 h-4 text-white" />
                <span>Se déconnecter de la session</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ==========================================
          ② URGENCE, SOS ET LOCALISATION
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Radio className="w-4 h-4" />
            <span>Urgence, SOS & Localisation</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono font-bold">
            Cœur de mission
          </span>
        </div>

        {/* État réel du GPS */}
        <div className="p-3.5 rounded-xl bg-gray-900/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-bold text-gray-200 light:text-[#171513]">État de la localisation</span>
            </div>

            <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              gpsStatus === 'Disponible'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : gpsStatus === 'Refusée'
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
            }`}>
              {gpsStatus === 'Disponible' && <CheckCircle2 className="w-3 h-3" />}
              {gpsStatus === 'Refusée' && <AlertTriangle className="w-3 h-3" />}
              <span>{gpsStatus}</span>
            </span>
          </div>

          <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
            {gpsStatus === 'Disponible' && (
              "Capteur GPS opérationnel. Vos coordonnées précises seront transmises aux secours lors d'un déclenchement d'alerte."
            )}
            {gpsStatus === 'Refusée' && (
              "L'autorisation de géolocalisation est requise pour transmettre vos coordonnées exactes aux services de secours lors d'un SOS citoyen. Vous pouvez l'activer dans les autorisations de votre navigateur ou appareil Android."
            )}
            {gpsStatus === 'Indisponible' && (
              "Le service de localisation est momentanément inaccessible sur cet appareil ou désactivé au niveau système."
            )}
            {gpsStatus === 'En attente' && (
              "Autorisation de géolocalisation en attente. Appuyez sur Vérifier pour tester le capteur GPS de l'appareil."
            )}
          </p>

          {gpsMessage && (
            <p data-testid="gps-check-message" role="status" className={`text-xs font-semibold ${gpsMessage.ok ? 'text-emerald-500' : 'text-amber-500'}`}>
              {gpsMessage.text}
            </p>
          )}

          <div className="pt-1 flex justify-end">
            <button
              onClick={handleCheckGps}
              disabled={isCheckingGps}
              className="py-2 px-3 rounded-lg bg-gray-800 light:bg-[#EFECE3] hover:bg-gray-700 text-gray-200 light:text-[#171513] text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${isCheckingGps ? 'animate-spin' : ''}`} />
              <span>{isCheckingGps ? 'Test en cours...' : 'Vérifier le signal GPS'}</span>
            </button>
          </div>
        </div>

        {/* Alertes sonores SOS */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Alertes sonores d'urgence SOS</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Sirène et signaux audio d'avertissement à haut volume lors d'une alerte.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('soundAlerts')}
            aria-label="Activer les alertes sonores d'urgence"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.soundAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.soundAlerts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Vibrations haptiques SOS */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Vibrations haptiques d'urgence</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Rétroaction tactile physique immédiate lors de l'envoi d'un SOS citoyen.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('hapticFeedback')}
            aria-label="Activer les vibrations d'urgence"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.hapticFeedback ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.hapticFeedback ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Pourquoi AfriSOS utilise votre position (bulle) */}
        <div className="flex">
          <InfoBubble label="Pourquoi AfriSOS utilise votre position" title="Votre position" long testId="position-help">
            <p>
            Votre position géographique est sollicitée pour les fonctionnalités qui dépendent d'un repère territorial précis : transmission immédiate des coordonnées d'urgence lors d'un déclenchement SOS, alerte des sentinelles à proximité et réception des bulletins officiels de vigilance propres à votre secteur. AfriSOS n'enregistre aucune position permanente à des fins commerciales.
          </p>
          </InfoBubble>
        </div>
      </div>

      {/* ==========================================
          ③ APPARENCE ET ACCESSIBILITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Sliders className="w-4 h-4" />
            <span>Apparence & Accessibilité</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            {theme === 'system' ? 'Mode Système' : theme === 'dark' ? 'Noir Premium' : 'Ivoire Premium'}
          </span>
        </div>

        {/* Réduire les animations (téléphones lents) */}
        <button
          type="button"
          role="switch"
          aria-checked={reduceMotionOn}
          data-testid="reduce-motion-toggle"
          onClick={() => { const next = !reduceMotionOn; setReduceMotionOn(next); setReduceMotion(next); }}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-800 light:border-[#E6E1D8] bg-white/5 light:bg-white text-left cursor-pointer"
        >
          <span className="min-w-0">
            <span className="block text-xs font-bold text-white light:text-[#171513]">Réduire les animations</span>
            <span className="block text-[11px] text-gray-400 light:text-[#57524D]">Coupe les mouvements des bandeaux, décors et fonds d'écran. Utile si ton téléphone ralentit.</span>
          </span>
          <span className={`shrink-0 w-10 h-6 rounded-full p-0.5 transition-colors ${reduceMotionOn ? 'bg-emerald-500' : 'bg-gray-600'}`}>
            <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${reduceMotionOn ? 'translate-x-4' : ''}`} />
          </span>
        </button>

        {!themeOff && (<>
        {/* Thèmes officiel */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
            Thème Visuel Officiel
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              onClick={() => onSelectTheme('dark')}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[96px] cursor-pointer ${
                theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-[#151515] border-[#D4AF37] text-white shadow-md'
                  : 'bg-[#0F0F0F] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black">Noir Premium</span>
                <Moon className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-snug">
                Noir profond OLED, contrastes dorés de haute visibilité nocturne.
              </p>
            </button>

            <button
              onClick={() => onSelectTheme('light')}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[96px] cursor-pointer ${
                theme === 'light' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-white border-[#D4AF37] text-[#171513] shadow-md'
                  : 'bg-[#1A1A1A] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black text-[#171513] dark:text-white">Ivoire Premium</span>
                <Sun className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-snug">
                Ivoire chaleureux et accents dorés, lisibilité optimale en plein soleil.
              </p>
            </button>
          </div>

          {/* Toggle Suivre le système */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40 mt-2">
            <span className="text-xs text-gray-300 light:text-[#171513]">Suivre les préférences du système</span>
            <button
              onClick={() => onSelectTheme(theme === 'system' ? 'dark' : 'system')}
              aria-label="Suivre le thème du système"
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
                theme === 'system' ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  theme === 'system' ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        </>)}

        {/* Taille du texte */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
            Taille des Caractères
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['compact', 'standard', 'grand'] as const).map((size) => (
              <button
                key={size}
                onClick={() => onSelectTextSize(size)}
                className={`py-2.5 px-2 rounded-xl border text-center transition-all text-xs font-bold capitalize min-h-[44px] flex items-center justify-center cursor-pointer ${
                  textSize === size
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37] light:text-[#A98720] shadow-sm'
                    : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                {size === 'compact' ? 'Compact 85%' : size === 'standard' ? 'Standard 100%' : 'Grand 115%'}
              </button>
            ))}
          </div>
        </div>

        {/* Typographie d'Interface - Contrôle compact horizontal */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider block">
            Typographie d'Interface
          </label>
          <button
            type="button"
            onClick={() => setIsFontPickerOpen(true)}
            className="w-full flex items-center justify-between p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 active:scale-[0.99] transition-all min-h-[48px] text-left cursor-pointer"
            aria-label="Changer la police d'écriture"
          >
            <div className="flex flex-col">
              <span className="text-xs font-bold text-gray-200 light:text-[#171513]">
                Police d’écriture
              </span>
              <span className="text-[11px] text-gray-400 light:text-[#57524D]">
                Appliquée à l'ensemble d'AfriSOS
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-extrabold text-[#D4AF37] light:text-[#A98720] ${getFontPreviewClass(fontFamily)}`}>
                {getFontLabel(fontFamily)}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400 light:text-[#57524D]" />
            </div>
          </button>
        </div>

        {/* Aperçu textuel réel (AUCUN BOUTON DÉCORATIF) */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#57524D]">
            Aperçu textuel réel
          </span>
          <p className={`text-xs text-gray-200 light:text-[#171513] leading-relaxed font-semibold ${getFontPreviewClass(fontFamily)}`}>
            « Le SOS à portée de main. »
          </p>
        </div>
      </div>

      {/* ==========================================
          ④ ALERTES ET NOTIFICATIONS
          ========================================== */}
      {!notifOff && (
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Bell className="w-4 h-4" />
            <span>Alertes & Notifications</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Canaux actifs
          </span>
        </div>

        {/* Son des notifications : verrouillé et masqué pour les citoyens tant que le Fondateur ne l'ouvre pas */}
        {isModuleOperationalForCitizen('settings_notification_sounds') && <NotificationSoundPicker />}
        <DataSaverToggle />

        {/* Réponses de l'assistance */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Réponses de l'assistance citoyenne</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Recevoir une notification prioritaire lors d'une réponse de l'équipe AfriSOS.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('assistanceNotifs')}
            aria-label="Activer les notifications d'assistance"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.assistanceNotifs ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.assistanceNotifs ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Alertes de crise territoriales */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Alertes territoriales de crise</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Diffusions géolocalisées et bulletins officiels de vigilance pour {selectedCity?.name || 'votre secteur'}.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('emergencyAlerts')}
            aria-label="Activer les alertes de crise territoriales"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.emergencyAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.emergencyAlerts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Sommaire du jour Raphaël */}
        {showCopilot && (
          <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
            <div className="space-y-0.5 pr-3">
              <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Raphaël — Sommaire du jour</p>
              <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
                Affiche un résumé quotidien de la situation sur votre zone à l'ouverture de l'application.
              </p>
            </div>
            <button
              onClick={() => handleTogglePref('raphaelSummary')}
              aria-label="Activer le sommaire du jour de Raphaël"
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
                prefs.raphaelSummary ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  prefs.raphaelSummary ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        )}
      </div>
      )}

      {/* ==========================================
          ⑤ CONFIDENTIALITÉ ET SÉCURITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            <span>Confidentialité & Sécurité</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Vérifiable
          </span>
        </div>

        <div className="space-y-2.5">
          <AccountPasswordSection />

          <div className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-1">
            <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Transmission de position ciblée</span>
            </p>
            <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
              Vos coordonnées géographiques ne sont transmises aux secours que lors d'un déclenchement actif d'un signal SOS ou de la protection de trajet. Aucune géolocalisation permanente en arrière-plan n'est effectuée à des fins commerciales.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-1">
            <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-[#D4AF37]" />
              <span>Chiffrement en transit HTTPS (TLS)</span>
            </p>
            <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
              Toutes les données échangées entre votre terminal et l'infrastructure AfriSOS sont chiffrées selon les standards de sécurité web actuels.
            </p>
          </div>

          {/* Permissions de l'appareil (Audit temps réel) */}
          <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#D4AF37]" />
                <span>Permissions de l'appareil</span>
              </p>
              <span className="text-[10px] text-gray-400 light:text-[#57524D] font-mono">
                Audit système
              </span>
            </div>

            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between py-1 border-b border-gray-800/40 light:border-[#E5E0D5]/40">
                <div>
                  <p className="font-semibold text-gray-300 light:text-[#171513]">Localisation / GPS</p>
                  <p className="text-[10px] text-gray-400 light:text-[#57524D]">SOS citoyen et alertes territoriales</p>
                </div>
                <span className={`font-bold px-2 py-0.5 rounded text-[10px] shrink-0 ${
                  gpsStatus === 'Disponible'
                    ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'
                    : gpsStatus === 'Refusée'
                    ? 'text-red-400 bg-red-500/10 border border-red-500/20'
                    : 'text-amber-400 bg-amber-500/10 border border-amber-500/20'
                }`}>
                  {gpsStatus === 'Disponible' ? 'Autorisé' : gpsStatus === 'Refusée' ? 'Refusé' : 'En attente'}
                </span>
              </div>

              <div className="py-2.5 border-b border-gray-800/40 light:border-[#E5E0D5]/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Notifications système Android</span>
                    </p>
                    <p className="text-[10px] text-gray-400 light:text-[#57524D]">
                      Alertes reçues en arrière-plan ou application fermée
                    </p>
                  </div>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] shrink-0 ${
                    pushStatus?.subscribed
                      ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'
                      : pushStatus?.permission === 'denied'
                      ? 'text-red-400 bg-red-500/10 border border-red-500/20'
                      : pushStatus?.isIframe
                      ? 'text-amber-400 bg-amber-500/10 border border-amber-500/20'
                      : !pushStatus?.supported
                      ? 'text-gray-400 bg-gray-500/10 border border-gray-500/20'
                      : 'text-gray-400 bg-gray-500/10 border border-gray-500/20'
                  }`}>
                    {pushStatus?.subscribed
                      ? 'Activées'
                      : pushStatus?.permission === 'denied'
                      ? 'Permission refusée'
                      : pushStatus?.isIframe
                      ? 'Aperçu Iframe'
                      : !pushStatus?.supported
                      ? 'Non disponibles'
                      : 'Désactivées'}
                  </span>
                </div>

                {/* Feedback message */}
                {pushFeedback && (
                  <div className={`p-2 rounded-lg text-[11px] leading-snug ${
                    pushFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                      : pushFeedback.type === 'error'
                      ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                      : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
                  }`}>
                    {pushFeedback.message}
                  </div>
                )}

                {/* Status Notice if Iframe or Denied */}
                {pushStatus?.isIframe && (
                  <p className="text-[10px] text-amber-400/90 leading-tight bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                    ℹ️ L'aperçu en conteneur sécurisé restreint les notifications système. Pour activer et recevoir les notifications réelles sur votre téléphone Android, ouvrez l'application directement dans son URL ou son icône PWA installée.
                  </p>
                )}
                {pushStatus?.permission === 'denied' && (
                  <p className="text-[10px] text-red-400/90 leading-tight bg-red-500/10 p-2 rounded-lg border border-red-500/20">
                    ⚠️ Les notifications sont bloquées par votre navigateur. Cliquez sur l'icône de cadenas ou de paramètres du site dans la barre d'adresse pour autoriser les notifications pour AfriSOS.
                  </p>
                )}

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!pushStatus?.subscribed ? (
                    <button
                      onClick={handleSubscribePush}
                      disabled={pushLoading || pushStatus?.permission === 'denied' || !pushStatus?.supported}
                      className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#C29E30] text-black text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-sm"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{pushLoading ? 'Activation en cours...' : 'Activer les notifications'}</span>
                    </button>
                  ) : (
                    <>
                      {canTestPush && (
                        <>
                          <button
                            onClick={handleSendTestPush}
                            disabled={pushLoading}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{pushLoading ? 'Envoi...' : 'Tester la notification'}</span>
                          </button>
                          <button
                            onClick={handleTestSosAppearance}
                            disabled={pushLoading}
                            className="px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Tester l'apparence SOS</span>
                          </button>
                        </>
                      )}
                      <button
                        onClick={handleUnsubscribePush}
                        disabled={pushLoading}
                        className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 light:bg-gray-200 light:hover:bg-gray-300 text-gray-300 light:text-gray-700 text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        Désactiver
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!offlineOff && (
              <div className="flex items-center justify-between py-1">
                <div>
                  <p className="font-semibold text-gray-300 light:text-[#171513]">Stockage local & Cache PWA</p>
                  <p className="text-[10px] text-gray-400 light:text-[#57524D]">Données hors-ligne et préférences</p>
                </div>
                <span className="font-bold px-2 py-0.5 rounded text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                  Actif
                </span>
              </div>
              )}
            </div>

            <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-relaxed pt-1 border-t border-gray-800/30 light:border-[#E5E0D5]/30">
              Pour ajuster ou révoquer les autorisations système, consultez les paramètres d'application de votre navigateur ou de votre appareil Android.
            </p>
          </div>
        </div>
      </div>

      {/* ==========================================
          ACTIONS RAPIDES (ACCUEIL)
          (Placé juste avant la barre de navigation)
          ========================================== */}
      <div
        data-testid="settings-quick-actions-section"
        className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2 gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Zap className="w-4 h-4" />
            <span>Actions rapides (Accueil)</span>
          </span>
          <span className="text-[11px] font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
            {prefs.quickActionsEnabled ? 'Activées' : 'Désactivées par défaut'}
          </span>
        </div>

        {/* Toggle d'activation / désactivation */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-900/50 light:bg-[#F5F2EB] border border-gray-800/70 light:border-[#E5E0D5]">
          <div className="min-w-0">
            <p className="text-xs font-bold text-white light:text-[#171513]">
              Afficher les actions rapides à l'accueil
            </p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] mt-0.5 leading-snug">
              Désactivé par défaut. Activez ce bloc pour accéder rapidement à vos raccourcis favoris sur l'écran d'accueil.
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-quick-actions-toggle"
            role="switch"
            aria-checked={Boolean(prefs.quickActionsEnabled)}
            onClick={() => handleTogglePref('quickActionsEnabled')}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              prefs.quickActionsEnabled ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-gray-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.quickActionsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Organisation de l'ordre des éléments disponibles */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-gray-200 light:text-[#171513]">
                Ordre d'affichage ({visibleQuickActions.length} {visibleQuickActions.length > 1 ? 'éléments disponibles' : 'élément disponible'})
              </p>
              <p className="text-[10px] text-gray-400 light:text-[#57524D]">
                Choisissez quel élément apparaît en premier dans les actions rapides. Seuls les modules actifs ou bientôt disponibles sont affichés.
              </p>
            </div>
          </div>

          <div
            data-testid="settings-quick-actions-order-list"
            className={`space-y-2 transition-opacity ${
              !prefs.quickActionsEnabled ? 'opacity-75' : ''
            }`}
          >
            {visibleQuickActions.map((item, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === visibleQuickActions.length - 1;
              return (
                <div
                  key={item.id}
                  data-testid={`settings-quick-action-item-${item.id}`}
                  data-order-index={idx}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-gray-900/40 light:bg-[#FAF8F5] border border-gray-800/80 light:border-[#E5E0D5]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] text-[10px] font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${item.iconColorClass}`}>
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-white light:text-[#171513] truncate">
                          {item.label}
                        </span>
                        {item.isComingSoon && (
                          <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 light:text-amber-700 border border-amber-500/30">
                            Bientôt
                          </span>
                        )}
                        {isFirst && (
                          <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
                            En 1er
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400 light:text-[#57524D] truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isFirst && (
                      <button
                        type="button"
                        data-testid={`quick-action-move-first-${item.id}`}
                        onClick={() => handleMoveQuickAction(item.id, 'first')}
                        title="Mettre en première position"
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 transition-colors"
                      >
                        En 1er
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`quick-action-move-up-${item.id}`}
                      disabled={isFirst}
                      onClick={() => handleMoveQuickAction(item.id, 'up')}
                      title="Monter"
                      aria-label={`Monter ${item.label}`}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        isFirst
                          ? 'opacity-30 cursor-not-allowed border-gray-800 text-gray-600'
                          : 'border-gray-700 light:border-[#D5CFC2] bg-gray-800/60 light:bg-white text-gray-200 light:text-[#171513] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`quick-action-move-down-${item.id}`}
                      disabled={isLast}
                      onClick={() => handleMoveQuickAction(item.id, 'down')}
                      title="Descendre"
                      aria-label={`Descendre ${item.label}`}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        isLast
                          ? 'opacity-30 cursor-not-allowed border-gray-800 text-gray-600'
                          : 'border-gray-700 light:border-[#D5CFC2] bg-gray-800/60 light:bg-white text-gray-200 light:text-[#171513] hover:border-[#D4AF37]/50'
                      }`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ajouter une page : elle remplace l'un des 4 raccourcis */}
          <div className="pt-1 space-y-2">
            <button
              type="button"
              data-testid="quick-action-add-page"
              onClick={() => { setAddPagePicked(null); setAddPageOpen(true); }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D4AF37]/50 text-[#8a6d12] dark:text-[#D4AF37] text-xs font-bold cursor-pointer"
            >
              + Ajouter une page
            </button>
            {Object.keys(prefs.quickActionsReplace || {}).length > 0 && (
              <button
                type="button"
                data-testid="quick-action-reset-pages"
                onClick={() => { setPrefs(savePreferences({ quickActionsReplace: {} })); flushCloudSettingsSync().catch(() => {}); }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-gray-700 light:border-[#D5CFC2] text-xs font-bold text-gray-300 light:text-[#57524D] cursor-pointer"
              >
                Rétablir les 4 raccourcis de départ
              </button>
            )}
          </div>
        </div>
      </div>

      {addPageOpen && createPortal(
        <div
          data-testid="quick-action-add-overlay"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setAddPageOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D0D0D] border-2 border-[#D4AF37] p-4 space-y-3 shadow-2xl"
          >
            {addPagePicked === null ? (
              <>
                <p className="text-sm font-black text-[#171513] dark:text-white">Quelle page ajouter ?</p>
                <div className="space-y-2">
                  {QUICK_PAGE_OPTIONS
                    .filter((o) => isModuleVisible(o.moduleId) && (o.id !== 'sentinel' || sentinelAccess) && !Object.values(prefs.quickActionsReplace || {}).includes(o.id))
                    .map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        data-testid={`quick-action-page-${o.id}`}
                        onClick={() => setAddPagePicked(o.id)}
                        className="w-full min-h-[48px] px-3 py-2 rounded-xl border border-[#D4AF37]/40 text-left cursor-pointer"
                      >
                        <span className="block text-sm font-bold text-[#171513] dark:text-white">{o.label}</span>
                        <span className="block text-xs text-[#57524D] dark:text-gray-400">{o.subtitle}</span>
                      </button>
                    ))}
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-black text-[#171513] dark:text-white">
                  Remplacer quel raccourci par « {QUICK_PAGE_OPTIONS.find((o) => o.id === addPagePicked)?.label} » ?
                </p>
                <p className="text-xs text-[#57524D] dark:text-gray-400">Il y a 4 raccourcis au maximum : choisis celui à remplacer.</p>
                <div className="space-y-2">
                  {QUICK_ORIGINAL_IDS.map((origId) => {
                    const currentPageId = (prefs.quickActionsReplace || {})[origId];
                    const label = currentPageId
                      ? (QUICK_PAGE_OPTIONS.find((o) => o.id === currentPageId)?.label || origId)
                      : (quickActionCatalog.find((c) => c.id === origId)?.label || origId);
                    return (
                      <button
                        key={origId}
                        type="button"
                        data-testid={`quick-action-replace-${origId}`}
                        onClick={() => {
                          setPrefs(savePreferences({ quickActionsReplace: { ...(prefs.quickActionsReplace || {}), [origId]: addPagePicked } }));
                          flushCloudSettingsSync().catch(() => {});
                          setAddPageOpen(false);
                          setAddPagePicked(null);
                        }}
                        className="w-full min-h-[48px] px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-left text-sm font-bold text-[#171513] dark:text-white cursor-pointer"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <button
              type="button"
              onClick={() => setAddPageOpen(false)}
              className="w-full min-h-[44px] rounded-xl text-xs font-bold text-[#57524D] dark:text-gray-400 cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ==========================================
          POSITION ET STYLE DE LA BARRE DE NAVIGATION
          (Juste après le module Actions rapides)
          ========================================== */}
      <div
        data-testid="settings-nav-position-section"
        data-pc-disabled={isPcMode ? 'true' : 'false'}
        aria-disabled={isPcMode}
        className={`p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4 transition-opacity ${
          isPcMode ? 'opacity-50 grayscale select-none' : ''
        }`}
      >
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2 gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Sliders className="w-4 h-4" />
            <span>Position de la barre de navigation</span>
          </span>
          <span className="text-[11px] font-mono font-bold text-[#D4AF37] light:text-[#A98720]">
            {isPcMode
              ? 'Indisponible sur PC'
              : navBarPosition === 'bottom'
              ? `En bas • ${navBarStyle === 'floating' ? 'Flottante' : 'Collée au bas'}`
              : 'En haut'}
          </span>
        </div>

        {isPcMode && (
          <p
            data-testid="settings-nav-pc-disabled-notice"
            className="text-[11px] text-gray-400 light:text-[#57524D] bg-gray-900/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] rounded-xl px-3 py-2"
          >
            Ces paramètres sont grisés en mode PC (la navigation latérale est utilisée sur ordinateur). Ils sont actifs sur téléphone (Android, iPhone) et tablette.
          </p>
        )}

        {/* Choix 1 : Position En bas / En haut */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider block">
            Emplacement de la barre
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="settings-nav-pos-bottom"
              disabled={isPcMode}
              aria-disabled={isPcMode}
              onClick={() => handleSelectNavBarPosition('bottom')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[68px] ${
                isPcMode ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${
                navBarPosition === 'bottom'
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white light:text-[#171513] shadow-sm'
                  : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black text-[#171513] dark:text-white">En bas</span>
                {navBarPosition === 'bottom' && (
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                {sentinelAccess ? 'Accueil, Carte, Signaler au centre, Sentinelle, Notifications' : 'Accueil, Carte, Signaler au centre, Notifications'}
              </p>
            </button>

            <button
              type="button"
              data-testid="settings-nav-pos-top"
              disabled={isPcMode}
              aria-disabled={isPcMode}
              onClick={() => handleSelectNavBarPosition('top')}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[68px] ${
                isPcMode ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${
                navBarPosition === 'top'
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white light:text-[#171513] shadow-sm'
                  : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black text-[#171513] dark:text-white">En haut</span>
                {navBarPosition === 'top' && (
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                Barre d&apos;onglets en haut + bouton Signaler dans l&apos;en-tête
              </p>
            </button>
          </div>
        </div>

        {/* Page favorite : le seul emplacement libre de la barre du bas (celui de Sentinelles) */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60" data-testid="settings-nav-slot-section">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider block">
            Ma page favorite dans la barre du bas
          </label>
          <p className="text-xs text-gray-300 light:text-[#57524D] leading-snug">
            Accueil, Carte, Signaler et Notifications ne changent jamais. Un seul emplacement est à toi : la page choisie quitte alors le menu latéral.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {NAV_SLOT_OPTIONS.filter(o => (o.id === 'sentinel' ? sentinelAccess : o.id === 'profile') || isModuleVisible(o.moduleId)).map(o => (
              <button
                key={o.id}
                type="button"
                data-testid={`settings-nav-slot-${o.id}`}
                onClick={() => { setPrefs(savePreferences({ navSlotV2: o.id })); flushCloudSettingsSync().catch(() => {}); }}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                  normalizeNavSlot(prefs.navSlotV2) === o.id
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#171513] dark:text-white'
                    : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#57524D]'
                }`}
              >
                {o.label}{o.id === DEFAULT_NAV_SLOT ? ' (par défaut)' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Choix 2 : Style de la barre du bas (Collée au bas vs Flottante) */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
              Style de la barre du bas
            </label>
            <span className="text-[10px] font-mono text-gray-400 light:text-[#57524D]">
              {navBarStyle === 'floating' ? 'Mode flottant (pliable)' : 'Collée au bas (fixe)'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="settings-nav-style-fixed"
              disabled={isPcMode}
              aria-disabled={isPcMode}
              onClick={() => {
                if (isPcMode) return;
                if (navBarPosition !== 'bottom') {
                  handleSelectNavBarPosition('bottom');
                }
                handleSelectNavBarStyle('fixed');
              }}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[64px] ${
                isPcMode ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${
                navBarStyle === 'fixed'
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white light:text-[#171513] shadow-sm'
                  : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black text-[#171513] dark:text-white">Collée au bas</span>
                {navBarStyle === 'fixed' && (
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                Fixée bord à bord au bas de l&apos;application (sans bouton plier)
              </p>
            </button>

            <button
              type="button"
              data-testid="settings-nav-style-floating"
              disabled={isPcMode}
              aria-disabled={isPcMode}
              onClick={() => {
                if (isPcMode) return;
                if (navBarPosition !== 'bottom') {
                  handleSelectNavBarPosition('bottom');
                }
                handleSelectNavBarStyle('floating');
              }}
              className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[64px] ${
                isPcMode ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${
                navBarStyle === 'floating'
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white light:text-[#171513] shadow-sm'
                  : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black text-[#171513] dark:text-white">Flottante</span>
                {navBarStyle === 'floating' && (
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                Capsule flottante au-dessus du bas (pliable et dépliable)
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* ==========================================
          ⑥ APPLICATION ET DONNÉES
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Smartphone className="w-4 h-4" />
            <span>Application & Données</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Stockage local
          </span>
        </div>

        {/* Installation PWA */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Installation sur l'appareil</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              {isStandalone
                ? "L'application est installée en mode autonome PWA sur cet appareil."
                : deferredPrompt
                ? "Installez AfriSOS sur votre écran d'accueil Android pour un accès immédiat hors-ligne."
                : "Accessible sur Android via le menu ⋮ de votre navigateur « Ajouter à l'écran d'accueil »."}
            </p>
          </div>

          {!isStandalone && deferredPrompt && onInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="py-2 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-black text-xs shrink-0 transition-transform active:scale-95 shadow min-h-[44px]"
            >
              Installer
            </button>
          )}

          {isStandalone && (
            <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap self-start sm:self-center">
              Installée
            </span>
          )}
        </div>

        {/* Vider le cache local */}
        <div className="space-y-2">
          <button
            onClick={handlePrepareClearCache}
            className="w-full py-2.5 px-4 rounded-xl bg-gray-800/80 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px]"
          >
            <RefreshCw className="w-4 h-4 text-[#D4AF37]" />
            <span>{cacheCleared ? 'Cache local vidé avec succès !' : 'Vider le cache hors-ligne'}</span>
          </button>

          {isConfirmingClearCache && (
            <div className="p-3.5 rounded-xl bg-[#121212] light:bg-[#FAF7F0] border border-[#D4AF37]/50 space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#D4AF37] uppercase tracking-wider">Nettoyage du Cache</span>
                <span className="font-mono text-gray-400 light:text-[#57524D]">{storageSize}</span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#57524D] leading-snug">
                Supprimer les ressources statiques et caches réseau hors-ligne du Service Worker ? Vos préférences et votre session seront conservées.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setIsConfirmingClearCache(false)}
                  className="flex-1 py-2 rounded-lg bg-gray-800 light:bg-[#F3EFE6] text-gray-300 light:text-[#171513] hover:bg-gray-700 light:hover:bg-[#EAE5D9] border border-transparent light:border-[#E5DFD5] font-bold text-xs cursor-pointer min-h-[44px]"
                >
                  Annuler
                </button>
                <button
                  onClick={handleConfirmClearCache}
                  className="flex-1 py-2 rounded-lg bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] min-h-[44px]"
                >
                  Confirmer le nettoyage
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Version de l'application */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Version de l'application</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">Version de production active</p>
          </div>
          <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720] px-2.5 py-1 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/30">
            {appVersionState.displayVersion}
          </span>
        </div>

        {/* À propos d'AfriSOS */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-1.5">
          <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#D4AF37]" />
            <span>À propos d'AfriSOS</span>
          </p>
          <p className="text-gray-400 light:text-[#57524D] leading-relaxed text-[11px]">
            AfriSOS est une plateforme communautaire panafricaine d'alerte citoyenne, de localisation d'urgence et d'entraide sécurisée. Conçue avec une approche Android-first, elle fonctionne de manière résiliente même en conditions de réseau dégradé.
          </p>
        </div>
      </div>

      {/* ==========================================
          RÉSEAUX OFFICIELS & COMMUNAUTÉ AFRI SOS
          ========================================== */}
      {contactSettings && (contactSettings.facebookUrl || contactSettings.tiktokUrl || contactSettings.whatsappGroupUrl || contactSettings.instagramUrl || contactSettings.whatsappChannelUrl) && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <Globe className="w-4 h-4" />
              <span>Réseaux Officiels & Communauté AfriSOS</span>
            </span>
            <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
              Promotion & Liens
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {contactSettings.facebookUrl && (
              <a
                href={contactSettings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <NetworkBadge kind="facebook" size={32} iconUrl={contactSettings.networkIcons?.['facebook']} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-200 light:text-[#171513] truncate">Facebook</p>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-2" />
              </a>
            )}

            {contactSettings.tiktokUrl && (
              <a
                href={contactSettings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <NetworkBadge kind="tiktok" size={32} iconUrl={contactSettings.networkIcons?.['tiktok']} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-200 light:text-[#171513] truncate">TikTok</p>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-2" />
              </a>
            )}

            {contactSettings.instagramUrl && (
              <a
                href={contactSettings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer min-h-[44px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <NetworkBadge kind="instagram" size={32} iconUrl={contactSettings.networkIcons?.['instagram']} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-200 light:text-[#171513] truncate">Instagram</p>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-[#D4AF37] shrink-0 ml-2" />
              </a>
            )}

            {contactSettings.whatsappGroupUrl && (
              <a
                href={contactSettings.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer min-h-[44px] sm:col-span-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <NetworkBadge kind="wa-group" size={32} iconUrl={contactSettings.networkIcons?.['wa-group']} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-200 light:text-[#171513] truncate">Groupe WhatsApp</p>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400 group-hover:text-[#D4AF37] shrink-0 ml-2" />
              </a>
            )}

            {contactSettings.whatsappChannelUrl && (
              <a
                href={contactSettings.whatsappChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 transition-all flex items-center justify-between group cursor-pointer min-h-[44px] sm:col-span-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <NetworkBadge kind="wa-channel" size={32} iconUrl={contactSettings.networkIcons?.['wa-channel']} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-200 light:text-[#171513] truncate">Chaîne WhatsApp</p>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400 group-hover:text-[#D4AF37] shrink-0 ml-2" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* ==========================================
          ⑦ ASSISTANCE ET SUPPORT CITOYEN
          ========================================== */}
      
            {onOpenLegalTexts && (
              <button
                type="button"
                onClick={onOpenLegalTexts}
                className="w-full p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 active:scale-[0.99] transition-all flex items-center justify-between text-left min-h-[48px] cursor-pointer"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Politique de Confidentialité & Conditions</p>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D]">Textes légaux et réglementaires officiels d'AfriSOS</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400 light:text-[#57524D] shrink-0" />
              </button>
            )}

{((showSupport && onOpenHelp) || (showSupportChat && onOpenSupportChat)) && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
              <LifeBuoy className="w-4 h-4" />
              <span>Assistance & Support</span>
            </span>
            <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
              Accompagnement
            </span>
          </div>

          <div className="space-y-2">
            {showSupport && onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                className="w-full p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 active:scale-[0.99] transition-all flex items-center justify-between text-left min-h-[48px] cursor-pointer"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Centre d'Aide & Questions fréquentes</p>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D]">Documentation pratique, guides du SOS et bonnes pratiques</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400 light:text-[#57524D] shrink-0" />
              </button>
            )}

            {showSupportChat && onOpenSupportChat && (
              <button
                type="button"
                onClick={onOpenSupportChat}
                className="w-full p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 hover:border-[#D4AF37]/50 active:scale-[0.99] transition-all flex items-center justify-between text-left min-h-[48px] cursor-pointer"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Contacter l'Assistance citoyenne</p>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D]">Assistance directe avec l'équipe de coordination AfriSOS</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400 light:text-[#57524D] shrink-0" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==========================================
          ⑧ FONDATEUR (Strictement réservé à isSuperFounder)
          ========================================== */}
      {isSuperFounder && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-[#141004] to-[#0A0A0A] light:from-[#FFFDF5] light:to-[#FAF7F0] border border-[#D4AF37]/40 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              <span>Console Souveraine Fondateur</span>
            </span>
            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
              SUPER FOUNDER
            </span>
          </div>

          <div className="space-y-3">
            {/* The Throne access */}
            {onOpenFounderDashboard && (
              <button
                onClick={onOpenFounderDashboard}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] min-h-[44px]"
              >
                <Crown className="w-4 h-4" />
                <span>Accéder à THE THRONE (Founder Center)</span>
              </button>
            )}

            {/* Fond d'écran : réservé au Fondateur (aucun autre utilisateur ne le voit) */}
            <label className="block space-y-1" data-testid="founder-wallpaper">
              <span className="text-[11px] font-bold text-[#D4AF37]">Fond d'écran (réservé au Fondateur)</span>
              <select
                className="w-full px-3 py-2 rounded-xl bg-black/60 light:bg-white border border-[#D4AF37]/40 text-xs"
                value={founderWallpaperId}
                onChange={async e => {
                  const v = e.target.value;
                  setFounderWallpaperId(v);
                  try { await StyleService.founderWallpaper(v || null); } catch { /* réessayer */ }
                }}
              >
                <option value="">Aucun fond</option>
                {STYLE_CATALOG.filter(i => i.kind === 'wallpaper').map(i => (
                  <option key={i.id} value={i.id}>{i.emoji} {i.name}</option>
                ))}
              </select>
            </label>

            {/* Outil technique : Diagnostic PWA réservé au Fondateur */}
            <button
              onClick={() => { window.location.href = '/pwa-diagnostic'; }}
              className="w-full py-2.5 px-4 rounded-xl bg-gray-100 dark:bg-black/60 border border-amber-500/40 dark:border-[#D4AF37]/30 hover:border-[#D4AF37] text-gray-900 dark:text-gray-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px] cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-gray-900 dark:text-gray-200 font-extrabold">Outils de Diagnostic & Conformité PWA</span>
            </button>

            {/* Contrôle Souverain : Mode Démo Incidents (Faux Incidents vs Données Réelles) */}
            <div className="p-3 rounded-xl bg-black/60 light:bg-white border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase font-mono text-gray-400 light:text-[#57524D] flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Mode Démo Incidents (inc_101..inc_114)</span>
                </span>
                <span className="text-xs font-bold text-[#171513] dark:text-white block mt-0.5">
                  {isDemoModeActive 
                    ? 'Activé (14 incidents de test visibles)' 
                    : 'Désactivé (Données réelles uniquement)'}
                </span>
              </div>
              <button
                onClick={() => {
                  const next = !isDemoModeActive;
                  IncidentRepository.setDemoMode(next);
                  setIsDemoModeActive(next);
                }}
                className={`py-1.5 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors min-h-[44px] cursor-pointer ${
                  isDemoModeActive 
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-500' 
                    : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-500'
                }`}
              >
                {isDemoModeActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isDemoModeActive ? 'Désactiver' : 'Activer'}</span>
              </button>
            </div>

            {/* Mode PC forcé : réservé au Fondateur — normalement auto (taille d'écran) */}
            <div className="p-3 rounded-xl bg-black/60 light:bg-white border border-gray-800/80 light:border-[#E5E0D5] space-y-2" data-testid="founder-pc-mode-override">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-mono text-gray-400 light:text-[#57524D] flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Mode PC (forcer)</span>
                </span>
                <span className="text-xs font-bold text-[#171513] dark:text-white block mt-0.5">
                  {pcModeOverrideState === 'on' && 'Forcé activé (même sur petit écran)'}
                  {pcModeOverrideState === 'off' && 'Forcé désactivé (même sur grand écran)'}
                  {pcModeOverrideState === 'auto' && 'Auto (selon la taille de l\'écran)'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['auto', 'on', 'off'] as const).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => {
                      setPcModeOverride(opt);
                      setPcModeOverrideState(opt);
                      window.location.reload();
                    }}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold transition-colors min-h-[36px] cursor-pointer ${
                      pcModeOverrideState === opt
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#D4AF37]'
                        : 'bg-gray-100 dark:bg-black/40 border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {opt === 'auto' ? 'Auto' : opt === 'on' ? 'Activé' : 'Désactivé'}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-500 light:text-[#857F76]">La page se recharge pour appliquer le choix.</p>
            </div>

            {/* Outil technique : Hôte vérifié Firebase réservé au Fondateur */}
            <div className="p-3 rounded-xl bg-black/60 light:bg-white border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase font-mono text-gray-400 light:text-[#57524D] block">
                  Hôte vérifié (Firebase Console)
                </span>
                <span className="text-xs font-mono font-bold text-[#171513] dark:text-white truncate block">
                  {currentHostname}
                </span>
              </div>
              <button
                onClick={() => handleCopyDomain(currentHostname)}
                className="py-1.5 px-2.5 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 hover:bg-[#D4AF37]/30 text-[#D4AF37] text-xs font-bold flex items-center gap-1 transition-colors min-h-[44px]"
              >
                {copiedDomain === currentHostname ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedDomain === currentHostname ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pied de page discret : version de l'application et date/heure du build */}
      <div className="pt-2 pb-4 text-center select-text">
        <p className="text-[10px] font-mono text-gray-500 dark:text-gray-500 light:text-[#857F76]">
          AfriSOS {appVersionState.displayVersion} • Build {(() => {
            try {
              const d = new Date(appVersionState.buildTime || BUILD_TIME);
              if (isNaN(d.getTime())) return appVersionState.buildTime || BUILD_TIME;
              return d.toLocaleString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              });
            } catch {
              return BUILD_TIME;
            }
          })()}
        </p>
      </div>

      {/* Interrupteur du Mode Fondateur : tout en bas de la page, dans la zone qui défile (discret) */}
      <FounderModeSwitch />
      </div>

      {/* ==========================================
          SÉLECTEUR DE POLICE (Bottom Sheet tactile Android)
          ========================================== */}
      {isFontPickerOpen && (
        <div 
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setIsFontPickerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="font-picker-title"
        >
          <div 
            className="w-full sm:max-w-md bg-[#0D0D0D] light:bg-[#FFFFFF] text-[#171513] dark:text-white border-t sm:border border-gray-800 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh] animate-bottom-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Barre de préhension tactile Android */}
            <div className="w-12 h-1.5 rounded-full bg-gray-700 light:bg-[#D5D0C5] mx-auto mt-3 mb-1 shrink-0" />

            {/* En-tête */}
            <div className="px-5 py-3 border-b border-gray-800/80 light:border-[#E5E0D5]/80 flex items-center justify-between shrink-0">
              <div className="space-y-0.5">
                <h3 id="font-picker-title" className="text-sm font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
                  Choisir la police
                </h3>
                <p className="text-[11px] text-gray-400 light:text-[#57524D]">
                  S'applique immédiatement à toute l'application
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFontPickerOpen(false)}
                className="w-9 h-9 rounded-full bg-gray-800/60 light:bg-[#EFECE3] hover:bg-gray-700 text-gray-300 light:text-[#171513] flex items-center justify-center transition-colors min-h-[44px] min-w-[44px]"
                aria-label="Fermer le sélecteur"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Zone de défilement vertical indépendante */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-2.5">
              {AVAILABLE_FONTS.filter(font => !disabledFonts.includes(font.id)).map((font) => {
                const isSelected = fontFamily === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => {
                      onSelectFontFamily(font.id);
                      setIsFontPickerOpen(false);
                    }}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between min-h-[56px] active:scale-[0.99] cursor-pointer ${
                      isSelected
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#171513] dark:text-white shadow-sm'
                        : 'bg-[#141414] light:bg-[#FAF7F0] border-gray-800/80 light:border-[#E5E0D5]/80 text-gray-300 light:text-[#171513] hover:border-gray-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {isSelected ? (
                          <span className="text-[#D4AF37] light:text-[#A98720] font-black text-xs flex items-center gap-1">
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>
                        ) : (
                          <span className="w-4 h-4" />
                        )}
                        <span className={`text-sm font-bold ${font.previewClass}`}>
                          {font.name}
                        </span>
                      </div>
                      <p className={`text-xs pl-6 text-gray-400 light:text-[#57524D] ${font.previewClass}`}>
                        {font.sample}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded-md bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 shrink-0">
                        Actif
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
