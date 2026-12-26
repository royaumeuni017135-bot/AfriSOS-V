import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { ProtectedTripRepository } from './repositories/ProtectedTripRepository';
import { isCityNotDeployed, notDeployedMessage } from './utils/cityAccess';
import { getPcModeOverride } from './utils/pcModeOverride';
import { loadSavedCity, saveCityLocally, syncHomeZone } from './utils/homeZone';
import { X, ShieldCheck, Radar } from 'lucide-react';
import { AfriSOSLogo } from './components/branding/AfriSOSLogo';
import { SentinelPassVerificationView } from './components/Views/SentinelPassVerificationView';
import { Header } from './components/Navigation/Header';
import { BottomNav, MainTab } from './components/Navigation/BottomNav';
import { TopTabBar } from './components/Navigation/TopTabBar';
import { FounderReportChoiceMenu } from './components/Navigation/FounderReportChoiceMenu';
import { AndroidPageLayout } from './components/Navigation/AndroidPageLayout';
import { EmbeddedPageContext } from './components/Navigation/EmbeddedPageContext';
import { NavigationConfigService, NavBarPosition } from './services/NavigationConfigService';
import { DesktopSidebar } from './components/Navigation/DesktopSidebar';
import { DesktopRightPanel } from './components/Navigation/DesktopRightPanel';
import { ViewScrollContainer, resetViewScrollPosition, requestScrollRestore } from './components/Navigation/ViewScrollContainer';
import { resetPageScrollPosition } from './components/Navigation/PageContainer';
import { HomeView } from './components/Views/HomeView';
import { ReportBottomSheet } from './components/Views/ReportBottomSheet';

import { FounderTab } from './components/founder/founderTypes';
import { SharedPositionView } from './components/Views/SharedPositionView';
import { LegalConsentBanner } from './components/LegalConsentBanner';
import { AgeGate } from './components/AgeGate';
import { WelcomeSetupCard } from './components/WelcomeSetupCard';
import { SentinelInviteService } from './services/communityService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrefillReportDraftParams } from './services/copilotActions';
import { SettingsModal } from './components/SettingsModal';
import { SOSModal, TrustedContactConfirmPublicView } from './components/SOSModal';
import { AuthActionView } from './components/AuthActionView';
import { EmergencyContactRepository } from './repositories/EmergencyContactRepository';
import { ShareIncidentModal } from './components/ShareIncidentModal';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { LeftDrawer } from './components/Navigation/LeftDrawer';
import { ZoneSelectorModal } from './components/modals/ZoneSelectorModal';
import { DailySummaryModal } from './components/modals/DailySummaryModal';
import { VersionUpdateBanner } from './components/VersionUpdateBanner';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { OfflineBanner } from './components/OfflineBanner';
import { FounderAudioProvider } from './context/FounderAudioContext';
import { FounderFloatingAudioPlayer } from './components/founder/FounderFloatingAudioPlayer';
import { SplashScreen } from './components/auth/SplashScreen';
import { FounderSplashScreen } from './components/founder/FounderSplashScreen';
import { AuthRequiredModal } from './components/AuthRequiredModal';
import { AccountNoticeOverlay } from './components/AccountNoticeOverlay';
import { SignOutConfirmationModal } from './components/auth/SignOutConfirmationModal';
import { OnboardingScreen } from './components/OnboardingScreen';
import { ModuleStatusGuard } from './components/ModuleStatusGuard';
import { MediaJobIndicator } from './components/shared/MediaJobIndicator';
import { BadgeCelebrationModal } from './components/Badges/BadgeCelebrationModal';

import { 
  Incident, 
  CityPreset, 
  SentinelleUser,
  CitizenPublicationLocation,
  CitizenPublication
} from './types';

import { CITY_PRESETS } from './data/mockData';
import { filterIncidentsForCity, filterAlertsForCity } from './data/locations';
import { isIncidentExpired } from './services/IncidentExpirationService';
import { IncidentRepository } from './repositories/IncidentRepository';
import { AlertRepository } from './repositories/AlertRepository';
import { Alert } from './types';
import { PublicationRepository } from './repositories/PublicationRepository';
import { PublicationService } from './services/PublicationService';
import { PresenceService } from './services/communityService';
import { FOUNDER_EMAIL, isSupremeFounder } from './services/SentinelService';
import { useSupremeFounderClaim } from './config/founder';
import { 
  getStoredIncidents, 
  getStoredNotifications, 
  getStoredTheme, 
  saveTheme, 
  voteIncident,
  getPersonalVotes,
  ThemeMode,
  getStoredTextSize,
  saveTextSize,
  TextSize,
  getStoredFontFamily,
  saveFontFamily,
  FontFamily
} from './utils/storage';
import { NotificationRepository } from './repositories/NotificationRepository';
import { applyThemeSynchronously } from './utils/theme';
import { auth } from './config/firebase';
import { assertEmailVerifiedForAction } from './utils/emailVerificationGuard';

import { APP_VERSION, BUILD_TIME } from './config/appVersion';
import { AppVersionService, isNewerVersion } from './services/appVersionService';
import { 
  registerServiceWorker, 
  checkForNewDeploy,
  dismissCommitUpdate,
  applyVersionUpdate, 
  VersionData,
  dismissPwaInstallPermanently,
  markPwaInstalledPermanently
} from './utils/pwa';

import { AuthProvider, useAuth } from './context/AuthContext';
import { useBarSlot } from './hooks/useBarSlot';
import { useSentinelAccess } from './hooks/useSentinelAccess';
import { PageHeader } from './components/Navigation/PageHeader';
import { setNotificationSoundsEnabled } from './services/notificationSoundService';
import { ModuleRegistryProvider, useModuleRegistry } from './context/ModuleRegistryContext';
import { AppWallpaper } from './components/shared/AppWallpaper';
import { ReferralWelcomePrompt } from './components/profile/ReferralWelcomePrompt';
import { getStyleItem } from './shared/styleShop';
import { CountryRegistryProvider } from './context/CountryRegistryContext';
import { HeaderSyncProvider } from './context/HeaderSyncContext';

import { useKeyboardInset } from './hooks/useKeyboardInset';
import { useFounderModeActive, useIsRealFounder } from './hooks/useFounderMode';
import { KeyboardDebugOverlay } from './components/common/KeyboardDebugOverlay';
import { UnverifiedEmailBanner } from './components/UnverifiedEmailBanner';
import { lazyView } from './utils/lazyView';
import { startIdlePrefetch } from './utils/idlePrefetch';
import { DiscreetSosScreen } from './components/DiscreetSosScreen';
import { ShakeSosWatcher } from './components/ShakeSosWatcher';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { isFounderHostKnown, isFounderSeparatedOffHost } from './utils/founderHostRedirect';
import { FounderHostLock } from './components/founder/FounderHostLock';
import { FounderSupportAlert } from './components/founder/FounderSupportAlert';
import { FounderHostPasscodeGate } from './components/founder/FounderHostPasscodeGate';
import { isMaintenanceActive, nextBoundary, getSchedule } from './utils/maintenance';

// Écrans secondaires chargés à la demande (démarrage plus rapide)
// Grands écrans (non affichés au premier démarrage) : chargés à la demande
const CommunicationsView = lazyView(() => import('./components/Views/CommunicationsView').then((m) => ({ default: m.CommunicationsView })));
const SettingsView = lazyView(() => import('./components/Views/SettingsView').then((m) => ({ default: m.SettingsView })));
const ExpiredView = lazyView(() => import('./components/Views/ExpiredView').then((m) => ({ default: m.ExpiredView })));
const AnnouncementDetailView = lazyView(() => import('./components/Views/AnnouncementDetailView').then((m) => ({ default: m.AnnouncementDetailView })));
const ProfileView = lazyView(() => import('./components/Views/ProfileView').then((m) => ({ default: m.ProfileView })));
const SentinelView = lazyView(() => import('./components/Views/SentinelView').then((m) => ({ default: m.SentinelView })));
const CopilotView = lazyView(() => import('./components/Views/CopilotView').then((m) => ({ default: m.CopilotView })));
const MapView = lazyView(() => import('./components/Views/MapView').then((m) => ({ default: m.MapView })));
const ReportView = lazyView(() => import('./components/Views/ReportView').then((m) => ({ default: m.ReportView })));
const ScamReportView = lazyView(() => import('./components/Views/ScamReportView').then((m) => ({ default: m.ScamReportView })));
const HelpSupportView = lazyView(() => import('./components/Views/HelpSupportView').then((m) => ({ default: m.HelpSupportView })));
const SupportChatView = lazyView(() => import('./components/Views/SupportChatView').then((m) => ({ default: m.SupportChatView })));
const PublicationsView = lazyView(() => import('./components/Views/PublicationsView').then((m) => ({ default: m.PublicationsView })));
const MyPublicationsView = lazyView(() => import('./components/Views/MyPublicationsView').then((m) => ({ default: m.MyPublicationsView })));
const BugReportView = lazyView(() => import('./components/Views/BugReportView').then((m) => ({ default: m.BugReportView })));
const SuggestionView = lazyView(() => import('./components/Views/SuggestionView').then((m) => ({ default: m.SuggestionView })));
const NotificationsView = lazyView(() => import('./components/Views/NotificationsView').then((m) => ({ default: m.NotificationsView })));
const AlertsView = lazyView(() => import('./components/Views/AlertsView').then((m) => ({ default: m.AlertsView })));
const FounderTrapView = lazyView(() => import('./components/founder/FounderTrapView').then((m) => ({ default: m.FounderTrapView })));
const SuperFounderDashboardView = lazyView(() => import('./components/Views/SuperFounderDashboardView').then((m) => ({ default: m.SuperFounderDashboardView })));
const SovereignReportView = lazyView(() => import('./components/founder/SovereignReportView').then((m) => ({ default: m.SovereignReportView })));
import { FounderRiddleGate } from './components/founder/FounderRiddleGate';
import { FounderReentryLock } from './components/founder/FounderReentryLock';
import { FounderSecurityService } from './services/founderSecurityService';
import { FounderGateService, type GateStatus } from './services/FounderGateService';
const FounderStandalonePage = lazyView(() => import('./components/founder/FounderStandalonePage').then((m) => ({ default: m.FounderStandalonePage })));
const UpdatesView = lazyView(() => import('./components/Views/UpdatesView').then((m) => ({ default: m.UpdatesView })));
const LegalTextView = lazyView(() => import('./components/Views/LegalTextView').then((m) => ({ default: m.LegalTextView })));
const PwaDiagnosticView = lazyView(() => import('./components/Views/PwaDiagnosticView').then((m) => ({ default: m.PwaDiagnosticView })));
const IntelligenceView = lazyView(() => import('./components/Views/IntelligenceView').then((m) => ({ default: m.IntelligenceView })));
const ProDashboardView = lazyView(() => import('./components/Views/ProDashboardView').then((m) => ({ default: m.ProDashboardView })));
const BoutiqueView = lazyView(() => import('./components/Views/BoutiqueView').then((m) => ({ default: m.BoutiqueView })));
const FamilyDashboardView = lazyView(() => import('./components/Views/FamilyDashboardView').then((m) => ({ default: m.FamilyDashboardView })));
const TripProtectionView = lazyView(() => import('./components/Views/TripProtectionView').then((m) => ({ default: m.TripProtectionView })));
const ServicesView = lazyView(() => import('./components/Views/ServicesView').then((m) => ({ default: m.ServicesView })));
const ExploreView = lazyView(() => import('./components/Views/ExploreView').then((m) => ({ default: m.ExploreView })));
const AboutAfriSOSView = lazyView(() => import('./components/Views/AboutAfriSOSView').then((m) => ({ default: m.AboutAfriSOSView })));
const CommunityTrustView = lazyView(() => import('./components/Views/CommunityTrustView').then((m) => ({ default: m.CommunityTrustView })));
const MissingPersonsView = lazyView(() => import('./components/Views/MissingPersonsView').then((m) => ({ default: m.MissingPersonsView })));
const LostFoundView = lazyView(() => import('./components/Views/LostFoundView').then((m) => ({ default: m.LostFoundView })));

function MainAppContent() {
  useKeyboardInset();
  const { user, firebaseUser, isGuest, loading, signInWithGoogle, signOutUser, triggerAuthRequiredModal, systemConfig, systemConfigLoaded, updateSystemConfig, refreshUserProfile } = useAuth();
  const { isModuleCitizenVisible, isModuleOperationalForCitizen, loading: modulesLoading } = useModuleRegistry();
  const notifSoundsOn = isModuleOperationalForCitizen('settings_notification_sounds');
  useEffect(() => { setNotificationSoundsEnabled(notifSoundsOn); }, [notifSoundsOn]);
  const barSlot = useBarSlot();
  const sentinelAccessApp = useSentinelAccess();

  // Initialiser la synchronisation Firestore globale des publications citoyennes dès le démarrage et nettoyer le cache résiduel
  useEffect(() => {
    // Dynamic Manifest & Title for Founder Standalone PWA
    if (window.location.pathname === '/The_Throne_Of_Sylvester_Founder') {
      const manifestLink = document.querySelector('link[rel="manifest"]');
      if (manifestLink) {
        manifestLink.setAttribute('href', '/founder-manifest.json');
      }
      const appleTouchIcon = document.querySelector('link[rel="apple-touch-icon"]');
      if (appleTouchIcon) {
        appleTouchIcon.setAttribute('href', '/icons/founder-portal-192.png');
      }
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta) {
        themeColorMeta.setAttribute('content', '#070A0F');
      }
      document.title = "AfriSOS FoundPort";
    } else {
      const manifestLink = document.querySelector('link[rel="manifest"]');
      if (manifestLink) {
        manifestLink.setAttribute('href', '/manifest.json');
      }
      const appleTouchIcon = document.querySelector('link[rel="apple-touch-icon"]');
      if (appleTouchIcon) {
        appleTouchIcon.setAttribute('href', '/icons/apple-touch-icon.png');
      }
    }

    try {
      const cacheKey = 'afrisos_publications_v1';
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          let hasInconsistency = false;
          const cleaned = parsed.map((pub: any) => {
            if (pub && typeof pub === 'object') {
              const likedBy = Array.isArray(pub.likedBy) ? pub.likedBy.filter((id: any) => typeof id === 'string' && id.trim() !== '' && id !== 'guest_user_id') : [];
              const actualLikesCount = likedBy.length;
              if (pub.likesCount !== actualLikesCount) {
                hasInconsistency = true;
                return { ...pub, likesCount: actualLikesCount, likedBy };
              }
            }
            return pub;
          });
          if (hasInconsistency) {
            console.log('[LOCAL_STORAGE_MIGRATION] Recalcul dynamique des likesCount désynchronisés effectué.');
            localStorage.setItem(cacheKey, JSON.stringify(cleaned));
          }
        }
      }
    } catch (err) {
      console.warn('[LOCAL_STORAGE_MIGRATION] Erreur lors du nettoyage du cache :', err);
    }
    PublicationRepository.initFirestoreSync();
  }, []);

  // Écran d'accueil synchronisé : attend l'authentification ET le registre des modules (avec délai maximum court pour le mode hors ligne)
  const [splashDone, setSplashDone] = useState(false);
  const [modulesOfflineTimeout, setModulesOfflineTimeout] = useState(false);

  useEffect(() => {
    if (!modulesLoading) {
      setModulesOfflineTimeout(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setModulesOfflineTimeout(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [modulesLoading]);

  // L'application ne s'affiche qu'une fois l'état réel connu (maintenance comprise) : plus de 1 seconde « d'avant ».
  const [configOfflineTimeout, setConfigOfflineTimeout] = useState(false);
  useEffect(() => {
    if (systemConfigLoaded !== false) return;
    const timer = window.setTimeout(() => setConfigOfflineTimeout(true), 2500);
    return () => window.clearTimeout(timer);
  }, [systemConfigLoaded]);
  const isAppBootReady = !loading && (!modulesLoading || modulesOfflineTimeout) && (systemConfigLoaded !== false || configOfflineTimeout);

  // Maintenance programmée : l'horloge réarme l'écran pile au début et à la fin.
  const [maintNow, setMaintNow] = useState(() => Date.now());
  useEffect(() => {
    const next = nextBoundary(systemConfig, Date.now());
    const hasWindow = getSchedule(systemConfig) !== null;
    if (!hasWindow && !systemConfig?.maintenanceMode) return;
    setMaintNow(Date.now());
    const delay = next ? Math.max(250, Math.min(next - Date.now() + 100, 1000)) : 1000;
    const timer = window.setInterval(() => setMaintNow(Date.now()), delay);
    return () => window.clearInterval(timer);
  }, [systemConfig?.maintenanceMode, systemConfig?.maintenanceStartAt, systemConfig?.maintenanceEndAt]);

  const hasSupremeFounderClaim = useSupremeFounderClaim();

  // Reconnaissance stricte du Fondateur Suprême uniquement par identifiant (UID) ou custom claim (jamais par nom ou e-mail seul)
  const isSovereignFounder = Boolean(
    !isGuest &&
    (firebaseUser || user) &&
    (hasSupremeFounderClaim ||
     isSupremeFounder(firebaseUser) ||
     isSupremeFounder(user))
  );

  // Check if current authenticated user is the Super Founder or accredited Co-Founder
  const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const founderModeActive = useFounderModeActive() || isFounderHostKnown();
  const isSuperFounder = Boolean(
    founderModeActive &&
    !isGuest &&
    (firebaseUser || (user && user.email)) &&
    (isSovereignFounder ||
     PublicationService.isFounder(currentUserEmail, firebaseUser || user))
  );
  // Entrée du Trône : retirée de l'application des utilisateurs quand la séparation est active (Production). Le Mode Fondateur et ses privilèges restent.
  const canEnterThrone = isSuperFounder && !isFounderSeparatedOffHost();
  const isRealFounder = useIsRealFounder();
  const isAudioFounder = Boolean(isRealFounder || isSuperFounder);

  // Clic sur une notification de retour Fondateur : les écouteurs de démarrage (sans dépendances)
  // lisent ces références pour avoir TOUJOURS la valeur à jour, et non celle du premier rendu
  // (au démarrage le compte n'est pas encore chargé : on attend au lieu de renvoyer à l'accueil).
  const isSuperFounderRef = React.useRef(isSuperFounder);
  const isAuthLoadingRef = React.useRef(loading);
  const pendingFounderFeedbackRef = React.useRef<{ fbId: string | null } | null>(null);
  isSuperFounderRef.current = isSuperFounder;
  isAuthLoadingRef.current = loading;

  const routeToFounderFeedback = (fbId: string | null) => {
    if (isSuperFounderRef.current) {
      if (fbId) setFounderTargetFeedbackId(fbId);
      setFounderInitialTab('feedback');
      setSecondaryView('founder');
      return;
    }
    if (isAuthLoadingRef.current) {
      // Compte pas encore chargé : on mémorise l'intention, elle sera rejouée dès que c'est prêt
      pendingFounderFeedbackRef.current = { fbId };
      return;
    }
    setSecondaryView('none');
    setActiveTab('home');
  };

  useEffect(() => {
    const pending = pendingFounderFeedbackRef.current;
    if (!pending || loading) return;
    pendingFounderFeedbackRef.current = null;
    routeToFounderFeedback(pending.fbId);
  }, [loading, isSuperFounder]);

  // Theme & Layout state
  const [theme, setTheme] = useState<ThemeMode>(getStoredTheme());
  const [textSize, setTextSize] = useState<TextSize>(getStoredTextSize());
  const [fontFamily, setFontFamily] = useState<FontFamily>(getStoredFontFamily());

  // City & Navigation state
  const [selectedCity, setSelectedCity] = useState<CityPreset>(() => loadSavedCity(CITY_PRESETS) || CITY_PRESETS[0]); // Zone gardée, sinon Abidjan
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [navBarPosition, setNavBarPosition] = useState<NavBarPosition>(() =>
    NavigationConfigService.getInitialPosition()
  );

  useEffect(() => {
    const unsub = NavigationConfigService.subscribeBarPosition((pos) => {
      setNavBarPosition(pos);
      if (pos === 'top' && typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--afrisos-bottom-nav-h', '0px');
        document.documentElement.style.setProperty('--bottom-nav-h', '0px');
      }
    });
    return () => unsub();
  }, []);
  const [homeFeedFilter, setHomeFeedFilter] = useState<'ALL' | 'PUBLICATIONS' | 'EMERGENCIES' | 'NEARBY' | 'SAVED'>('ALL');
  const [founderAppOnlyMode, setFounderAppOnlyMode] = useState<boolean>(false);
  const [secondaryView, setSecondaryView] = useState<'none' | 'inbox' | 'explore' | 'copilot' | 'sentinel' | 'intelligence' | 'founder' | 'pro' | 'wallet' | 'services' | 'missing-persons' | 'lost-found' | 'community-trust' | 'trip-protection' | 'family' | 'settings' | 'help' | 'support-chat' | 'publications' | 'my-publications' | 'communications' | 'radar' | 'bug-report' | 'suggestion' | 'expired' | 'verify-pass' | 'announcement' | 'updates' | 'scam-report' | 'legal' | 'about'>('none');
  // Sentinelles n'existe pas pour qui n'y a pas droit : aucun lien, notification ni adresse ne peut l'ouvrir
  useEffect(() => {
    if (!loading && activeTab === 'sentinel' && !sentinelAccessApp) { setActiveTab('home'); setSecondaryView('none'); }
  }, [loading, activeTab, sentinelAccessApp]);
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string | null>(null);
  const [, setHostCodeTick] = useState(0);
  const [isFounderRoute, setIsFounderRoute] = useState(
    window.location.pathname === '/The_Throne_Of_Sylvester_Founder'
  );
  const [isVerifyPassRoute, setIsVerifyPassRoute] = useState(
    window.location.pathname.startsWith('/verify-pass')
  );
  const [isSharedPositionRoute, setIsSharedPositionRoute] = useState(
    /^\/(?:s|position-partagee)(?:\/|$)/i.test(window.location.pathname)
  );
  const [isAuthActionRoute, setIsAuthActionRoute] = useState(
    window.location.pathname.startsWith('/auth/action')
  );
  const [publicLegalRoute, setPublicLegalRoute] = useState<'privacy' | 'terms' | null>(() => {
    const p = window.location.pathname.toLowerCase();
    if (p === '/privacy' || p === '/privacy/' || p === '/confidentialite') return 'privacy';
    if (p === '/terms' || p === '/terms/' || p === '/conditions' || p === '/cgu') return 'terms';
    return null;
  });
  const [trustedContactInviteToken] = useState<string | null>(() => {
    const m = window.location.pathname.match(/^\/c\/([A-Za-z0-9_-]{8,128})\/?$/i);
    return m ? m[1] : null;
  });
  const [legalInitialTab, setLegalInitialTab] = useState<'privacy' | 'terms'>('privacy');

  // Synchronise le Cercle de confiance au chargement / connexion / retour réseau
  useEffect(() => {
    if (!firebaseUser?.uid) return;
    EmergencyContactRepository.syncWithServer().catch(() => {});
  }, [firebaseUser?.uid]);

  // Suivi d'activité pour la fenêtre « Connexions en direct » du Fondateur (le serveur l'ignore tant que le module est désactivé)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    const send = async (start: boolean) => {
      if (stopped || (typeof document !== 'undefined' && document.visibilityState === 'hidden' && !start)) return;
      try {
        const r = await PresenceService.ping(start);
        if (!r.tracking) {
          stopped = true;
          if (timer) clearInterval(timer);
        }
      } catch {}
    };
    let isStart = true;
    try {
      isStart = sessionStorage.getItem('afrisos_presence_started') !== uid;
      if (isStart) sessionStorage.setItem('afrisos_presence_started', uid);
    } catch {}
    send(isStart);
    timer = setInterval(() => send(false), 180000);
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
    };
  }, [firebaseUser?.uid]);

  // Navigation stack to keep track of previous views (Android Back Navigation)
  interface NavState {
    activeTab: MainTab;
    secondaryView: 'none' | 'inbox' | 'explore' | 'copilot' | 'sentinel' | 'intelligence' | 'founder' | 'pro' | 'wallet' | 'services' | 'missing-persons' | 'lost-found' | 'community-trust' | 'trip-protection' | 'family' | 'settings' | 'help' | 'support-chat' | 'publications' | 'my-publications' | 'communications' | 'radar' | 'bug-report' | 'suggestion' | 'expired' | 'verify-pass' | 'announcement' | 'updates' | 'scam-report' | 'legal' | 'about';
    fromDrawer?: boolean;
    /** Page ouverte depuis la « page favorite » de la barre du bas : au retour, elle garde l'en-tête de l'accueil */
    slotView?: string;
  }
  const [navStack, setNavStack] = useState<NavState[]>([
    { activeTab: 'home', secondaryView: 'none' }
  ]);
  const [isReturningFromDetailToHome, setIsReturningFromDetailToHome] = useState(false);
  // Page ouverte depuis la « page favorite » de la barre du bas : on garde l'en-tête et la barre de l'accueil
  const [slotViewOpen, setSlotViewOpen] = useState<string | null>(null);

  // Modals state
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isFounderReportChoiceOpen, setIsFounderReportChoiceOpen] = useState(false);
  const [isSovereignReportOpen, setIsSovereignReportOpen] = useState(false);
  const [isSOSOpen, setIsSOSOpen] = useState(false);

  // Le SOS n'envoie rien sans compte : un invité est invité à se connecter au lieu de lancer un SOS dans le vide
  useEffect(() => {
    if (isSOSOpen && !loading && (isGuest || !user || user.id === 'guest_user_id')) {
      setIsSOSOpen(false);
      triggerAuthRequiredModal("Pour utiliser le SOS, connecte-toi et ajoute tes contacts de confiance. Sans compte, personne ne peut être prévenu.");
    }
  }, [isSOSOpen, isGuest, user, loading]);
  const [focusedAlertId, setFocusedAlertId] = useState<string | null>(null);
  const [focusedMissingId, setFocusedMissingId] = useState<string | null>(null);
  const [openManageSubsOnOffers, setOpenManageSubsOnOffers] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sharedIncident, setSharedIncident] = useState<Incident | null>(null);
  const [isMonetizationOpen, setIsMonetizationOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isZoneModalOpen, setIsZoneModalOpen] = useState(false);
  const [isDailySummaryOpen, setIsDailySummaryOpen] = useState(false);
  // Pop-ups ouverts depuis le menu latéral : la croix ramène au menu latéral (pas à l'accueil).
  const monetizationFromDrawerRef = React.useRef(false);
  const [supportChatPrefix, setSupportChatPrefix] = useState<string | undefined>(undefined);
  const [openProfileEditRequested, setOpenProfileEditRequested] = useState(false);
  const [copilotInitialQuery, setCopilotInitialQuery] = useState<string | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Garde centrale : une ville pas encore déployée ne peut pas être choisie par un citoyen, d'où que vienne la demande
  const handleCityChange = (city: CityPreset) => {
    if (isCityNotDeployed(city)) {
      showToast(notDeployedMessage(city.name));
      return;
    }
    setSelectedCity(city);
    saveCityLocally(city.id);
    if (!isGuest && firebaseUser) void syncHomeZone(city.id);
  };

  useEffect(() => {
    const handleToastEvent = (e: any) => {
      if (e?.detail?.message) {
        showToast(e.detail.message);
      }
    };
    window.addEventListener('afrisos:toast', handleToastEvent);
    return () => window.removeEventListener('afrisos:toast', handleToastEvent);
  }, []);

  // Auto-transfer settings modal to middle column page view on PC mode
  useEffect(() => {
    if (isSettingsOpen && typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerHeight >= 600) {
      setIsSettingsOpen(false);
      setSecondaryView('settings');
    }
  }, [isSettingsOpen]);

  // Visibilité Scam Hunter : actif pour le fondateur ou si compétence débloquée dans l'arbre
  const [isScamHunterActive, setIsScamHunterActive] = useState<boolean>(false);
  useEffect(() => {
    import('./services/RaphaelProgressService').then(({ RaphaelProgressService }) => {
      RaphaelProgressService.getSkillTree().then(tree => {
        const scamSkill = tree.find(s => s.id === 'scam_hunter');
        setIsScamHunterActive(Boolean(scamSkill?.enabled || isSuperFounder));
      }).catch(() => {
        setIsScamHunterActive(Boolean(isSuperFounder));
      });
    });
  }, [isSuperFounder]);

  // Éjection immédiate et sans délai si les privilèges fondateurs sont révoqués
  useEffect(() => {
    const handleRightsRevoked = (e: any) => {
      const reason = e?.detail?.reason || 'Vos privilèges ont été révoqués par le Fondateur Suprême.';
      showToast(reason);
      if (isFounderRoute || secondaryView === 'founder') {
        window.history.pushState({}, '', '/');
        setIsFounderRoute(false);
        setSecondaryView('none');
        setActiveTab('home');
      }
    };

    window.addEventListener('afrisos_rights_revoked', handleRightsRevoked as EventListener);
    return () => {
      window.removeEventListener('afrisos_rights_revoked', handleRightsRevoked as EventListener);
    };
  }, [isFounderRoute, secondaryView]);

  useEffect(() => {
    if (isFounderHostKnown()) return; // adresse Fondateur : jamais renvoyé vers l'application des utilisateurs
    if (!canEnterThrone && (isFounderRoute || secondaryView === 'founder')) {
      window.history.pushState({}, '', '/');
      setIsFounderRoute(false);
      setSecondaryView('none');
      setActiveTab('home');
      showToast('Accès révoqué par le Fondateur Suprême.');
    }
  }, [isSuperFounder, isFounderRoute, secondaryView]);

  // Détection Mode PC : taille d'écran par défaut, sauf préférence Fondateur forcée (Paramètres → Console Souveraine).
  const computePcMode = () => {
    const override = getPcModeOverride();
    if (override === 'on') return true;
    if (override === 'off') return false;
    return typeof window !== 'undefined' && window.innerWidth >= 900 && window.innerHeight >= 600;
  };
  const isPcMode = computePcMode;

  const [isDesktop, setIsDesktop] = useState(() => computePcMode());

  const openDrawer = () => {
    if (isDesktop) {
      setSecondaryView('none');
      setActiveTab('home');
      return;
    }
    window.history.pushState({ modal: 'drawer' }, '');
    setIsDrawerOpen(true);
  };

  // Fermeture automatique du tiroir et actualisation si l'écran passe en mode PC (largeur >= 900 px ET hauteur >= 600 px)
  useEffect(() => {
    const handleResize = () => {
      const pc = computePcMode();
      setIsDesktop(pc);
      if (pc) {
        setIsDrawerOpen((prev) => {
          if (prev) {
            return false;
          }
          return prev;
        });
      }
    };
    window.addEventListener('resize', handleResize);
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (vv) {
      vv.addEventListener('resize', handleResize);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      if (vv) {
        vv.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  const isFounderActiveInPc = Boolean(isDesktop && isSuperFounder && (isFounderRoute || secondaryView === 'founder'));

  const [reportInitialDescription, setReportInitialDescription] = useState<string>('');
  const [reportInitialMediaFiles, setReportInitialMediaFiles] = useState<File[] | undefined>(undefined);
  const [reportInitialDraft, setReportInitialDraft] = useState<PrefillReportDraftParams | null>(null);

  const handlePrefillReportDraft = (draft: PrefillReportDraftParams) => {
    setReportInitialDraft(draft);
    changeTab('report');
  };

  const handleNavigateTab = (tab: MainTab, initialFiles?: File[]) => {
    if (initialFiles && initialFiles.length > 0) {
      setReportInitialMediaFiles(initialFiles);
    }
    changeTab(tab);
  };

  const openReportNormalModal = (initialDescription?: string) => {
    if (isGuest || !user || user.id === 'guest_user_id') {
      triggerAuthRequiredModal("Pour publier un signalement d'incident, vous devez vous connecter.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }
    setReportInitialDescription(initialDescription || '');
    window.history.pushState({ modal: 'report' }, '');
    setIsReportOpen(true);
  };

  const openSovereignReport = () => {
    if (!isSovereignFounder) return;
    window.history.pushState({ modal: 'sovereign_report' }, '');
    setIsSovereignReportOpen(true);
  };

  const isSovereignSignalEnabled = systemConfig?.sovereignSignalEnabled !== false;

  // Mécanisme commun unique pour TOUS les points d'entrée de « Signaler »
  const triggerReportEntry = (initialDescription?: string, initialFiles?: File[]) => {
    if (initialFiles && initialFiles.length > 0) {
      setReportInitialMediaFiles(initialFiles);
    }
    if (initialDescription !== undefined) {
      setReportInitialDescription(initialDescription);
    }
    // Le menu de choix fondateur n'existe que si le Mode Fondateur est actif ; sinon (mode utilisateur normal) : signalement normal
    if (isSovereignFounder && founderModeActive && isSovereignSignalEnabled) {
      window.history.pushState({ modal: 'founder_report_choice' }, '');
      setIsFounderReportChoiceOpen(true);
      return;
    }
    openReportNormalModal(initialDescription);
  };

  const openReportModal = (initialDescription?: string) => {
    triggerReportEntry(initialDescription);
  };

  // Data state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [publications, setPublications] = useState<CitizenPublication[]>([]);
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(0);
  const [unreadCommunicationsCount, setUnreadCommunicationsCount] = useState(0);

  // PWA states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [updateAvailable, setUpdateAvailable] = useState<VersionData | null>(null);

  // Focus synchronisé Publications Citoyennes <-> Carte
  const [focusedMapLocation, setFocusedMapLocation] = useState<CitizenPublicationLocation | null>(null);
  const [focusedPublicationId, setFocusedPublicationId] = useState<string | null>(null);
  const [autoOpenComments, setAutoOpenComments] = useState<boolean>(false);
  const [publicationsInitialFilter, setPublicationsInitialFilter] = useState<'ALL' | 'PHOTOS' | 'VIDEOS' | 'SAVED' | 'EMERGENCIES' | 'EXPIRED'>('ALL');

  const refreshAppData = () => {
    setIncidents(getStoredIncidents(firebaseUser?.uid || auth?.currentUser?.uid));
    setAlerts(AlertRepository.getAll());
    setPublications(PublicationRepository.getAll());
    const notifs = getStoredNotifications();
    setUnreadNotifsCount(notifs.filter(n => !n.read).length);
  };

  // Synchronisation stricte et 100% cohérente des compteurs territoriaux pour le header et l'accueil
  const cityIncidents = useMemo(() => {
    return filterIncidentsForCity(incidents, selectedCity);
  }, [incidents, selectedCity]);

  const cityAlerts = useMemo(() => {
    return filterAlertsForCity(alerts, selectedCity);
  }, [alerts, selectedCity]);

  const criticalIncidentsCount = useMemo(() => {
    return cityIncidents.filter((inc) => {
      if (isIncidentExpired(inc)) return false;
      return (
        inc.severity === 'critique' ||
        inc.type === 'incendie' ||
        (inc.confirmationsCount || 0) >= 3
      );
    }).length;
  }, [cityIncidents]);

  const activeOfficialAlerts = useMemo(() => {
    const nowMs = Date.now();
    return (cityAlerts || []).filter((a) => {
      if (a.simulation) return false;
      if (a.status === 'RESOLVED' || a.status === 'EXPIRED' || a.status === 'CANCELLED') return false;
      if (a.expiresAt) {
        const expMs = new Date(a.expiresAt).getTime();
        if (!isNaN(expMs) && expMs <= nowMs) return false;
      }
      return a.status === 'ACTIVE' || a.status === 'PENDING_REVIEW';
    });
  }, [cityAlerts]);

  const criticalOfficialAlertsCount = useMemo(() => {
    return activeOfficialAlerts.filter(a => a.severity === 'critique' || a.severity === 'eleve').length;
  }, [activeOfficialAlerts]);

  const headerCriticalAlertsCount = useMemo(() => {
    const coveredIncidentIds = new Set<string>();
    activeOfficialAlerts.forEach(a => {
      if (Array.isArray(a.sourceEventIds)) {
        a.sourceEventIds.forEach(id => coveredIncidentIds.add(id));
      }
    });
    
    const uniqueCriticalIncidentsCount = cityIncidents.filter(inc => {
      if (isIncidentExpired(inc)) return false;
      const isCritical = inc.severity === 'critique' || inc.type === 'incendie' || (inc.confirmationsCount || 0) >= 3;
      return isCritical && !coveredIncidentIds.has(inc.id);
    }).length;

    const criticalAlertsCount = activeOfficialAlerts.filter(a => a.severity === 'critique' || a.severity === 'eleve').length;
    
    return uniqueCriticalIncidentsCount + criticalAlertsCount;
  }, [cityIncidents, activeOfficialAlerts]);

  const headerActiveAlertsCount = activeOfficialAlerts.length;

  // Push a new navigation state
  const pushNavigation = (tab: MainTab, view: typeof secondaryView, fromDrawer: boolean = false) => {
    setNavStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.activeTab === tab && last.secondaryView === view && last.fromDrawer === fromDrawer) {
        return prev;
      }
      return [...prev, { activeTab: tab, secondaryView: view, fromDrawer }];
    });
    setSecondaryView(view);
  };

  // Déclenché depuis une publication du fil (« Voir sur la carte »)
  const handleOpenMapForPublication = (location?: CitizenPublicationLocation, publicationId?: string) => {
    setFocusedMapLocation(location || null);
    setFocusedPublicationId(publicationId || null);
    changeTab('map');
  };

  // Vérifie qu'une publication/un incident existe encore (en cas d'erreur réseau, on laisse ouvrir)
  const publicationStillExists = async (id: string): Promise<boolean> => {
    try {
      const { db } = await import('./config/firebase');
      if (!db) return true;
      const { doc, getDoc } = await import('firebase/firestore');
      const pub = await getDoc(doc(db, 'publications', id));
      if (pub.exists()) return true;
      const inc = await getDoc(doc(db, 'incidents', id));
      if (inc.exists()) return true;
      // Une publication peut être liée à l'incident par son champ incidentId
      const { collection, query, where, limit, getDocs } = await import('firebase/firestore');
      const linked = await getDocs(query(collection(db, 'publications'), where('incidentId', '==', id), limit(1)));
      return !linked.empty;
    } catch {
      return true;
    }
  };

  // Ouverture depuis une notification : on vérifie d'abord que le contenu existe encore
  const openPublicationFromNotification = async (publicationId: string, openComments?: boolean, notifId?: string) => {
    if (!(await publicationStillExists(publicationId))) {
      showToast("Ce contenu n'existe plus ou a été supprimé");
      // La notification ne mène plus à rien : on la range dans la corbeille pour qu'elle ne revienne pas
      if (notifId) { try { NotificationRepository.moveToTrash([notifId]); } catch {} }
      return;
    }
    handleOpenPublicationFromMap(publicationId, openComments);
  };

  // Déclenché depuis un marqueur de publication sur la carte (« Voir la publication »)
  const handleOpenPublicationFromMap = (publicationId: string, openComments?: boolean) => {
    setFocusedPublicationId(publicationId);
    if (openComments) {
      setAutoOpenComments(true);
    }
    setPublicationsInitialFilter('ALL');
    changeView('publications');
  };

  // Logical Back Navigation Handler
  const navigateBack = () => {
    if (isFounderReportChoiceOpen) {
      setIsFounderReportChoiceOpen(false);
      return;
    }
    if (isReportOpen) {
      setIsReportOpen(false);
      return;
    }
    if (isSovereignReportOpen) {
      setIsSovereignReportOpen(false);
      return;
    }
    if (isDrawerOpen) {
      setIsDrawerOpen(false);
      return;
    }
    if (isZoneModalOpen) {
      setIsZoneModalOpen(false);
      return;
    }
    if (isSettingsOpen) {
      setIsSettingsOpen(false);
      return;
    }
    if (isSOSOpen) {
      setIsSOSOpen(false);
      return;
    }
    if (sharedIncident) {
      setSharedIncident(null);
      return;
    }
    if (isMonetizationOpen) {
      setIsMonetizationOpen(false);
      if (monetizationFromDrawerRef.current) {
        monetizationFromDrawerRef.current = false;
        window.history.pushState({ modal: 'drawer' }, '');
        setIsDrawerOpen(true);
      }
      return;
    }

    if (window.location.pathname === '/The_Throne_Of_Sylvester_Founder') {
      window.history.pushState({}, '', '/');
      setIsFounderRoute(false);
    }

    if (window.location.pathname.startsWith('/verify-pass')) {
      window.history.pushState({}, '', '/');
      setIsVerifyPassRoute(false);
    }

    if (publicLegalRoute) {
      window.history.pushState({}, '', '/');
      setPublicLegalRoute(null);
      return;
    }

    const currentState = navStack[navStack.length - 1];
    const wasFromDrawer = currentState?.fromDrawer;

    if (navStack.length > 1) {
      const newStack = [...navStack];
      newStack.pop(); // remove current state
      const prevState = newStack[newStack.length - 1];
      setNavStack(newStack);
      setActiveTab(prevState.activeTab);
      setSecondaryView(prevState.secondaryView);
      setSlotViewOpen(prevState.slotView ?? null);
      if (prevState.secondaryView !== 'copilot') {
        setCopilotInitialQuery(undefined);
      }

      // Check if returning to home feed from a direct subscreen/detail
      const isDirectDetailSubscreen = !wasFromDrawer && (
        currentState?.secondaryView === 'announcement' ||
        currentState?.secondaryView === 'publications' ||
        currentState?.secondaryView === 'updates' ||
        currentState?.secondaryView === 'expired'
      );
      const isReturningToHome = prevState.activeTab === 'home' && prevState.secondaryView === 'none';

      if (isReturningToHome && isDirectDetailSubscreen) {
        setIsReturningFromDetailToHome(true);
      } else {
        setIsReturningFromDetailToHome(false);
        // Bouton Retour : la page précédente retrouve EXACTEMENT sa position de défilement (et non le haut)
        if (isReturningToHome) {
          requestScrollRestore('home');
        } else {
          requestScrollRestore(prevState.secondaryView !== 'none' ? `sec_${prevState.secondaryView}` : prevState.activeTab);
        }
      }
    } else {
      if (secondaryView !== 'none') {
        const isDirectDetailSubscreen = !wasFromDrawer && (
          secondaryView === 'announcement' ||
          secondaryView === 'publications' ||
          secondaryView === 'updates' ||
          secondaryView === 'expired'
        );
        const isReturningToHome = activeTab === 'home';
        setSecondaryView('none');
        setCopilotInitialQuery(undefined);
        setNavStack([{ activeTab, secondaryView: 'none' }]);
        if (isReturningToHome && isDirectDetailSubscreen) {
          setIsReturningFromDetailToHome(true);
        } else {
          setIsReturningFromDetailToHome(false);
          requestScrollRestore(activeTab);
        }
      } else if (activeTab !== 'home') {
        setIsReturningFromDetailToHome(false);
        resetViewScrollPosition('home');
        setActiveTab('home');
        setNavStack([{ activeTab: 'home', secondaryView: 'none' }]);
      }
    }

    // If this page was opened from the lateral menu, immediately open the lateral menu upon return!
    if (wasFromDrawer) {
      setIsDrawerOpen(true);
    }

    refreshAppData();
    setSupportChatPrefix(undefined);
  };

  // « Mon trajet » : si un trajet est déjà en cours, on va directement sur la carte (itinéraire + bouton Arrêter)
  const openMyTrip = () => {
    let active = false;
    try { active = Boolean(ProtectedTripRepository.getActiveTrip()); } catch { /* pas de trajet */ }
    if (active) changeTab('map'); else changeView('trip-protection');
  };

  const changeView = (view: typeof secondaryView) => {
    if (view === 'sentinel') {
      changeTab('sentinel');
      return;
    }
    setIsReturningFromDetailToHome(false);
    setSlotViewOpen(null);
    resetViewScrollPosition(`sec_${view}`);
    resetPageScrollPosition(view);
    window.history.pushState({ view }, '');
    pushNavigation(activeTab, view, false);
  };

  // Invitation Sentinelle : le serveur vérifie au plus une fois par jour (et n'invite qu'une seule fois)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || isGuest) return;
    const day = new Date().toISOString().slice(0, 10);
    const k = `afrisos_sentinel_invite_check_${uid}`;
    try { if (localStorage.getItem(k) === day) return; localStorage.setItem(k, day); } catch { /* on vérifie quand même */ }
    SentinelInviteService.check().catch(() => {});
  }, [firebaseUser?.uid, isGuest]);

  // Liens « Conditions / Confidentialité » du pop-up de connexion
  useEffect(() => {
    const h = () => changeView('legal');
    window.addEventListener('afrisos:open-legal', h);
    return () => window.removeEventListener('afrisos:open-legal', h);
  });

  const openViewFromDrawer = (view: typeof secondaryView) => {
    setIsDrawerOpen(false);
    if (view === 'sentinel') {
      openTabFromDrawer('sentinel');
      return;
    }
    setIsReturningFromDetailToHome(false);
    setSlotViewOpen(null);
    // L'accueil garde sa position : au retour depuis la page ouverte par le menu, on le retrouve tel quel
    resetViewScrollPosition(`sec_${view}`);
    resetPageScrollPosition(view);
    window.history.pushState({ view, fromDrawer: true }, '');
    pushNavigation(activeTab, view, true);
  };

  const changeTab = (tab: MainTab) => {
    if (tab === 'report') {
      openReportModal();
      return;
    }
    setIsReturningFromDetailToHome(false);
    setSlotViewOpen(null);
    resetViewScrollPosition('home');
    resetViewScrollPosition(tab);
    window.history.pushState({ tab }, '');
    setNavStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.activeTab === tab && last.secondaryView === 'none') {
        return prev;
      }
      return [...prev, { activeTab: tab, secondaryView: 'none', fromDrawer: false }];
    });
    setSecondaryView('none');
    setActiveTab(tab);
    refreshAppData();
  };

  const openTabFromDrawer = (tab: MainTab) => {
    setIsDrawerOpen(false);
    if (tab === 'report') {
      openReportModal();
      return;
    }
    setIsReturningFromDetailToHome(false);
    setSlotViewOpen(null);
    resetViewScrollPosition('home');
    resetViewScrollPosition(tab);
    window.history.pushState({ tab, fromDrawer: true }, '');
    setNavStack((prev) => [
      ...prev,
      { activeTab: tab, secondaryView: 'none', fromDrawer: true }
    ]);
    setSecondaryView('none');
    setActiveTab(tab);
    refreshAppData();
  };

  const openMonetizationFromDrawer = () => {
    setIsDrawerOpen(false);
    window.history.pushState({ modal: 'monetization' }, '');
    monetizationFromDrawerRef.current = true;
    setIsMonetizationOpen(true);
  };

  useEffect(() => {
    const handlePopState = () => {
      if ((window as any).__afrisosSuppressPhotoViewerPop) {
        (window as any).__afrisosSuppressPhotoViewerPop = false;
        return;
      }
      const p = window.location.pathname.toLowerCase();
      setIsFounderRoute(window.location.pathname === '/The_Throne_Of_Sylvester_Founder');
      setIsVerifyPassRoute(window.location.pathname.startsWith('/verify-pass'));
      setIsSharedPositionRoute(window.location.pathname.startsWith('/position-partagee'));
      setIsAuthActionRoute(window.location.pathname.startsWith('/auth/action'));
      if (p === '/privacy' || p === '/privacy/' || p === '/confidentialite') {
        setPublicLegalRoute('privacy');
        return;
      }
      if (p === '/terms' || p === '/terms/' || p === '/conditions' || p === '/cgu') {
        setPublicLegalRoute('terms');
        return;
      }
      setPublicLegalRoute(null);
      navigateBack();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [navStack, isDrawerOpen, isSettingsOpen, isSOSOpen, sharedIncident, isMonetizationOpen, isFounderReportChoiceOpen, isReportOpen, isSovereignReportOpen, secondaryView, activeTab, publicLegalRoute]);

  // Support Deep-linking & Clic Notifications Système (Phase 13.1)
  useEffect(() => {
    // 1. Détection via chemin d'URL (/sentinel, /sentinelle, /sentinelles) ou paramètre (?route=... / ?tab=... / ?view=...)
    try {
      const path = window.location.pathname || '';
      if (/^\/(?:sentinel|sentinelle|sentinelles)(?:\/|$)/i.test(path)) {
        window.history.replaceState({}, '', '/');
        setActiveTab('sentinel');
        setSecondaryView('none');
      }

      // Partage depuis WhatsApp/SMS vers AfriSOS (PWA installée) : le texte arrive pré-rempli dans le Chasseur d'arnaque
      if (/^\/scam-share\/?$/i.test(path)) {
        const sp = new URLSearchParams(window.location.search);
        const shared = [sp.get('title'), sp.get('text'), sp.get('url')].filter(Boolean).join('\n').trim().slice(0, 2000);
        try { if (shared) sessionStorage.setItem('afrisos_scam_share', shared); } catch { /* ignoré */ }
        window.history.replaceState({}, '', '/');
        setSecondaryView('scam-report');
      }

      if (/^\/notifications\/?$/i.test(path)) {
        window.history.replaceState({}, '', '/?route=notifications');
      }
      const urlParams = new URLSearchParams(window.location.search);
      const targetRoute = (urlParams.get('route') || urlParams.get('notification') || urlParams.get('tab') || urlParams.get('view') || '').toLowerCase();
      if (targetRoute === 'notifications' && (urlParams.get('filter') || '').toLowerCase() === 'family') {
        try { sessionStorage.setItem('afrisos_inbox_filter', 'family'); } catch { /* ignoré */ }
      }
      if (targetRoute === 'notifications' && (urlParams.get('filter') || '').toLowerCase() === 'family') {
        try { sessionStorage.setItem('afrisos_inbox_filter', 'family'); } catch { /* ignoré */ }
      }
      if (targetRoute) {
        if (targetRoute === 'sentinel' || targetRoute === 'sentinelle' || targetRoute === 'sentinelles' || targetRoute.startsWith('sentinel')) {
          setActiveTab('sentinel');
          setSecondaryView('none');
        } else if (targetRoute === 'report' || targetRoute === 'signaler') {
          setActiveTab('report');
          setSecondaryView('none');
        } else if (targetRoute === 'privacy' || targetRoute === 'confidentialite') {
          setPublicLegalRoute('privacy');
        } else if (targetRoute === 'terms' || targetRoute === 'conditions' || targetRoute === 'cgu') {
          setPublicLegalRoute('terms');
        } else if (targetRoute === 'notifications') {
          setActiveTab('alerts');
          setSecondaryView('none');
        } else if (targetRoute === 'alerts') {
          setActiveTab('alerts');
          setSecondaryView('none');
        } else if (targetRoute === 'map') {
          setActiveTab('map');
          setSecondaryView('none');
        } else if (targetRoute === 'profile') {
          setActiveTab('profile');
          setSecondaryView('none');
        } else if (targetRoute === 'settings') {
          setSecondaryView('settings');
        } else if (targetRoute === 'support' || targetRoute === 'support-chat') {
          setSecondaryView('support-chat');
        } else if (targetRoute === 'founder_finance' || targetRoute === 'topup_request') {
          setFounderInitialTab('finance');
          setSecondaryView('founder');
        } else if (targetRoute === 'founder_support') {
          setFounderInitialTab('support');
          setSecondaryView('founder');
        } else if (targetRoute === 'founder_overview') {
          setFounderInitialTab('overview');
          setSecondaryView('founder');
        } else if (targetRoute === 'founder_security') {
          setFounderInitialTab('alerts');
          setSecondaryView('founder');
        } else if (targetRoute === 'sos_monitoring') {
          setFounderInitialTab('emergency');
          setSecondaryView('founder');
        } else if (targetRoute === 'wallet' || targetRoute === 'tokens' || targetRoute === 'jetons') {
          setSecondaryView('wallet');
        } else if (targetRoute === 'receipts' || targetRoute === 'mes-recus') {
          setOpenManageSubsOnOffers(true);
          setIsMonetizationOpen(true);
        } else if (targetRoute === 'missing-persons' || targetRoute === 'missing_persons') {
          const mid = urlParams.get('missingId');
          if (mid) setFocusedMissingId(mid);
          setSecondaryView('missing-persons');
        } else if (targetRoute === 'founder_partners') {
          setFounderInitialTab('services');
          setSecondaryView('founder');
        } else if (targetRoute === 'founder_missing') {
          try { const mid = urlParams.get('missingId'); if (mid) sessionStorage.setItem('afrisos_founder_missing_focus', mid); } catch { /* ignore */ }
          setFounderInitialTab('missing-persons');
          setSecondaryView('founder');
        } else if (targetRoute === 'founder_feedback' || targetRoute === 'founder-feedback') {
          const fbId = urlParams.get('feedbackId') || urlParams.get('id') || urlParams.get('suggestionId');
          routeToFounderFeedback(fbId);
        } else if (targetRoute === 'announcement') {
          const annId = urlParams.get('id');
          if (annId) {
            setSelectedAnnouncementId(annId);
            setSecondaryView('announcement');
          }
        } else if (targetRoute === 'publication' || targetRoute === 'publications') {
          const targetId = urlParams.get('targetId') || urlParams.get('id') || urlParams.get('publicationId') || urlParams.get('incidentId');
          const openCommentsParam = urlParams.get('openComments') === '1' || urlParams.get('openComments') === 'true';
          if (targetId) {
            setFocusedPublicationId(targetId);
          }
          if (openCommentsParam) {
            setAutoOpenComments(true);
          }
          setPublicationsInitialFilter('ALL');
          setSecondaryView('publications');
          try {
            if (window.history && window.history.replaceState) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          } catch (_) {}
        } else if (targetRoute === 'updates' || targetRoute === 'whats-new') {
          setSecondaryView('updates');
        } else if (targetRoute === 'copilot' || targetRoute === 'raphael') {
          setSecondaryView('copilot');
        }
      }
    } catch (e) {
      console.warn('[App] URL parse route warn:', e);
    }

    // 2. Écoute des messages postMessage envoyés par le Service Worker lors du clic
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      const handleSwMessage = (event: MessageEvent) => {
        if (event.data && event.data.type === 'NOTIFICATION_CLICK') {
          const route = event.data.route;
          const targetId = event.data.targetId || (event.data.data && (event.data.data.targetId || event.data.data.publicationId || event.data.data.incidentId));
          const openCommentsParam =
            event.data.openComments === '1' ||
            event.data.data?.openComments === '1' ||
            event.data.data?.openComments === true ||
            (typeof event.data.url === 'string' && event.data.url.includes('openComments=1'));
          if (route === 'publication' || route === 'publications') {
            if (targetId) {
              setFocusedPublicationId(targetId);
            }
            if (openCommentsParam) {
              setAutoOpenComments(true);
            }
            setPublicationsInitialFilter('ALL');
            setSecondaryView('publications');
          } else if (route === 'notifications') {
            if (typeof event.data.url === 'string' && event.data.url.includes('filter=family')) {
              try { sessionStorage.setItem('afrisos_inbox_filter', 'family'); } catch { /* ignoré */ }
            }
            setActiveTab('alerts');
            setSecondaryView('none');
          } else if (route === 'alerts') {
            setActiveTab('alerts');
            setSecondaryView('none');
          } else if (route === 'map') {
            setActiveTab('map');
            setSecondaryView('none');
          } else if (route === 'profile') {
            setActiveTab('profile');
            setSecondaryView('none');
          } else if (route === 'settings') {
            setSecondaryView('settings');
          } else if (route === 'support' || route === 'support-chat') {
            setSecondaryView('support-chat');
          } else if (route === 'founder_finance' || route === 'topup_request') {
            setFounderInitialTab('finance');
            setSecondaryView('founder');
          } else if (route === 'founder_support') {
            setFounderInitialTab('support');
            setSecondaryView('founder');
          } else if (route === 'founder_overview') {
            setFounderInitialTab('overview');
            setSecondaryView('founder');
          } else if (route === 'founder_security') {
            setFounderInitialTab('alerts');
            setSecondaryView('founder');
          } else if (route === 'sos_monitoring') {
            setFounderInitialTab('emergency');
            setSecondaryView('founder');
          } else if (route === 'wallet' || route === 'tokens' || route === 'jetons') {
            setSecondaryView('wallet');
          } else if (route === 'receipts' || route === 'mes-recus') {
            setOpenManageSubsOnOffers(true);
            setIsMonetizationOpen(true);
          } else if (route === 'missing-persons' || route === 'missing_persons') {
            const mid = event.data?.missingId || event.data?.data?.missingId;
            if (mid) setFocusedMissingId(String(mid));
            setSecondaryView('missing-persons');
          } else if (route === 'founder_partners') {
            setFounderInitialTab('services');
            setSecondaryView('founder');
          } else if (route === 'founder_missing') {
            try { const mid = event.data?.missingId || event.data?.data?.missingId || new URL(String(event.data?.url || ''), window.location.origin).searchParams.get('missingId'); if (mid) sessionStorage.setItem('afrisos_founder_missing_focus', String(mid)); } catch { /* ignore */ }
            setFounderInitialTab('missing-persons');
            setSecondaryView('founder');
          } else if (route === 'founder_feedback' || route === 'founder-feedback') {
            const fbId = event.data?.feedbackId || (event.data?.data && (event.data.data.feedbackId || event.data.data.suggestionId));
            routeToFounderFeedback(fbId || null);
          }
        }
      };

      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      };
    }
  }, []);

  const [founderInitialTab, setFounderInitialTab] = useState<FounderTab>('overview');
  const [founderTargetFeedbackId, setFounderTargetFeedbackId] = useState<string | null>(null);
  const [founderInitialDeploymentTab, setFounderInitialDeploymentTab] = useState<'preview' | 'modules' | 'countries' | 'fonts' | 'audit'>('preview');

  // Porte d'entrée du tableau Fondateur (énigmes + mot secret, vérifiés par le serveur)
  const [founderGateState, setFounderGateState] = useState<'idle' | 'checking' | 'locked' | 'trap' | 'pin' | 'open'>('idle');
  const [founderGateStatus, setFounderGateStatus] = useState<GateStatus | null>(null);
  const founderViewActive = Boolean(canEnterThrone && (isFounderRoute || secondaryView === 'founder'));
  const founderLockPromiseRef = React.useRef<Promise<void> | null>(null);
  const founderGateWasOpenRef = React.useRef<boolean>(false);
  const founderPinOnReturnRef = React.useRef<boolean>(false);
  const founderGateWasTrapRef = React.useRef<boolean>(false);
  useEffect(() => { founderGateWasOpenRef.current = founderGateState === 'open'; founderGateWasTrapRef.current = founderGateState === 'trap'; }, [founderGateState]);
  useEffect(() => {
    if (!founderViewActive) {
      // Le Fondateur quitte le tableau : la porte se referme, l'énigme sera redemandée à la prochaine entrée
      if (founderGateWasOpenRef.current) {
        // Plus de fermeture de la porte : la session reste ouverte (12 h, tant que l'application n'est pas fermée).
        // Au retour, seul le code Fondateur enregistré dans ce navigateur est demandé (pas d'énigme).
        founderGateWasOpenRef.current = false;
        founderPinOnReturnRef.current = true;
      } else if (founderGateWasTrapRef.current) {
        // Retour depuis le faux tableau : les énigmes réapparaissent
        founderGateWasTrapRef.current = false;
        founderLockPromiseRef.current = FounderGateService.lock(true);
      }
      setFounderGateState('idle');
      return;
    }
    let cancelled = false;
    setFounderGateState('checking');
    // Si le serveur ne répond pas en 8 s, on ne laisse pas l'écran noir : le Fondateur n'est jamais enfermé par une panne
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000));
    const afterLock = founderLockPromiseRef.current || Promise.resolve();
    Promise.race([afterLock.then(() => FounderGateService.status()), timeout]).then((st) => {
      if (cancelled) return;
      if (!st) { setFounderGateState('open'); return; }
      setFounderGateStatus(st);
      if (st.trapped && st.armed) setFounderGateState('trap');
      else if (st.setupOpen || (st.armed && !st.passed)) setFounderGateState('locked');
      else if (founderPinOnReturnRef.current && FounderSecurityService.hasFounderPasscode()) setFounderGateState('pin');
      else { founderPinOnReturnRef.current = false; setFounderGateState('open'); }
    });
    return () => { cancelled = true; };
  }, [founderViewActive]);

  // Retour dans l'application après une longue pause : si la session de la porte a expiré, l'énigme est redemandée
  useEffect(() => {
    if (!founderViewActive || founderGateState !== 'open') return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      FounderGateService.status().then((st) => {
        if (!st || !st.armed) return;
        if (st.trapped) { setFounderGateStatus(st); setFounderGateState('trap'); return; }
        if (!st.passed) { setFounderGateStatus(st); setFounderGateState('locked'); }
      });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [founderViewActive, founderGateState]);

  const openFounderDashboard = (initialTab: FounderTab = 'overview') => {
    if (!canEnterThrone) return;
    setFounderAppOnlyMode(false);
    setFounderInitialTab(initialTab);
    setFounderInitialDeploymentTab('preview');
    window.history.pushState({}, '', '/The_Throne_Of_Sylvester_Founder');
    setIsFounderRoute(true);
    pushNavigation(activeTab, 'founder', false);
  };

  const openFounderApp = () => {
    if (!canEnterThrone) return;
    setFounderAppOnlyMode(true);
    setFounderInitialTab('deployment');
    setFounderInitialDeploymentTab('preview');
    window.history.pushState({}, '', '/The_Throne_Of_Sylvester_Founder');
    setIsFounderRoute(true);
    pushNavigation(activeTab, 'founder', false);
  };

  const openFounderDashboardFromDrawer = () => {
    if (!isSuperFounder) return;
    setIsDrawerOpen(false);
    setFounderAppOnlyMode(false);
    setFounderInitialTab('overview');
    setFounderInitialDeploymentTab('preview');
    window.history.pushState({}, '', '/The_Throne_Of_Sylvester_Founder');
    setIsFounderRoute(true);
    pushNavigation(activeTab, 'founder', true);
  };

  // Adresse Fondateur : on ne quitte JAMAIS vers l'application des utilisateurs (retour, bouton arrière, lien…)
  // useLayoutEffect (et non useEffect) : la correction se fait AVANT que le navigateur peigne la frame,
  // pour éviter un flash d'une fraction de seconde de l'application des utilisateurs au clic sur « retour ».
  useLayoutEffect(() => {
    if (!isFounderHostKnown() || isFounderRoute) return;
    window.history.replaceState({}, '', '/The_Throne_Of_Sylvester_Founder');
    setIsFounderRoute(true);
  }, [isFounderRoute]);

  const closeFounderDashboard = () => {
    setIsFounderRoute(false);
    window.history.pushState({}, '', '/');
    setFounderInitialTab('overview');
    navigateBack();
  };

  const hasMountedThemeRef = React.useRef(false);
  const hasMountedTypoRef = React.useRef(false);
  const isRestoringCloudSettingsRef = React.useRef(false);

  useEffect(() => {
    const handleCloudRestored = (e: any) => {
      const d = e?.detail;
      if (!d) return;
      isRestoringCloudSettingsRef.current = true;
      if (d.theme) {
        applyThemeSynchronously(d.theme, false);
        setTheme(d.theme);
      }
      if (d.fontFamily) setFontFamily(d.fontFamily);
      if (d.textSize) setTextSize(d.textSize);
      if (d.navBarPosition === 'top' || d.navBarPosition === 'bottom') {
        setNavBarPosition(d.navBarPosition);
      }
      setTimeout(() => {
        isRestoringCloudSettingsRef.current = false;
      }, 0);
    };
    window.addEventListener('afrisos_cloud_settings_restored', handleCloudRestored as EventListener);
    return () => window.removeEventListener('afrisos_cloud_settings_restored', handleCloudRestored as EventListener);
  }, []);

  // Sync theme class on HTML element with standard anti-flash technique
  useEffect(() => {
    if (isFounderRoute || window.location.pathname === '/The_Throne_Of_Sylvester_Founder') {
      return; // Do not overwrite Founder Sovereign theme with citizen theme!
    }

    applyThemeSynchronously(theme, hasMountedThemeRef.current && !isRestoringCloudSettingsRef.current);
    if (!hasMountedThemeRef.current) {
      hasMountedThemeRef.current = true;
    }

    if (theme === 'system' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyThemeSynchronously('system', false);
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [theme]);

  // Garde l'état de l'application aligné quand la taille du texte ou la police est changée ailleurs
  // (ex. Paramètres du Fondateur) : évite qu'une ancienne valeur soit ré-enregistrée par-dessus.
  useEffect(() => {
    const onSize = (e: any) => { const v = e?.detail; if (v === 'compact' || v === 'standard' || v === 'grand') setTextSize(v); };
    const onFont = (e: any) => { const v = e?.detail; if (typeof v === 'string' && v) setFontFamily(v as any); };
    window.addEventListener('afrisos_text_size_updated', onSize);
    window.addEventListener('afrisos_font_family_updated', onFont);
    return () => {
      window.removeEventListener('afrisos_text_size_updated', onSize);
      window.removeEventListener('afrisos_font_family_updated', onFont);
    };
  }, []);

  // Sync typography & sizing class on HTML element
  useEffect(() => {
    const root = document.documentElement;

    // 1. Text Sizing class
    root.classList.remove('text-size-compact', 'text-size-standard', 'text-size-grand');
    root.classList.add(`text-size-${textSize}`);

    // 2. Font Family class
    Array.from(root.classList).forEach((cls) => {
      if (cls.startsWith('font-family-')) {
        root.classList.remove(cls);
      }
    });
    root.classList.add(`font-family-${fontFamily}`);

    if (hasMountedTypoRef.current && !isRestoringCloudSettingsRef.current) {
      saveTextSize(textSize);
      saveFontFamily(fontFamily);
    } else {
      hasMountedTypoRef.current = true;
    }
  }, [textSize, fontFamily]);

  // Load initial data & PWA handlers
  useEffect(() => {
    // Load incidents & subscribe to live updates (local & Firestore)
    refreshAppData();
    const unsubscribeIncidents = IncidentRepository.subscribe(() => {
      refreshAppData();
    });
    const unsubscribeAlerts = AlertRepository.subscribeToAlerts(() => {
      refreshAppData();
    });

    const handleVotesRestored = () => {
      refreshAppData();
    };
    window.addEventListener('afrisos_votes_restored', handleVotesRestored);

    // Register SW
    registerServiceWorker();

    // Écrans lourds préparés un par un en arrière-plan (jamais si économie de données / réseau très lent)
    startIdlePrefetch([
      () => import('./components/Views/PublicationsView'),
      () => import('./components/Views/MapView'),
      () => import('./components/Views/NotificationsView'),
      () => import('./components/Views/ReportView'),
      () => import('./components/Views/ProfileView'),
      () => import('./components/Views/ServicesView'),
      () => import('./components/Views/SettingsView'),
      () => import('./components/Views/TripProtectionView'),
    ]);

    const runDeployCheck = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const newDeploy = await checkForNewDeploy();
      if (newDeploy) {
        setUpdateAvailable(newDeploy);
      }
    };

    const handlePwaUpdate = () => {
      runDeployCheck();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        runDeployCheck();
      }
    };

    const startupTimer = setTimeout(runDeployCheck, 5000);
    const periodicTimer = setInterval(runDeployCheck, 10 * 60 * 1000);

    window.addEventListener('pwa-update-available', handlePwaUpdate);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Lecture seule de publicConfig/appVersion pour l'affichage du numéro en cache uniquement (ne déclenche jamais le bandeau)
    const unsubPublicVersion = AppVersionService.subscribePublicAppVersion(() => {});

    // PWA install prompt handler for Android Chrome
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    if ((window as any).deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).deferredPWAInstallPrompt);
    }
    const handleCaptured = () => setDeferredPrompt((window as any).deferredPWAInstallPrompt);

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      (window as any).deferredPWAInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa-prompt-captured', handleCaptured);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      clearTimeout(startupTimer);
      clearInterval(periodicTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-captured', handleCaptured);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-update-available', handlePwaUpdate);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubPublicVersion();
      window.removeEventListener('afrisos_votes_restored', handleVotesRestored);
      unsubscribeIncidents();
      unsubscribeAlerts();
    };
  }, [firebaseUser?.uid]);

  // Adresse Fondateur : après Google, code personnel masqué, AVANT les énigmes
  if (isFounderHostKnown() && founderViewActive && !FounderSecurityService.isSession2FAAuthenticated()) {
    return (
      <>
        <FounderHostPasscodeGate onOk={() => setHostCodeTick((t) => t + 1)} onSignOut={() => signOutUser()} />
        <SignOutConfirmationModal />
      </>
    );
  }

  // PORTE FONDATEUR : tant que l'énigme n'est pas passée, aucun écran du tableau n'est affiché
  if (founderViewActive && founderGateState !== 'open') {
    if (founderGateState === 'locked' && founderGateStatus) {
      return (
        <FounderRiddleGate
          status={founderGateStatus}
          onPassed={() => setFounderGateState('open')}
          onTrap={() => setFounderGateState('trap')}
          onBack={closeFounderDashboard}
        />
      );
    }
    if (founderGateState === 'trap') {
      return <FounderTrapView onBack={closeFounderDashboard} />;
    }
    if (founderGateState === 'pin') {
      return (
        <FounderReentryLock
          onUnlocked={() => { founderPinOnReturnRef.current = false; setFounderGateState('open'); }}
          onBack={closeFounderDashboard}
        />
      );
    }
    return <div className="fixed inset-0 z-[500] bg-[#0B0B10]" />;
  }

  // EXCLUSIVE RENDERING FOR FOUNDER STANDALONE PAGE (MOBILE ONLY)
  if (isFounderRoute && (!isDesktop || isFounderHostKnown()) && !(isFounderHostKnown() && !isSuperFounder)) {
    return (
      <>
      <FounderStandalonePage 
        onBack={closeFounderDashboard}
        initialTab={founderInitialTab}
        initialDeploymentTab={founderInitialDeploymentTab}
        targetFeedbackId={founderTargetFeedbackId}
        skipAnimation={false}
        appOnly={founderAppOnlyMode}
        skipLocalPasscode={isFounderHostKnown() && isSuperFounder}
      />
      {/* La confirmation de déconnexion doit exister aussi sur la page Fondateur (sinon le bouton ne fait rien) */}
      <SignOutConfirmationModal />
      </>
    );
  }

  // Handle Voting (Require Auth for guest)
  const handleVoteIncident = async (incidentId: string, voteType: 'confirm' | 'contest') => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connectez-vous avec Google pour confirmer ou contester des incidents et cumuler du score de confiance.');
      return;
    }

    if (!assertEmailVerifiedForAction({ user: user || firebaseUser })) {
      return;
    }

    // MISE À JOUR OPTIMISTE LOCALE ET IMMUABLE (sans clignotement)
    const originalIncidents = [...incidents];
    const votes = getPersonalVotes(firebaseUser.uid);
    const currentVote = votes[incidentId] || null;
    let newUserVote: 'confirm' | 'contest' | null = voteType;

    const optimisticIncidents = incidents.map(inc => {
      if (inc.id !== incidentId) return inc;
      let confirmerIds = [...(inc.confirmerIds || [])];
      let contesterIds = [...(inc.contesterIds || [])];
      const hasExplicitVoterLists = Array.isArray(inc.confirmerIds) || Array.isArray(inc.contesterIds) || (inc.confirmationsCount === 0 && inc.contestationsCount === 0);
      const effectiveCurrentVote: 'confirm' | 'contest' | null = confirmerIds.includes(firebaseUser.uid)
        ? 'confirm'
        : contesterIds.includes(firebaseUser.uid)
          ? 'contest'
          : (hasExplicitVoterLists ? null : currentVote);

      let newConfirms = inc.confirmationsCount;
      let newContests = inc.contestationsCount;
      if (effectiveCurrentVote === voteType) {
        newUserVote = null;
        if (voteType === 'confirm') {
          confirmerIds = confirmerIds.filter(id => id !== firebaseUser.uid);
          newConfirms = hasExplicitVoterLists ? confirmerIds.length : Math.max(0, newConfirms - 1);
        } else {
          contesterIds = contesterIds.filter(id => id !== firebaseUser.uid);
          newContests = hasExplicitVoterLists ? contesterIds.length : Math.max(0, newContests - 1);
        }
      } else {
        newUserVote = voteType;
        if (effectiveCurrentVote === 'confirm') {
          confirmerIds = confirmerIds.filter(id => id !== firebaseUser.uid);
          newConfirms = hasExplicitVoterLists ? confirmerIds.length : Math.max(0, newConfirms - 1);
        }
        if (effectiveCurrentVote === 'contest') {
          contesterIds = contesterIds.filter(id => id !== firebaseUser.uid);
          newContests = hasExplicitVoterLists ? contesterIds.length : Math.max(0, newContests - 1);
        }
        if (voteType === 'confirm') {
          if (!confirmerIds.includes(firebaseUser.uid)) confirmerIds.push(firebaseUser.uid);
          newConfirms = hasExplicitVoterLists ? confirmerIds.length : newConfirms + 1;
        } else {
          if (!contesterIds.includes(firebaseUser.uid)) contesterIds.push(firebaseUser.uid);
          newContests = hasExplicitVoterLists ? contesterIds.length : newContests + 1;
        }
      }
      return {
        ...inc,
        confirmationsCount: newConfirms,
        contestationsCount: newContests,
        confirmerIds,
        contesterIds,
        userVoted: newUserVote
      };
    });
    setIncidents(optimisticIncidents);

    try {
      const res = await voteIncident(incidentId, voteType, firebaseUser.uid);
      if (res && res.pointsEarned === 0 && (!res.incidents || res.incidents.length === 0)) {
        setIncidents(originalIncidents);
        return;
      }
      setIncidents(res.incidents);
      const notifs = getStoredNotifications();
      setUnreadNotifsCount(notifs.filter(n => !n.read).length);
      return res;
    } catch (err: any) {
      // ANNULATION de la mise à jour optimiste en cas d'échec
      setIncidents(originalIncidents);
      
      // On ajoute une notification système non intrusive pour l'utilisateur
      NotificationRepository.add({
        title: "⚠️ Échec de l'enregistrement",
        message: "Le vote n'a pas pu être enregistré, réessayez.",
        type: 'system',
        incidentId
      });
    }
  };

  // Toggle Theme with standard anti-flash technique
  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    applyThemeSynchronously(nextTheme);
    setTheme(nextTheme);
  };

  const handleSelectTheme = (mode: ThemeMode) => {
    applyThemeSynchronously(mode, true);
    setTheme(mode);
  };

  const handleSelectTextSize = (size: TextSize) => {
    setTextSize(size);
    saveTextSize(size);
  };

  const handleSelectFontFamily = (font: FontFamily) => {
    setFontFamily(font);
    saveFontFamily(font);
  };

  // PWA Install action
  const handleInstallPwa = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then((choice: any) => {
        if (choice?.outcome === 'accepted') {
          markPwaInstalledPermanently();
        } else {
          dismissPwaInstallPermanently();
        }
        setDeferredPrompt(null);
      });
    }
  };

  const handleSharePublication = async (pub: CitizenPublication) => {
    const shareText = `[AfriSOS] Témoignage de ${pub.authorName} à ${pub.location?.city || selectedCity.name} : "${pub.caption}"`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'AfriSOS Vigilance',
          text: shareText,
          url: window.location.href
        });
        showToast('Lien partagé.');
      } catch (err) {}
    } else {
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('Texte copié.');
      } catch {
        showToast('Partage indisponible.');
      }
    }
  };

  const handleDeletePublication = async (pubId: string) => {
    const res = await PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée');
      refreshAppData();
    } else {
      showToast(res.error || 'Suppression refusée');
    }
  };

  const handleEditPublication = (pub: CitizenPublication) => {
    showToast('L\'édition des publications arrive bientôt.');
  };

  // Route publique /s/:shareId (et /position-partagee/:shareId) accessible immédiatement sans connexion ni écran de démarrage
  if (isSharedPositionRoute) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--afri-bg)]">
        <ModuleStatusGuard
          moduleId="shared_position"
          onBack={() => {
            window.history.pushState({}, '', '/');
            setIsSharedPositionRoute(false);
            refreshAppData();
          }}
          onGoHome={() => {
            window.history.pushState({}, '', '/');
            setIsSharedPositionRoute(false);
            refreshAppData();
          }}
        >
          <SharedPositionView
            onBackToApp={() => {
              window.history.pushState({}, '', '/');
              setIsSharedPositionRoute(false);
              refreshAppData();
            }}
          />
        </ModuleStatusGuard>
      </div>
    );
  }

  // Route publique légère /auth/action pour le traitement des liens d'e-mail Firebase Auth
  if (isAuthActionRoute) {
    return (
      <AuthActionView
        onGoHome={() => {
          window.history.pushState({}, '', '/');
          setIsAuthActionRoute(false);
          refreshAppData();
        }}
        onOpenAuthModal={() => {
          window.history.pushState({}, '', '/');
          setIsAuthActionRoute(false);
          triggerAuthRequiredModal();
        }}
      />
    );
  }

  // Route publique légère /c/:jeton pour l'acceptation, le refus ou le retrait d'un contact de confiance AfriSOS
  if (trustedContactInviteToken) {
    return <TrustedContactConfirmPublicView token={trustedContactInviteToken} />;
  }

  // Routes publiques légales /privacy et /terms accessibles immédiatement sans connexion ni écran de démarrage
  if (publicLegalRoute) {
    return (
      <div className="fixed inset-0 z-50 bg-[#FBF9F4] dark:bg-[#050505] overflow-y-auto">
        <LegalTextView
          initialTab={publicLegalRoute}
          onTabChange={(tab) => {
            setPublicLegalRoute(tab);
            const targetPath = tab === 'privacy' ? '/privacy' : '/terms';
            if (window.location.pathname !== targetPath) {
              window.history.replaceState({}, '', targetPath);
            }
          }}
          onBack={() => {
            window.history.pushState({}, '', '/');
            setPublicLegalRoute(null);
          }}
        />
      </div>
    );
  }

  // Écran d'accueil de marque synchronisé : attend l'authentification ET le registre des modules
  // Adresse Fondateur : écran d'ouverture totalement différent de celui des utilisateurs (jamais le bouclier/skyline citoyen).
  if (!splashDone) {
    const onFounderAddress =
      isFounderHostKnown() || window.location.pathname === '/The_Throne_Of_Sylvester_Founder';
    if (onFounderAddress) {
      return <FounderSplashScreen ready={isAppBootReady} onDone={() => setSplashDone(true)} />;
    }
    return <SplashScreen ready={isAppBootReady} onDone={() => setSplashDone(true)} />;
  }

  // Adresse Fondateur : si ce n'est pas le Fondateur, un seul écran de connexion, jamais l'application des utilisateurs
  if (isFounderHostKnown() && !isSuperFounder) {
    return (
      <>
        <FounderHostLock
          signedIn={Boolean(firebaseUser) && !isGuest}
          onSignIn={signInWithGoogle}
          onSignOut={() => signOutUser()}
        />
        <SignOutConfirmationModal />
      </>
    );
  }
  if (isFounderHostKnown() && isSuperFounder && !isFounderRoute) {
    return <div className="fixed inset-0 z-[500] bg-[#0B0B10]" />;
  }

  // Page favorite = onglet (ex. Profil) : on garde l'en-tête de l'application ; sinon vue secondaire
  // Sentinelles n'est plus dans la barre du bas : ouverte depuis le menu, elle est une page comme les autres (en-tête + retour)
  const sentinelAsPage = activeTab === 'sentinel' && secondaryView === 'none' && barSlot !== 'sentinel';
  // Ouvre la page favorite (barre du haut ET barre du bas)
  const openNavSlot = (target: string) => {
          if (target.startsWith('tab:')) {
            const t = target.slice(4) as MainTab;
            changeTab(t);
            if (t !== 'sentinel') {
              setNavStack((prev) => prev.map((e, i) => (i === prev.length - 1 ? { ...e, slotView: target } : e)));
              setSlotViewOpen(target);
            }
            return;
          }
          if (target === 'offers') { window.history.pushState({ modal: 'monetization' }, ''); setIsMonetizationOpen(true); return; }
          changeView(target as typeof secondaryView);
          // On retient sur l'entrée de navigation que cette page vient de la barre du bas (utile au bouton Retour)
          setNavStack((prev) => prev.map((e, i) => (i === prev.length - 1 ? { ...e, slotView: target } : e)));
          setSlotViewOpen(target);
  };

  const slotEmbedded = slotViewOpen !== null && (
    slotViewOpen.startsWith('tab:')
      ? secondaryView === 'none' && activeTab === slotViewOpen.slice(4)
      : secondaryView === slotViewOpen
  );
  // Ouvre une page choisie par la personne (Actions rapides) : onglet, fenêtre des offres ou vue secondaire
  const openChosenPage = (target: string) => {
    if (target.startsWith('tab:')) { changeTab(target.slice(4) as MainTab); return; }
    if (target === 'offers') { window.history.pushState({ modal: 'monetization' }, ''); setIsMonetizationOpen(true); return; }
    changeView(target as typeof secondaryView);
  };
  const isHomeDisplayedAndReady = splashDone && isAppBootReady && activeTab === 'home' && secondaryView === 'none';

  // Maintenance (immédiate ou programmée) : verrouille tous les utilisateurs sauf le Fondateur
  if (isMaintenanceActive(systemConfig, Math.max(maintNow, Date.now())) && !isSuperFounder) {
    return (
      <>
        <MaintenanceScreen
          message={/maintenance souveraine/i.test(systemConfig.maintenanceMessage || '') ? '' : systemConfig.maintenanceMessage}
          startAt={systemConfig.maintenanceStartAt}
          endAt={systemConfig.maintenanceEndAt}
          now={maintNow}
          onSOS={() => setIsSOSOpen(true)}
          onSovereignLogin={!firebaseUser ? () => triggerAuthRequiredModal("Connexion Fondateur") : undefined}
        />
        {isSOSOpen && (
          <SOSModal isOpen={isSOSOpen} onClose={() => setIsSOSOpen(false)} selectedCity={selectedCity} />
        )}
      </>
    );
  }

  // Check if current user is an active Sentinel
  let isSentinel = false;
  try {
    const citizenTestStateRaw = localStorage.getItem('afrisos_founder_citizen_test_mode_v1');
    const citizenTestState = citizenTestStateRaw ? JSON.parse(citizenTestStateRaw) : { active: false, formSent: false };
    const isSentinelActive = user.isOfficialNeighborhoodSentinelle || 
                             user.role === 'SENTINEL' || 
                             user.role === 'SENIOR_SENTINEL' || 
                             user.role === 'LEAD_SENTINEL';
    isSentinel = citizenTestState.active ? citizenTestState.formSent : isSentinelActive;
  } catch {}

  // Fond d'écran équipé (boutique de style) : seulement si le module est visible, jamais pour un invité.
  const equippedWallpaperScene = (!isGuest && isSuperFounder)
    ? getStyleItem((user as any)?.styleWallpaper)?.value
    : undefined;
  const wallpaperBackdrop = equippedWallpaperScene ? <AppWallpaper sceneKey={equippedWallpaperScene} /> : undefined;

  const showMainHeader = Boolean(
    !isFounderActiveInPc &&
    !sentinelAsPage &&
    (slotEmbedded || (secondaryView === 'none' || secondaryView === 'sentinel') && (
      activeTab === 'home' ||
      activeTab === 'map' ||
      activeTab === 'sentinel' ||
      activeTab === 'alerts' ||
      secondaryView === 'sentinel'
    ))
  );

  return (
    <div
      data-testid="app-root-frame"
      className="h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh w-full transition-colors font-sans bg-[#030303] light:bg-[#ECE8DF] text-[var(--afri-text)] flex flex-col items-center justify-start overflow-hidden relative"
    >
      
      {/* Bandeau Global d'Information (Temps réel) */}
      {systemConfig?.globalBanner?.active && systemConfig.globalBanner.text && (
        <div className="w-full bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 text-black py-2.5 px-4 text-xs font-black flex items-center justify-center gap-2 shrink-0 animate-in slide-in-from-top duration-300 shadow-md">
          <span className="w-2 h-2 rounded-full bg-black animate-ping shrink-0" />
          <span className="text-center font-extrabold tracking-wide uppercase select-none">{systemConfig.globalBanner.text}</span>
        </div>
      )}

      {/* Bandeau discret non bloquant pour les e-mails non vérifiés */}
      <UnverifiedEmailBanner />

      {/* « Tu as un code de parrainage ? » : une seule fois, sur l'accueil, seulement si le module est visible */}
      <ReferralWelcomePrompt
        userId={!isGuest ? (user as any)?.id || (user as any)?.uid || firebaseUser?.uid : null}
        moduleVisible={isModuleCitizenVisible('referral_share') || isModuleCitizenVisible('referral')}
        onHome={activeTab === 'home' && secondaryView === 'none'}
        onToast={showToast}
      />
      
      {/* TOAST GLOBAL */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[9999] px-4 py-2 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/60 text-[#171513] dark:text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-3">
          <span>{toastMessage}</span>
        </div>
      )}
      
      {/* PWA DIAGNOSTIC VIEW ROUTE */}
      {window.location.pathname === '/pwa-diagnostic' && isSuperFounder && (
        <PwaDiagnosticView onBack={() => {
          window.location.href = '/';
        }} />
      )}

      {/* SHARED POSITION VIEW ROUTE (/position-partagee/{shareId}) */}
      {isSharedPositionRoute && (
        <div className="fixed inset-0 z-50 bg-[var(--afri-bg)]">
          <ModuleStatusGuard 
            moduleId="shared_position" 
            onBack={() => {
              window.history.pushState({}, '', '/');
              setIsSharedPositionRoute(false);
              refreshAppData();
            }} 
            onGoHome={() => {
              window.history.pushState({}, '', '/');
              setIsSharedPositionRoute(false);
              refreshAppData();
            }}
          >
            <SharedPositionView onBackToApp={() => {
              window.history.pushState({}, '', '/');
              setIsSharedPositionRoute(false);
              refreshAppData();
            }} />
          </ModuleStatusGuard>
        </div>
      )}

      {/* SENTINEL PASS VERIFICATION ROUTE (/verify-pass/{userId}) */}
      {isVerifyPassRoute && (
        <div className="fixed inset-0 z-50 bg-[#0A0A0A] overflow-y-auto">
          <ModuleStatusGuard
            moduleId="sentinel"
            onBack={() => {
              window.history.pushState({}, '', '/');
              setIsVerifyPassRoute(false);
              refreshAppData();
            }}
            onGoHome={() => {
              window.history.pushState({}, '', '/');
              setIsVerifyPassRoute(false);
              refreshAppData();
            }}
          >
            <SentinelPassVerificationView 
              onBack={() => {
                window.history.pushState({}, '', '/');
                setIsVerifyPassRoute(false);
                refreshAppData();
              }}
            />
          </ModuleStatusGuard>
        </div>
      )}

      {/* Onboarding Screen (Welcome + Choice: Google vs Guest) */}
      <OnboardingScreen
        onOpenLegalTexts={(tab = 'privacy') => {
          setLegalInitialTab(tab);
          window.history.pushState({ publicLegal: tab }, '', tab === 'privacy' ? '/privacy' : '/terms');
          setPublicLegalRoute(tab);
        }}
      />

      {/* Auth Required Modal Popup */}
      <AuthRequiredModal />
      <AccountNoticeOverlay onContact={() => changeView('help')} />

      {/* Sign Out Confirmation Modal Popup */}
      <SignOutConfirmationModal />

      {/* Offline Status Indicator */}
      <OfflineBanner />

      {/* PWA Direct Installation Banner */}
      <PwaInstallBanner 
        deferredPrompt={deferredPrompt} 
        onInstall={handleInstallPwa}
        isReady={isHomeDisplayedAndReady}
      />

      {/* PWA Version Update Banner */}
      {updateAvailable && (
        <VersionUpdateBanner
          versionData={updateAvailable}
          onApplyUpdate={applyVersionUpdate}
          onDismiss={() => {
            dismissCommitUpdate(updateAvailable.commit);
            setUpdateAvailable(null);
          }}
        />
      )}

      {/* FULL SCREEN SUPER FOUNDER DASHBOARD ("LE TRÔNE") - MOBILE SEULEMENT */}
      {(isFounderRoute || secondaryView === 'founder') && !isDesktop && (
        <div className="fixed inset-0 z-50 bg-[#050505] text-white light:bg-[#FFFFFF] light:text-[#000000] overflow-hidden animate-in fade-in duration-300">
          <ErrorBoundary fallbackTitle="Espace Fondateur (Le Trône)">
            <SuperFounderDashboardView 
              onBack={closeFounderDashboard}
              initialTab={founderInitialTab}
              initialDeploymentTab={founderInitialDeploymentTab}
              targetFeedbackId={founderTargetFeedbackId}
              skipAnimation={false}
              appOnly={founderAppOnlyMode}
            />
          </ErrorBoundary>
        </div>
      )}

      {/* MÉCANISME COMMUN UNIQUE DE CHOIX DE SIGNALEMENT (FONDATEUR UNIQUEMENT) */}
      <FounderReportChoiceMenu
        isOpen={isFounderReportChoiceOpen}
        isSuperFounder={isSovereignFounder && founderModeActive}
        sovereignSignalEnabled={isSovereignSignalEnabled}
        onClose={() => setIsFounderReportChoiceOpen(false)}
        onSelectIncidentReport={() => openReportNormalModal(reportInitialDescription)}
        onSelectSovereignSignal={openSovereignReport}
        onDisableSovereignSignal={() => {
          updateSystemConfig({ sovereignSignalEnabled: false });
          showToast('Signal souverain désactivé sur « Signaler » (réactivable au Centre Fondateur).');
        }}
        mode="modal"
      />

      {/* SOVEREIGN REPORT MODAL (FONDATEUR UNIQUEMENT) */}
      {isSovereignFounder && isSovereignReportOpen && (
        <div data-desktop-overlay="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-md">
          <div className="w-full max-w-2xl h-full sm:h-[90vh] bg-[#FAF7F0] dark:bg-[#050505] rounded-3xl overflow-hidden shadow-2xl relative">
            <button 
              onClick={() => setIsSovereignReportOpen(false)}
              className="absolute top-4 right-4 z-[70] p-3 rounded-full bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 transition-colors"
              style={{ width: 44, height: 44 }}
            >
              <X className="w-6 h-6 text-gray-500 dark:text-gray-400" />
            </button>
            <SovereignReportView 
              selectedCity={selectedCity}
              onSuccess={() => { setIsSovereignReportOpen(false); refreshAppData(); }}
              onClose={() => setIsSovereignReportOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Contrôle centralisé de la visibilité du Header principal AfriSOS :
          Visible UNIQUEMENT sur les 4 destinations principales :
          1. Accueil ('home')
          2. Carte ('map')
          3. Sentinelles ('sentinel' — les 4 états)
          4. Notifications / Alertes ('alerts')
          Masqué sur Signaler ('report'), Profil ('profile'), et toutes les vues secondaires. */}
      <AndroidPageLayout
        wideContent={isFounderActiveInPc}
        // PC : un clic dans le menu latéral ferme l'Abonnement / les Paramètres ouverts par-dessus, pour aller directement à la page cliquée.
        onSidebarInteract={() => {
          setIsMonetizationOpen(false);
          setIsSettingsOpen(false);
          monetizationFromDrawerRef.current = false;
        }}
        backdrop={wallpaperBackdrop}
        sidebar={
          isFounderActiveInPc || isFounderRoute || secondaryView === 'founder' ? undefined : (
            <DesktopSidebar
              activeTab={activeTab}
              secondaryView={secondaryView}
              selectedCity={selectedCity}
              onOpenCityMenu={() => setIsZoneModalOpen(true)}
              onNavigateTab={(tab) => {
                if (secondaryView !== 'none') setSecondaryView('none');
                changeTab(tab);
              }}
              onNavigateSecondary={(view) => {
                changeView(view as any);
              }}
              unreadNotifsCount={unreadNotifsCount}
              onOpenReport={() => {
                if (secondaryView !== 'none') setSecondaryView('none');
                changeTab('report');
              }}
              onOpenProfile={() => {
                if (secondaryView !== 'none') setSecondaryView('none');
                changeTab('profile');
              }}
              onOpenMap={() => changeTab('map')}
              onOpenWallet={() => changeView('wallet')}
              onOpenMonetization={() => {
                window.history.pushState({ modal: 'monetization' }, '');
                setIsMonetizationOpen(true);
              }}
              onOpenPro={() => changeView('pro')}
              onOpenSentinelHub={() => changeView('sentinel')}
              onOpenIntelligence={() => changeView('intelligence')}
              onOpenCommunications={() => changeView('communications')}
              onOpenExplore={() => changeView('explore')}
              onOpenPublications={() => changeView('publications')}
              onOpenTripProtection={openMyTrip}
              onOpenFamily={() => changeView('family')}
              onOpenServices={() => changeView('services')}
              onOpenMissingPersons={() => changeView('missing-persons')}
              onOpenLostFound={() => changeView('lost-found')}
              onOpenCopilot={() => changeView('copilot')}
              onOpenSettings={() => changeView('settings')}
              onOpenHelp={() => changeView('help')}
              onOpenSupportChat={() => changeView('support-chat')}
              onOpenPwaDiagnostic={() => {
                window.location.href = '/pwa-diagnostic';
              }}
              onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
              isSuperFounder={isSuperFounder}
              onOpenScamReport={() => changeView('scam-report')}
              isScamHunterActive={isScamHunterActive}
              currentUser={user}
            />
          )
        }
        rightPanel={
          isFounderActiveInPc ? undefined : (
            <DesktopRightPanel
              alerts={alerts}
              incidents={incidents}
              selectedCity={selectedCity}
              mapInCenter={activeTab === 'map' && secondaryView === 'none'}
              mapSlot={(isModuleCitizenVisible('map') || isSuperFounder) ? (
                <ErrorBoundary fallbackTitle="Carte">
                  <MapView
                    incidents={incidents}
                    selectedCity={selectedCity}
                    user={user}
                    focusedLocation={focusedMapLocation}
                    focusedPublicationId={focusedPublicationId}
                    onVoteIncident={handleVoteIncident}
                    onShareIncident={(incident) => {
                      window.history.pushState({ modal: 'share' }, '');
                      setSharedIncident(incident);
                    }}
                    onOpenReport={openReportModal}
                    onOpenPublication={handleOpenPublicationFromMap}
                    onClearFocusedLocation={() => {
                      setFocusedMapLocation(null);
                      setFocusedPublicationId(null);
                    }}
                    isActive={true}
                    onOpenMyTrip={() => changeView('trip-protection')}
                    isReportOpen={Boolean(isReportOpen || isFounderReportChoiceOpen || isSovereignReportOpen)}
                  />
                </ErrorBoundary>
              ) : undefined}
              onOpenMap={() => {
                if (secondaryView !== 'none') setSecondaryView('none');
                changeTab('map');
              }}
              onOpenSOS={() => {
                setIsSOSOpen(true);
              }}
              onSelectIncident={(incident) => {
                if (incident.location) {
                  setFocusedMapLocation(incident.location);
                  if (secondaryView !== 'none') setSecondaryView('none');
                  changeTab('map');
                }
              }}
            />
          )
        }
        header={
          showMainHeader ? (
          <>
            <Header
              selectedCity={selectedCity}
              onCityChange={handleCityChange}
              onOpenCityMenu={() => setIsZoneModalOpen(true)}
              criticalAlertsCount={headerCriticalAlertsCount}
              activeAlertsCount={headerActiveAlertsCount}
              unreadNotifsCount={unreadNotifsCount}
              onOpenInbox={() => changeTab('alerts')}
              onOpenCopilot={() => {
                changeView('copilot');
              }}
              onOpenSentinelHub={() => changeView('sentinel')}
              onOpenIntelligence={() => changeView('intelligence')}
              onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
              onOpenFounderApp={canEnterThrone ? openFounderApp : undefined}
              onOpenAudioStudio={canEnterThrone ? () => openFounderDashboard('audio-studio') : undefined}
              isSuperFounder={isSuperFounder}
              onOpenSettings={() => {
                changeView('settings');
              }}
              onOpenProfile={() => changeTab('profile')}
              onOpenDrawer={openDrawer}
              onGoHome={() => {
                setSecondaryView('none');
                changeTab('home');
              }}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              deferredPrompt={deferredPrompt}
              onInstallPwa={handleInstallPwa}
              showReportSquareButton={navBarPosition === 'top'}
              onOpenReport={() => {
                if (secondaryView === 'sentinel') setSecondaryView('none');
                triggerReportEntry();
              }}
              onOpenFounderTerritory={() => {
                setSecondaryView('founder');
              }}
            />
            {navBarPosition === 'top' && (
              <TopTabBar
                slotActive={slotEmbedded}
                onOpenNavSlot={openNavSlot}
                activeTab={slotEmbedded || secondaryView === 'sentinel' ? 'sentinel' : activeTab}
                onTabChange={(tab) => {
                  if (secondaryView === 'sentinel') setSecondaryView('none');
                  changeTab(tab);
                }}
                unreadAlertsCount={unreadNotifsCount}
              />
            )}
          </>
        ) : undefined}
        bottomNav={
          navBarPosition === 'bottom' && !sentinelAsPage &&
          (slotEmbedded || (secondaryView === 'none' || secondaryView === 'sentinel') && (
            activeTab === 'home' ||
            activeTab === 'map' ||
            activeTab === 'sentinel' ||
            activeTab === 'alerts' ||
            secondaryView === 'sentinel'
          )) ? (
            <BottomNav
              slotActive={slotEmbedded}
              activeTab={slotEmbedded || secondaryView === 'sentinel' ? 'sentinel' : activeTab}
              onTabChange={(tab) => {
                if (secondaryView === 'sentinel') setSecondaryView('none');
                changeTab(tab);
              }}
              unreadAlertsCount={unreadNotifsCount}
              onOpenNavSlot={openNavSlot}
              isSuperFounder={isSovereignFounder && founderModeActive}
              onOpenFounderTerritory={() => {
                setSecondaryView('founder');
              }}
            />
          ) : undefined
        }
      >
        <EmbeddedPageContext.Provider value={slotEmbedded}>
        {/* Mode PC : Espace Fondateur Intégré Pleine Largeur (sans colonne droite, avec navigation interne et tables élargies) */}
        {isFounderActiveInPc && (
          <div className="w-full h-full min-h-0 flex-1 flex flex-col bg-[#050505] text-white light:bg-[#FFFFFF] light:text-[#000000] overflow-hidden">
            <ErrorBoundary fallbackTitle="Espace Fondateur (Le Trône)">
              <SuperFounderDashboardView 
                onBack={closeFounderDashboard}
                initialTab={founderInitialTab}
                initialDeploymentTab={founderInitialDeploymentTab}
                targetFeedbackId={founderTargetFeedbackId}
                skipAnimation={true}
                appOnly={founderAppOnlyMode}
              />
            </ErrorBoundary>
          </div>
        )}
        {/* Secondary View: Radar d'Incidents */}
        {secondaryView === 'radar' && (
          <ViewScrollContainer viewKey="sec_radar" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="alerts" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <PageHeader
                title="Radar d'alertes"
                subtitle="Alertes signalées dans ta ville"
                icon={Radar}
                onBack={navigateBack}
              />
              <AlertsView 
                selectedCity={selectedCity} 
                focusedAlertId={focusedAlertId}
                onClearFocusedAlert={() => setFocusedAlertId(null)}
                onNavigateToMap={(location) => {
                  if (location && (location.lat !== 0 || location.lng !== 0)) {
                    setFocusedMapLocation(location);
                  }
                  changeTab('map');
                }}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Communications & Alertes Officielles */}
        {secondaryView === 'communications' && (
          <ViewScrollContainer viewKey="sec_communications" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="inbox" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <CommunicationsView 
                onBack={navigateBack} 
                onOpenSupportChat={(prefix) => {
                  setSupportChatPrefix(prefix);
                  changeView('support-chat');
                }}
                onOpenBugReport={() => changeView('bug-report')}
                onOpenSuggestion={() => changeView('suggestion')}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Signaler un bug */}
        {secondaryView === 'bug-report' && (
          <ViewScrollContainer viewKey="sec_bug_report" isActive={true} scrollable={false} padding={false} className="">
            <BugReportView onBack={navigateBack} />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Faire une suggestion */}
        {secondaryView === 'suggestion' && (
          <ViewScrollContainer viewKey="sec_suggestion" isActive={true} scrollable={false} padding={false} className="">
            <SuggestionView onBack={navigateBack} />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Chasseur d'arnaques (ScamReportView) */}
        {secondaryView === 'scam-report' && (
          <ViewScrollContainer viewKey="sec_scam_report" isActive={true} scrollable={true} padding={false} className="">
            <ScamReportView onBack={navigateBack} />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Explore */}
        {secondaryView === 'explore' && (
          <ViewScrollContainer viewKey="sec_explore" isActive={true} scrollable={true} padding={false} className="">
            <ModuleStatusGuard moduleId="explore" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <ExploreView
                selectedCity={selectedCity}
                onOpenMonetization={() => {
                  window.history.pushState({ modal: 'monetization' }, '');
                  setIsMonetizationOpen(true);
                }}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Copilot */}
        {secondaryView === 'copilot' && (
          <ViewScrollContainer viewKey="sec_copilot" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="copilot" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <CopilotView
                incidents={incidents}
                selectedCity={selectedCity}
                onBack={navigateBack}
                onNavigateToTab={(tab, mapFocus) => {
                  if (tab === 'map' && mapFocus) {
                    setFocusedMapLocation({
                      lat: mapFocus.lat,
                      lng: mapFocus.lng,
                      addressName: mapFocus.label
                    });
                  }
                  changeTab(tab);
                }}
                onOpenSOS={() => setIsSOSOpen(true)}
                onOpenSecondaryView={changeView}
                onSelectTheme={handleSelectTheme}
                onPrefillReportDraft={handlePrefillReportDraft}
                initialQuery={copilotInitialQuery}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Sentinel Hub */}
        {secondaryView === 'sentinel' && (
          <ViewScrollContainer viewKey="sec_sentinel" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="sentinel" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <SentinelView 
                onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: AfriSOS Intelligence */}
        {secondaryView === 'intelligence' && (
          <ViewScrollContainer viewKey="sec_intelligence" isActive={true} scrollable={true} padding={true} className="">
            <ErrorBoundary fallbackTitle="AfriSOS Intelligence">
              <ModuleStatusGuard moduleId="intelligence" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
                <IntelligenceView
                  incidents={incidents}
                  selectedCity={selectedCity}
                  onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
                  onBack={navigateBack}
                />
              </ModuleStatusGuard>
            </ErrorBoundary>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Pro Dashboard */}
        {secondaryView === 'pro' && (
          <ViewScrollContainer viewKey="sec_pro" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="pro_dashboard" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <ProDashboardView
                incidents={incidents}
                onOpenTripProtection={openMyTrip}
                onOpenPlans={() => {
                  window.history.pushState({ modal: 'monetization' }, '');
                  setIsMonetizationOpen(true);
                }}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Wallet AfriSOS */}
        {secondaryView === 'wallet' && (
          <ViewScrollContainer viewKey="sec_wallet" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="wallet" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <BoutiqueView
                userId={user.id}
                userName={user.name}
                onOpenPlans={() => {
                  window.history.pushState({ modal: 'monetization' }, '');
                  setIsMonetizationOpen(true);
                }}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Services & Partners */}
        {secondaryView === 'services' && (
          <ViewScrollContainer viewKey="sec_services" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="services" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <ServicesView
                onBack={navigateBack}
                user={user}
                onOpenWallet={() => changeView('wallet')}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Personnes disparues (verrouillé HIDDEN par défaut) */}
        {secondaryView === 'missing-persons' && (
          <ViewScrollContainer viewKey="sec_missing_persons" isActive={true} scrollable={true} padding={false} className="">
            <ModuleStatusGuard moduleId="missing_persons" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <MissingPersonsView
                onBack={navigateBack}
                defaultCity={selectedCity?.name || ''}
                onNotify={showToast}
                initialMissingId={focusedMissingId}
                onInitialMissingHandled={() => setFocusedMissingId(null)}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {secondaryView === 'lost-found' && (
          <ViewScrollContainer viewKey="sec_lost_found" isActive={true} scrollable={true} padding={false} className="">
            {isSuperFounder ? (
              <LostFoundView onBack={navigateBack} onNotify={showToast} defaultCity={selectedCity?.name || ''} />
            ) : (
              <ModuleStatusGuard moduleId="lost_found" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
                <LostFoundView onBack={navigateBack} onNotify={showToast} defaultCity={selectedCity?.name || ''} />
              </ModuleStatusGuard>
            )}
          </ViewScrollContainer>
        )}

        {secondaryView === 'community-trust' && (
          <ViewScrollContainer viewKey="sec_community_trust" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="community_trust" hideGear onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <CommunityTrustView onBack={navigateBack} onNotify={showToast} />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Trip Protection */}
        {secondaryView === 'trip-protection' && (
          <ViewScrollContainer viewKey="sec_trip_protection" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="trip_protection" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <TripProtectionView
                selectedCity={selectedCity}
                incidents={incidents}
                onOpenMap={() => {
                  setSecondaryView('none');
                  setActiveTab('map');
                }}
                onOpenIntelligence={() => changeView('intelligence')}
                onOpenFamily={() => changeView('family' as typeof secondaryView)}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: AfriSOS Family */}
        {secondaryView === 'family' && (
          <ViewScrollContainer viewKey="sec_family" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="family" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <FamilyDashboardView
                currentUser={user as any}
                onBack={navigateBack}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Paramètres (Full Page Android-first) */}
        {secondaryView === 'settings' && (
          <ViewScrollContainer viewKey="sec_settings" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="settings" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <SettingsView
                user={user}
                selectedCity={selectedCity}
                theme={theme}
                onSelectTheme={handleSelectTheme}
                textSize={textSize}
                onSelectTextSize={handleSelectTextSize}
                fontFamily={fontFamily}
                onSelectFontFamily={handleSelectFontFamily}
                onBack={navigateBack}
                isSuperFounder={isSuperFounder}
                onOpenFounderDashboard={() => changeView('founder')}
                onOpenProfileEdit={() => {
                  setSecondaryView('none');
                  setActiveTab('profile');
                  setOpenProfileEditRequested(true);
                }}
                onOpenHelp={() => changeView('help')}
                onOpenSupportChat={() => changeView('support-chat')}
                onOpenLegalTexts={() => changeView('legal')}
                onOpenAbout={() => changeView('about')}
                deferredPrompt={deferredPrompt}
                onInstallPwa={() => {
                  if (deferredPrompt) {
                    deferredPrompt.prompt();
                    deferredPrompt.userChoice.then(() => setDeferredPrompt(null));
                  }
                }}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Qui est derrière AfriSOS */}
        {secondaryView === 'about' && (
          <ViewScrollContainer viewKey="sec_about" isActive={true} scrollable={true} padding={false} className="">
            <ModuleStatusGuard moduleId="about" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <AboutAfriSOSView onBack={navigateBack} onOpenLegal={() => changeView('legal')} onOpenFeedback={() => changeView('communications')} />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Textes Légaux */}
        {secondaryView === 'legal' && (
          <ViewScrollContainer viewKey="sec_legal" isActive={true} scrollable={true} padding={false} className="">
            <LegalTextView initialTab={legalInitialTab} onBack={navigateBack} />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Aide & Assistance */}
        {secondaryView === 'help' && (
          <ViewScrollContainer viewKey="sec_help" isActive={true} scrollable={false} padding={false} className="">
            <ModuleStatusGuard moduleId="support" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <HelpSupportView
                user={user}
                onBack={navigateBack}
                onOpenSupportChat={() => changeView('support-chat')}
                onOpenLegalTexts={() => changeView('legal')}
                onOpenAbout={() => changeView('about')}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Messagerie Assistance (Utilisateur <-> Assistance AfriSOS) */}
        {secondaryView === 'support-chat' && (
          <ViewScrollContainer viewKey="sec_support_chat" isActive={true} scrollable={false} padding={false} className="items-center justify-center">
            <ModuleStatusGuard moduleId="support_chat" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <SupportChatView
                user={user}
                onBack={navigateBack}
                initialText={supportChatPrefix}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Publications Citoyennes (Fil, Médias & Actualités Communautaires) */}
        {secondaryView === 'publications' && (
          <ViewScrollContainer viewKey="sec_publications" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="publications" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <PublicationsView
                user={user}
                selectedCity={selectedCity}
                incidents={incidents}
                alerts={alerts}
                focusedPublicationId={focusedPublicationId}
                autoOpenComments={autoOpenComments}
                onClearFocusedPublicationId={() => {
                  setFocusedPublicationId(null);
                  setAutoOpenComments(false);
                }}
                initialFilter={publicationsInitialFilter}
                onBack={navigateBack}
                onOpenSOS={() => {
                  window.history.pushState({ modal: 'sos' }, '');
                  setIsSOSOpen(true);
                }}
                onOpenMap={(loc, pubId) => handleOpenMapForPublication(loc, pubId)}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Mes Publications (Page dédiée) */}
        {secondaryView === 'my-publications' && (
          <ViewScrollContainer viewKey="sec_my_publications" isActive={true} scrollable={true} padding={true} className="">
            <ModuleStatusGuard moduleId="profile" onBack={navigateBack} onGoHome={() => { setSecondaryView('none'); setActiveTab('home'); }}>
              <MyPublicationsView
                user={user}
                firebaseUser={firebaseUser}
                selectedCity={selectedCity}
                incidents={incidents}
                alerts={alerts}
                publications={publications}
                onBack={navigateBack}
                onOpenMap={(loc, pubId) => handleOpenMapForPublication(loc, pubId)}
                onShare={(pub) => handleSharePublication(pub)}
                onDelete={(pubId) => handleDeletePublication(pubId)}
                onEdit={(pub) => handleEditPublication(pub)}
              />
            </ModuleStatusGuard>
          </ViewScrollContainer>
        )}

        {/* Secondary View: Alertes & Publications Expirées (Archive en lecture seule) */}
        {secondaryView === 'expired' && (
          <ViewScrollContainer viewKey="sec_expired" isActive={true} scrollable={true} padding={false} className="">
            <ExpiredView
              incidents={IncidentRepository.getAll()}
              onBack={navigateBack}
              selectedCity={selectedCity}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Détail de l'Annonce du Fondateur */}
        {secondaryView === 'announcement' && selectedAnnouncementId && (
          <ViewScrollContainer viewKey="sec_announcement" isActive={true} scrollable={true} padding={true} className="">
            <AnnouncementDetailView
              announcementId={selectedAnnouncementId}
              onBack={navigateBack}
              onNavigateRoute={(route) => {
                if (route === 'updates') {
                  setSecondaryView('updates');
                } else if (route === 'map') {
                  setActiveTab('map');
                  setSecondaryView('none');
                } else if (route === 'alerts') {
                  setActiveTab('alerts');
                  setSecondaryView('none');
                }
              }}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Nouveautés & Feuille de Route */}
        {secondaryView === 'updates' && (
          <ViewScrollContainer viewKey="sec_updates" isActive={true} scrollable={true} padding={true} className="">
            <UpdatesView
              onBack={navigateBack}
              onOpenAnnouncement={(id) => {
                setSelectedAnnouncementId(id);
                setSecondaryView('announcement');
              }}
            />
          </ViewScrollContainer>
        )}

        {/* Primary Tabs - Each with 100% Independent Scroll State */}
        <ViewScrollContainer
          viewKey="home"
          isActive={!isFounderActiveInPc && activeTab === 'home' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
          preserveScroll={isReturningFromDetailToHome}
        >
          <HomeView
            user={user}
            incidents={incidents}
            selectedCity={selectedCity}
            onCityChange={handleCityChange}
            onNavigateTab={handleNavigateTab}
            initialFilter={homeFeedFilter}
            onOpenSOS={() => {
              window.history.pushState({ modal: 'sos' }, '');
              setIsSOSOpen(true);
            }}
            onOpenCopilot={(query) => {
              if (query) setCopilotInitialQuery(query);
              changeView('copilot');
            }}
            onOpenExplore={() => changeView('explore')}
            onOpenPublications={() => {
              setPublicationsInitialFilter('ALL');
              changeView('publications');
            }}
            onOpenExpiredView={() => changeView('expired')}
            onOpenTripProtection={openMyTrip}
            onOpenServices={() => changeView('services')}
              onOpenPage={openChosenPage}
            onOpenProDashboard={() => changeView('pro')}
            onOpenSentinelHub={() => changeView('sentinel')}
            onOpenIntelligence={() => changeView('intelligence')}
            onOpenInbox={() => changeView('inbox')}
            onOpenFounderDashboard={isSuperFounder ? () => changeView('founder') : undefined}
            onOpenFamily={() => changeView('family')}
            onSelectAnnouncement={(id) => {
              setSelectedAnnouncementId(id);
              setSecondaryView('announcement');
            }}
            onOpenUpdates={() => setSecondaryView('updates')}
            onVoteIncident={handleVoteIncident}
            onShareIncident={(incident) => {
              window.history.pushState({ modal: 'share' }, '');
              setSharedIncident(incident);
            }}
            onOpenMap={(loc, pubId) => handleOpenMapForPublication(loc, pubId)}
          />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="map"
          isActive={!isFounderActiveInPc && activeTab === 'map' && secondaryView === 'none'}
          scrollable={false}
          padding={false}
          className="relative"
        >
          {(!isModuleCitizenVisible('map') && !isSuperFounder) ? (
            <HomeView
              user={user}
              incidents={incidents}
              selectedCity={selectedCity}
              onCityChange={handleCityChange}
              onNavigateTab={handleNavigateTab}
              initialFilter={homeFeedFilter}
              onOpenSOS={() => {
                window.history.pushState({ modal: 'sos' }, '');
                setIsSOSOpen(true);
              }}
              onOpenCopilot={() => changeView('copilot')}
              onOpenExplore={() => changeView('explore')}
              onOpenPublications={() => {
                setPublicationsInitialFilter('ALL');
                changeView('publications');
              }}
              onOpenExpiredView={() => changeView('expired')}
              onOpenTripProtection={openMyTrip}
              onOpenServices={() => changeView('services')}
              onOpenPage={openChosenPage}
              onOpenProDashboard={() => changeView('pro')}
              onOpenSentinelHub={() => changeView('sentinel')}
              onOpenIntelligence={() => changeView('intelligence')}
              onOpenInbox={() => changeView('inbox')}
              onOpenFounderDashboard={isSuperFounder ? () => changeView('founder') : undefined}
              onOpenFamily={() => changeView('family')}
              onVoteIncident={handleVoteIncident}
              onShareIncident={(incident) => {
                window.history.pushState({ modal: 'share' }, '');
                setSharedIncident(incident);
              }}
              onOpenMap={(loc, pubId) => handleOpenMapForPublication(loc, pubId)}
            />
          ) : (
            <ModuleStatusGuard moduleId="map" onBack={() => changeTab('home')} onGoHome={() => changeTab('home')}>
              <MapView
                incidents={incidents}
                selectedCity={selectedCity}
                user={user}
                focusedLocation={focusedMapLocation}
                focusedPublicationId={focusedPublicationId}
                onVoteIncident={handleVoteIncident}
                onShareIncident={(incident) => {
                  window.history.pushState({ modal: 'share' }, '');
                  setSharedIncident(incident);
                }}
                onOpenReport={openReportModal}
                onOpenPublication={handleOpenPublicationFromMap}
                onClearFocusedLocation={() => {
                  setFocusedMapLocation(null);
                  setFocusedPublicationId(null);
                }}
                isActive={!isFounderActiveInPc && activeTab === 'map' && secondaryView === 'none'}
                isReportOpen={Boolean(isReportOpen || isFounderReportChoiceOpen || isSovereignReportOpen)}
                onOpenMyTrip={() => changeView('trip-protection')}
              />
            </ModuleStatusGuard>
          )}
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="report"
          isActive={!isFounderActiveInPc && activeTab === 'report' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <ModuleStatusGuard moduleId="report" onBack={() => changeTab('home')} onGoHome={() => changeTab('home')}>
            <ReportView
              selectedCity={selectedCity}
              initialMediaFiles={reportInitialMediaFiles}
              initialDraft={reportInitialDraft || undefined}
              onReportSuccess={() => {
                refreshAppData();
                setReportInitialMediaFiles(undefined);
                setReportInitialDraft(null);
                changeTab('home');
              }}
              onBack={() => {
                setReportInitialMediaFiles(undefined);
                setReportInitialDraft(null);
                changeTab('home');
              }}
            />
          </ModuleStatusGuard>
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="sentinel"
          isActive={!isFounderActiveInPc && activeTab === 'sentinel' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <ModuleStatusGuard moduleId="sentinel" onBack={() => changeTab('home')} onGoHome={() => changeTab('home')}>
            {sentinelAsPage && (
              <PageHeader
                title="Sentinelles"
                subtitle="Veille citoyenne & missions"
                icon={ShieldCheck}
                onBack={navigateBack}
              />
            )}
            <SentinelView 
              onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
              onBack={() => changeTab('home')}
            />
          </ModuleStatusGuard>
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="alerts"
          isActive={!isFounderActiveInPc && activeTab === 'alerts' && secondaryView === 'none'}
          scrollable={false}
          padding={false}
        >
          <ModuleStatusGuard moduleId="alerts" onBack={() => changeTab('home')} onGoHome={() => changeTab('home')}>
            <NotificationsView 
              selectedCity={selectedCity} 
              onBack={() => changeTab('home')} 
              onNavigate={(target, params) => {
                if (target === 'sos') {
                  window.history.pushState({ modal: 'sos' }, '');
                  setIsSOSOpen(true);
                } else if (target === 'wallet') {
                  changeView('wallet');
                } else if (target === 'receipts') {
                  setOpenManageSubsOnOffers(true);
                  window.history.pushState({ modal: 'monetization' }, '');
                  setIsMonetizationOpen(true);
                } else if (target === 'missing-persons') {
                  if (params?.missingId) {
                    setFocusedMissingId(String(params.missingId));
                  }
                  changeView('missing-persons');
                } else if (target === 'lost-found') {
                  const itemId = String(params?.itemId || '').trim();
                  try { if (itemId) sessionStorage.setItem('afrisos_lost_found_focus', itemId); } catch { /* sessionStorage indisponible */ }
                  changeView('lost-found');
                } else if (target === 'founder-missing') {
                  try {
                    if (params?.missingId) sessionStorage.setItem('afrisos_founder_missing_focus', String(params.missingId));
                  } catch { /* ignore */ }
                  setFounderInitialTab('missing-persons');
                  changeView('founder');
                } else if (target === 'founder-feedback') {
                  routeToFounderFeedback(params?.feedbackId || null);
                } else if (target === 'founder-finance') {
                  setFounderInitialTab('finance');
                  changeView('founder');
                } else if (target === 'founder-support') {
                  setFounderInitialTab('support');
                  changeView('founder');
                } else if (target === 'founder-partners') {
                  setFounderInitialTab('services');
                  changeView('founder');
                } else if (target === 'support-chat') {
                  changeView('support-chat');
                } else if (target === 'scam-report') {
                  changeView('scam-report');
                } else if (target === 'pro') {
                  changeView('pro');
                } else if (target === 'sentinel') {
                  changeView('sentinel');
                } else if (target === 'community-trust') {
                  changeView('community-trust');
                } else if (target === 'announcement') {
                  if (params?.announcementId) {
                    setSelectedAnnouncementId(String(params.announcementId));
                  }
                  changeView('announcement');
                } else if (target === 'legal') {
                  changeView('legal');
                } else if (target === 'copilot') {
                  changeView('copilot');
                } else if (target === 'publication') {
                  const targetId = params?.targetId || params?.publicationId || params?.incidentId;
                  const shouldOpenComments = Boolean(params?.openComments || params?.openCommentsSheet);
                  if (targetId) {
                    void openPublicationFromNotification(targetId, shouldOpenComments, params?.notifId);
                  } else {
                    if (shouldOpenComments) setAutoOpenComments(true);
                    setPublicationsInitialFilter('ALL');
                    changeView('publications');
                  }
                } else if (target === 'alerts') {
                  if (params?.alertId) {
                    setFocusedAlertId(params.alertId);
                  }
                  setSecondaryView('radar');
                  window.history.pushState({ view: 'radar' }, '');
                  pushNavigation(activeTab, 'radar', false);
                } else if (target === 'map') {
                  if (params?.publicationId || params?.incidentId) {
                    setFocusedPublicationId(params.publicationId || params.incidentId);
                  }
                  changeTab('map');
                } else if (target === 'trip-protection') {
                  changeView('trip-protection');
                } else if (target === 'family') {
                  changeView('family');
                } else if (target === 'communications') {
                  changeView('communications');
                } else if (target === 'missing-persons') {
                  const missingId = String(params?.missingId || '').trim();
                  try {
                    if (missingId) sessionStorage.setItem('afrisos_missing_person_focus', missingId);
                  } catch { /* sessionStorage indisponible */ }
                  changeView('missing-persons');
                } else if (target === 'lost-found') {
                  const itemId = String(params?.itemId || '').trim();
                  try { if (itemId) sessionStorage.setItem('afrisos_lost_found_focus', itemId); } catch { /* sessionStorage indisponible */ }
                  changeView('lost-found');
                }
              }}
            />
          </ModuleStatusGuard>
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="profile"
          isActive={!isFounderActiveInPc && activeTab === 'profile' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <ModuleStatusGuard moduleId="profile" onBack={navigateBack} onGoHome={() => changeTab('home')}>
            <ErrorBoundary fallbackTitle="Profil Citoyen">
              <ProfileView 
                user={user} 
                onUserDataChanged={refreshAppData} 
                onOpenFounderDashboard={canEnterThrone ? openFounderDashboard : undefined}
                onOpenSentinelHub={() => changeView('sentinel')}
                onOpenProDashboard={() => changeView('pro')}
                onOpenWallet={() => changeView('wallet')}
                onOpenFamily={() => changeView('family')}
                onOpenMyPublications={() => {
                  changeView('my-publications');
                }}
                onOpenCommunityTrust={() => openViewFromDrawer('community-trust')}
                onBack={navigateBack}
                openEditMode={openProfileEditRequested}
                onEditModeHandled={() => setOpenProfileEditRequested(false)}
              />
            </ErrorBoundary>
          </ModuleStatusGuard>
        </ViewScrollContainer>
        </EmbeddedPageContext.Provider>
      </AndroidPageLayout>

      {/* Contrôle audio rapide du Fondateur sur les pages sans en-tête principal (Profil, Paramètres, vues secondaires) */}
      {!showMainHeader && isAudioFounder && !isFounderRoute && secondaryView !== 'founder' && splashDone && !isFounderActiveInPc && (
        <div className="fixed top-[max(2.85rem,calc(env(safe-area-inset-top,0px)+2.5rem))] right-3 z-[65]">
          <FounderFloatingAudioPlayer
            isSuperFounder={true}
            onOpenStudio={canEnterThrone ? () => openFounderDashboard('audio-studio') : undefined}
            variant="page-corner"
          />
        </div>
      )}

      {/* Global Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        onSelectTheme={handleSelectTheme}
        textSize={textSize}
        onSelectTextSize={handleSelectTextSize}
        fontFamily={fontFamily}
        onSelectFontFamily={handleSelectFontFamily}
        onOpenFounderDashboard={isSuperFounder ? () => {
          setIsSettingsOpen(false);
          setSecondaryView('founder');
        } : undefined}
        onOpenHelp={() => {
          setIsSettingsOpen(false);
          changeView('help');
        }}
        onOpenSupportChat={() => {
          setIsSettingsOpen(false);
          changeView('support-chat');
        }}
        deferredPrompt={deferredPrompt}
        onInstallPwa={handleInstallPwa}
      />

      {/* Global Modals */}
      <MediaJobIndicator />
      <ReportBottomSheet
        isOpen={isReportOpen}
        initialDescription={reportInitialDescription}
        onClose={() => {
          setIsReportOpen(false);
          setReportInitialDescription('');
          if (window.history.state?.modal === 'report') {
            window.history.back();
          }
        }}
        selectedCity={selectedCity}
        onReportSuccess={() => {
          refreshAppData();
          setIsReportOpen(false);
          setReportInitialDescription('');
        }}
      />

      <SOSModal
        isOpen={isSOSOpen}
        onClose={() => setIsSOSOpen(false)}
        selectedCity={selectedCity}
        onViewOnMap={(lat, lng) => {
          setFocusedMapLocation({ lat, lng, addressName: "Position SOS Urgence" });
          changeTab('map');
        }}
      />

      <ShareIncidentModal
        incident={sharedIncident}
        onClose={() => setSharedIncident(null)}
      />

      <MonetizationDrawer
        isOpen={isMonetizationOpen}
        initialManageOpen={openManageSubsOnOffers}
        onOpenFamily={() => changeView('family')}
        onClose={() => {
          setIsMonetizationOpen(false);
          setOpenManageSubsOnOffers(false);
          if (monetizationFromDrawerRef.current) {
            // Retour direct au menu latéral : on remplace l'entrée d'historique du pop-up (pas de retour en arrière).
            monetizationFromDrawerRef.current = false;
            window.history.replaceState({ modal: 'drawer' }, '');
            setIsDrawerOpen(true);
            return;
          }
          if (window.history.state?.modal === 'monetization') {
            window.history.back();
          }
        }}
      />

      {isSovereignFounder && (
        <FounderSupportAlert onOpen={() => { setFounderInitialTab('support'); setSecondaryView('founder'); }} />
      )}

      <LeftDrawer
        isOpen={isDrawerOpen && !isFounderActiveInPc && !isFounderRoute && secondaryView !== 'founder'}
        onClose={() => setIsDrawerOpen(false)}
        user={user}
        selectedCity={selectedCity}
        onCityChange={handleCityChange}
        theme={theme}
        onOpenProfile={() => openTabFromDrawer('profile')}
        onOpenMap={() => openTabFromDrawer('map')}
        onOpenWallet={() => openViewFromDrawer('wallet')}
        onOpenMonetization={openMonetizationFromDrawer}
        onOpenPro={() => openViewFromDrawer('pro')}
        onOpenSentinelHub={() => openViewFromDrawer('sentinel')}
        onOpenIntelligence={() => openViewFromDrawer('intelligence')}
        onOpenCommunications={() => openViewFromDrawer('communications')}
        onOpenExplore={() => openViewFromDrawer('explore')}
        onOpenPublications={() => openViewFromDrawer('publications')}
        onOpenTripProtection={() => openViewFromDrawer('trip-protection')}
        onOpenFamily={() => openViewFromDrawer('family')}
        onOpenServices={() => openViewFromDrawer('services')}
        onOpenMissingPersons={() => openViewFromDrawer('missing-persons')}
        onOpenLostFound={() => openViewFromDrawer('lost-found')}
        onOpenCommunityTrust={() => openViewFromDrawer('community-trust')}
        onOpenCopilot={() => openViewFromDrawer('copilot')}
        onOpenDailySummary={() => setIsDailySummaryOpen(true)}
        onOpenSettings={() => openViewFromDrawer('settings')}
        onOpenHelp={() => openViewFromDrawer('help')}
        onOpenSupportChat={() => openViewFromDrawer('support-chat')}
        onOpenAbout={() => openViewFromDrawer('about')}
        onOpenPwaDiagnostic={() => {
          window.location.href = '/pwa-diagnostic';
        }}
        onOpenFounderDashboard={canEnterThrone ? openFounderDashboardFromDrawer : undefined}
        isSuperFounder={isSuperFounder}
        onOpenScamReport={() => openViewFromDrawer('scam-report')}
        isScamHunterActive={isScamHunterActive}
      />

      <DailySummaryModal
        isOpen={isDailySummaryOpen}
        onClose={() => { setIsDailySummaryOpen(false); setIsDrawerOpen(true); }}
        selectedCity={selectedCity}
        incidents={incidents}
        onOpenCopilot={(q) => {
          if (q) setCopilotInitialQuery(q);
          changeView('copilot');
          setIsDrawerOpen(false);
        }}
      />

      <ZoneSelectorModal
        isOpen={isZoneModalOpen}
        onClose={() => setIsZoneModalOpen(false)}
        selectedCity={selectedCity}
        onCityChange={handleCityChange}
      />

      {/* Écran de sécurité unique : 16 ans minimum */}
      <AgeGate isGuest={isGuest} user={user} firebaseUser={firebaseUser} isFounder={isSuperFounder} />

      {/* Carte de bienvenue (module caché par défaut) : s'affiche seulement après la confirmation de l'âge */}
      <WelcomeSetupCard
        isGuest={isGuest}
        firebaseUser={firebaseUser}
        isFounder={isSuperFounder}
        userId={user?.id}
        cityName={selectedCity.name}
        onOpenZoneSelector={() => setIsZoneModalOpen(true)}
        onOpenMap={() => changeTab('map')}
      />

      {/* Existing User Legal Consent Notice (Non-blocking) */}
      <LegalConsentBanner
        isGuest={isGuest}
        user={user}
        firebaseUser={firebaseUser}
        onOpenLegal={() => changeView('legal')}
        showToast={showToast}
        refreshUserProfile={refreshUserProfile}
      />

      {/* PWA Bottom Sheet intelligente d'invitation à l'installation */}
      <PwaInstallPrompt isReady={isHomeDisplayedAndReady} />

      {/* Pop-up global de félicitations pour les badges civiques nouvellement débloqués */}
      <BadgeCelebrationModal />
    </div>
  );
}

const AppFounderAudioWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isRealFounder = useIsRealFounder();
  return <FounderAudioProvider isSuperFounder={isRealFounder}>{children}</FounderAudioProvider>;
};

export default function App() {
  // Mode discret : écran noir ouvert par le raccourci « Notes » (/?discreet=1), sans le reste de l'application
  const isDiscreet = typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('discreet') === '1' ||
    window.location.pathname.toLowerCase().replace(/\/+$/, '') === '/notes'
  );
  if (isDiscreet) {
    return (
      <AuthProvider>
        <ModuleRegistryProvider>
          <ShakeSosWatcher />
          <DiscreetSosScreen />
        </ModuleRegistryProvider>
      </AuthProvider>
    );
  }
  return (
    <AuthProvider>
      <ModuleRegistryProvider>
        <AppFounderAudioWrapper>
          <CountryRegistryProvider>
            <HeaderSyncProvider>
              <KeyboardDebugOverlay />
              <ShakeSosWatcher />
              <MainAppContent />
            </HeaderSyncProvider>
          </CountryRegistryProvider>
        </AppFounderAudioWrapper>
      </ModuleRegistryProvider>
    </AuthProvider>
  );
}

