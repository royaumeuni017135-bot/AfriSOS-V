import React, { useState, useEffect } from 'react';
import { Header } from './components/Navigation/Header';
import { BottomNav, MainTab } from './components/Navigation/BottomNav';
import { AndroidPageLayout } from './components/Navigation/AndroidPageLayout';
import { ViewScrollContainer } from './components/Navigation/ViewScrollContainer';
import { HomeView } from './components/Views/HomeView';
import { MapView } from './components/Views/MapView';
import { ReportView } from './components/Views/ReportView';
import { AlertsView } from './components/Views/AlertsView';
import { ProfileView } from './components/Views/ProfileView';
import { InboxView } from './components/Views/InboxView';
import { ExploreView } from './components/Views/ExploreView';
import { CopilotView } from './components/Views/CopilotView';
import { SentinelView } from './components/Views/SentinelView';
import { IntelligenceView } from './components/Views/IntelligenceView';
import { ProDashboardView } from './components/Views/ProDashboardView';
import { WalletView } from './components/Views/WalletView';
import { SuperFounderDashboardView } from './components/Views/SuperFounderDashboardView';
import { PwaDiagnosticView } from './components/Views/PwaDiagnosticView';
import { ServicesView } from './components/Views/ServicesView';
import { TripProtectionView } from './components/Views/TripProtectionView';
import { FamilyDashboardView } from './components/Views/FamilyDashboardView';
import { SettingsView } from './components/Views/SettingsView';
import { HelpSupportView } from './components/Views/HelpSupportView';
import { SupportChatView } from './components/Views/SupportChatView';
import { PublicationsView } from './components/Views/PublicationsView';
import { SettingsModal } from './components/SettingsModal';
import { SOSModal } from './components/SOSModal';
import { ShareIncidentModal } from './components/ShareIncidentModal';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { LeftDrawer } from './components/Navigation/LeftDrawer';
import { VersionUpdateBanner } from './components/VersionUpdateBanner';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { OfflineBanner } from './components/OfflineBanner';
import { SessionLoadingScreen } from './components/auth/SessionLoadingScreen';
import { AuthRequiredModal } from './components/AuthRequiredModal';
import { OnboardingScreen } from './components/OnboardingScreen';

import { 
  Incident, 
  CityPreset, 
  SentinelleUser 
} from './types';

import { CITY_PRESETS } from './data/mockData';
import { 
  getStoredIncidents, 
  getStoredNotifications, 
  getStoredTheme, 
  saveTheme, 
  voteIncident,
  ThemeMode 
} from './utils/storage';

import { 
  registerServiceWorker, 
  fetchLatestVersionData, 
  applyVersionUpdate, 
  VersionData 
} from './utils/pwa';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ModuleRegistryProvider } from './context/ModuleRegistryContext';
import { CountryRegistryProvider } from './context/CountryRegistryContext';

function MainAppContent() {
  const { user, firebaseUser, isGuest, loading, triggerAuthRequiredModal } = useAuth();

  // Check if current authenticated user is the Super Founder
  const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isSuperFounder = Boolean(
    (firebaseUser || (user && user.email)) &&
    currentUserEmail === 'jhs.kmj7@gmail.com'
  );

  // Theme state
  const [theme, setTheme] = useState<ThemeMode>(getStoredTheme());

  // City & Navigation state
  const [selectedCity, setSelectedCity] = useState<CityPreset>(CITY_PRESETS[0]); // Default Abidjan
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [secondaryView, setSecondaryView] = useState<'none' | 'inbox' | 'explore' | 'copilot' | 'sentinel' | 'intelligence' | 'founder' | 'pro' | 'wallet' | 'services' | 'trip-protection' | 'family' | 'settings' | 'help' | 'support-chat' | 'publications'>('none');
  const [isFounderRoute, setIsFounderRoute] = useState(
    window.location.pathname === '/The-Throne-Of-TheFounder'
  );

  // Navigation stack to keep track of previous views (Android Back Navigation)
  interface NavState {
    activeTab: MainTab;
    secondaryView: 'none' | 'inbox' | 'explore' | 'copilot' | 'sentinel' | 'intelligence' | 'founder' | 'pro' | 'wallet' | 'services' | 'trip-protection' | 'family' | 'settings' | 'help' | 'support-chat' | 'publications';
  }
  const [navStack, setNavStack] = useState<NavState[]>([
    { activeTab: 'home', secondaryView: 'none' }
  ]);

  // Modals state
  const [isSOSOpen, setIsSOSOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sharedIncident, setSharedIncident] = useState<Incident | null>(null);
  const [isMonetizationOpen, setIsMonetizationOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const openDrawer = () => {
    window.history.pushState({ modal: 'drawer' }, '');
    setIsDrawerOpen(true);
  };

  // Data state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(2);

  // PWA states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [updateAvailable, setUpdateAvailable] = useState<VersionData | null>(null);

  const refreshAppData = () => {
    setIncidents(getStoredIncidents());
    const notifs = getStoredNotifications();
    setUnreadNotifsCount(notifs.filter(n => !n.read).length);
  };

  // Push a new navigation state
  const pushNavigation = (tab: MainTab, view: typeof secondaryView) => {
    setNavStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.activeTab === tab && last.secondaryView === view) {
        return prev;
      }
      return [...prev, { activeTab: tab, secondaryView: view }];
    });
    setSecondaryView(view);
  };

  // Logical Back Navigation Handler
  const navigateBack = () => {
    if (isDrawerOpen) {
      setIsDrawerOpen(false);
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
      return;
    }

    if (window.location.pathname === '/The-Throne-Of-TheFounder') {
      window.history.pushState({}, '', '/');
      setIsFounderRoute(false);
    }

    if (navStack.length > 1) {
      const newStack = [...navStack];
      newStack.pop(); // remove current state
      const prevState = newStack[newStack.length - 1];
      setNavStack(newStack);
      setActiveTab(prevState.activeTab);
      setSecondaryView(prevState.secondaryView);
    } else {
      if (secondaryView !== 'none') {
        setSecondaryView('none');
        setNavStack([{ activeTab, secondaryView: 'none' }]);
      } else if (activeTab !== 'home') {
        setActiveTab('home');
        setNavStack([{ activeTab: 'home', secondaryView: 'none' }]);
      }
    }
    refreshAppData();
  };

  const changeView = (view: typeof secondaryView) => {
    window.history.pushState({ view }, '');
    pushNavigation(activeTab, view);
  };

  const changeTab = (tab: MainTab) => {
    window.history.pushState({ tab }, '');
    setNavStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.activeTab === tab && last.secondaryView === 'none') {
        return prev;
      }
      return [...prev, { activeTab: tab, secondaryView: 'none' }];
    });
    setSecondaryView('none');
    setActiveTab(tab);
    refreshAppData();
  };

  useEffect(() => {
    const handlePopState = () => {
      setIsFounderRoute(window.location.pathname === '/The-Throne-Of-TheFounder');
      navigateBack();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [navStack, isDrawerOpen, isSettingsOpen, isSOSOpen, sharedIncident, isMonetizationOpen, secondaryView, activeTab]);

  const openFounderDashboard = () => {
    window.history.pushState({}, '', '/The-Throne-Of-TheFounder');
    setIsFounderRoute(true);
    setSecondaryView('founder');
  };

  const closeFounderDashboard = () => {
    navigateBack();
  };

  // Sync theme class on HTML element
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      let isDark = true;
      if (theme === 'system') {
        isDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      } else {
        isDark = theme === 'dark';
      }

      if (isDark) {
        root.classList.add('dark');
        root.classList.remove('light');
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
      }
    };

    applyTheme();
    saveTheme(theme);

    if (theme === 'system' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme();
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [theme]);

  // Load initial data & PWA handlers
  useEffect(() => {
    // Load incidents
    refreshAppData();

    // Register SW
    registerServiceWorker();

    const handlePwaUpdate = async () => {
      const data = await fetchLatestVersionData();
      if (data) {
        setUpdateAvailable(data);
      } else {
        setUpdateAvailable({
          version: 'Nouvelle version',
          buildTime: new Date().toISOString(),
          message: 'Mise à jour disponible'
        });
      }
    };
    
    window.addEventListener('pwa-update-available', handlePwaUpdate);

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
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('pwa-prompt-captured', handleCaptured);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-update-available', handlePwaUpdate);
    };
  }, []);

  // Handle Voting (Require Auth for guest)
  const handleVoteIncident = (incidentId: string, voteType: 'confirm' | 'contest') => {
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous avec Google pour confirmer ou contester des incidents et cumuler du score de confiance.');
      return;
    }
    const res = voteIncident(incidentId, voteType);
    setIncidents(res.incidents);
    const notifs = getStoredNotifications();
    setUnreadNotifsCount(notifs.filter(n => !n.read).length);
  };

  // Toggle Theme
  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // PWA Install action
  const handleInstallPwa = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(() => setDeferredPrompt(null));
    }
  };

  // Initial Auth Loading state check to avoid flashing interface
  if (loading) {
    return <SessionLoadingScreen />;
  }

  return (
    <div className={`min-h-screen w-full transition-colors font-sans ${
      theme === 'dark' ? 'bg-[#050505] text-white' : 'bg-[#FBF9F4] text-[#171513]'
    }`}>
      
      {/* PWA DIAGNOSTIC VIEW ROUTE */}
      {window.location.pathname === '/pwa-diagnostic' && (
        <PwaDiagnosticView onBack={() => {
          window.location.href = '/';
        }} />
      )}

      {/* Onboarding Screen (Welcome + Choice: Google vs Guest) */}
      <OnboardingScreen />

      {/* Auth Required Modal Popup */}
      <AuthRequiredModal />

      {/* Offline Status Indicator */}
      <OfflineBanner />

      {/* PWA Direct Installation Banner */}
      <PwaInstallBanner 
        deferredPrompt={deferredPrompt} 
        onInstall={handleInstallPwa} 
      />

      {/* PWA Version Update Banner */}
      {updateAvailable && (
        <VersionUpdateBanner
          versionData={updateAvailable}
          onApplyUpdate={applyVersionUpdate}
        />
      )}

      {/* FULL SCREEN SUPER FOUNDER DASHBOARD ("LE TRÔNE") */}
      {(isFounderRoute || secondaryView === 'founder') && (
        <div className="fixed inset-0 z-50 bg-[#050505] text-white light:bg-[#FFFFFF] light:text-[#000000] overflow-hidden animate-in fade-in duration-300">
          <SuperFounderDashboardView onBack={closeFounderDashboard} />
        </div>
      )}

      {/* Main Container - Strict Viewport Height Layout with AndroidPageLayout */}
      <AndroidPageLayout
        header={secondaryView === 'none' ? (
          <Header
            selectedCity={selectedCity}
            onCityChange={setSelectedCity}
            unreadNotifsCount={unreadNotifsCount}
            onOpenInbox={() => changeTab('alerts')}
            onOpenCopilot={() => changeView('copilot')}
            onOpenSentinelHub={() => changeView('sentinel')}
            onOpenIntelligence={() => changeView('intelligence')}
            onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
            onOpenSettings={() => {
              window.history.pushState({ modal: 'settings' }, '');
              setIsSettingsOpen(true);
            }}
            onOpenProfile={() => changeTab('profile')}
            onOpenDrawer={openDrawer}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            deferredPrompt={deferredPrompt}
            onInstallPwa={handleInstallPwa}
          />
        ) : undefined}
        bottomNav={secondaryView === 'none' ? (
          <BottomNav
            activeTab={activeTab}
            onTabChange={changeTab}
            unreadAlertsCount={unreadNotifsCount}
          />
        ) : undefined}
      >
        {/* Secondary View: Inbox */}
        {secondaryView === 'inbox' && (
          <ViewScrollContainer viewKey="sec_inbox" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <InboxView selectedCity={selectedCity} onBack={navigateBack} />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Explore */}
        {secondaryView === 'explore' && (
          <ViewScrollContainer viewKey="sec_explore" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <ExploreView
              selectedCity={selectedCity}
              onOpenMonetization={() => {
                window.history.pushState({ modal: 'monetization' }, '');
                setIsMonetizationOpen(true);
              }}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Copilot */}
        {secondaryView === 'copilot' && (
          <ViewScrollContainer viewKey="sec_copilot" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <CopilotView
              incidents={incidents}
              selectedCity={selectedCity}
              onBack={navigateBack}
              onNavigateToTab={changeTab}
              onOpenSOS={() => setIsSOSOpen(true)}
              onOpenSecondaryView={changeView}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Sentinel Hub */}
        {secondaryView === 'sentinel' && (
          <ViewScrollContainer viewKey="sec_sentinel" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <SentinelView 
              onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: AfriSOS Intelligence */}
        {secondaryView === 'intelligence' && (
          <ViewScrollContainer viewKey="sec_intelligence" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <IntelligenceView
              incidents={incidents}
              selectedCity={selectedCity}
              onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Pro Dashboard */}
        {secondaryView === 'pro' && (
          <ViewScrollContainer viewKey="sec_pro" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <ProDashboardView
              onOpenPlans={() => {
                window.history.pushState({ modal: 'monetization' }, '');
                setIsMonetizationOpen(true);
              }}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Wallet AfriSOS */}
        {secondaryView === 'wallet' && (
          <ViewScrollContainer viewKey="sec_wallet" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <WalletView
              userId={user.id}
              userName={user.name}
              onOpenPlans={() => {
                window.history.pushState({ modal: 'monetization' }, '');
                setIsMonetizationOpen(true);
              }}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Services & Partners */}
        {secondaryView === 'services' && (
          <ViewScrollContainer viewKey="sec_services" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <ServicesView
              onBack={navigateBack}
              user={user}
              onOpenWallet={() => changeView('wallet')}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Trip Protection */}
        {secondaryView === 'trip-protection' && (
          <ViewScrollContainer viewKey="sec_trip_protection" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <TripProtectionView
              selectedCity={selectedCity}
              incidents={incidents}
              onOpenMap={() => setActiveTab('map')}
              onOpenIntelligence={() => changeView('intelligence')}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: AfriSOS Family */}
        {secondaryView === 'family' && (
          <ViewScrollContainer viewKey="sec_family" isActive={true} scrollable={false} padding={false} className="animate-in fade-in">
            <FamilyDashboardView
              currentUser={user}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Paramètres (Full Page) */}
        {secondaryView === 'settings' && (
          <ViewScrollContainer viewKey="sec_settings" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <SettingsView
              user={user}
              selectedCity={selectedCity}
              theme={theme}
              onSelectTheme={setTheme}
              onBack={navigateBack}
              isSuperFounder={isSuperFounder}
              onOpenFounderDashboard={() => changeView('founder')}
              deferredPrompt={deferredPrompt}
              onInstallPwa={() => {
                if (deferredPrompt) {
                  deferredPrompt.prompt();
                  deferredPrompt.userChoice.then(() => setDeferredPrompt(null));
                }
              }}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Aide & Assistance */}
        {secondaryView === 'help' && (
          <ViewScrollContainer viewKey="sec_help" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <HelpSupportView
              user={user}
              onBack={navigateBack}
              onOpenSupportChat={() => changeView('support-chat')}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Messagerie Assistance (Utilisateur <-> Assistance AfriSOS) */}
        {secondaryView === 'support-chat' && (
          <ViewScrollContainer viewKey="sec_support_chat" isActive={true} scrollable={false} padding={false} className="animate-in fade-in items-center justify-center">
            <SupportChatView
              user={user}
              onBack={navigateBack}
            />
          </ViewScrollContainer>
        )}

        {/* Secondary View: Publications Citoyennes (Fil, Médias & Actualités Communautaires) */}
        {secondaryView === 'publications' && (
          <ViewScrollContainer viewKey="sec_publications" isActive={true} scrollable={true} padding={true} className="animate-in fade-in">
            <PublicationsView
              user={user}
              selectedCity={selectedCity}
              incidents={incidents}
              onBack={navigateBack}
              onOpenSOS={() => {
                window.history.pushState({ modal: 'sos' }, '');
                setIsSOSOpen(true);
              }}
            />
          </ViewScrollContainer>
        )}

        {/* Primary Tabs - Each with 100% Independent Scroll State */}
        <ViewScrollContainer
          viewKey="home"
          isActive={activeTab === 'home' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <HomeView
            user={user}
            incidents={incidents}
            selectedCity={selectedCity}
            onCityChange={setSelectedCity}
            onNavigateTab={changeTab}
            onOpenSOS={() => {
              window.history.pushState({ modal: 'sos' }, '');
              setIsSOSOpen(true);
            }}
            onOpenCopilot={() => changeView('copilot')}
            onOpenExplore={() => changeView('explore')}
            onOpenPublications={() => changeView('publications')}
            onOpenTripProtection={() => changeView('trip-protection')}
            onOpenServices={() => changeView('services')}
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
          />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="map"
          isActive={activeTab === 'map' && secondaryView === 'none'}
          scrollable={false}
          padding={false}
          className="relative"
        >
          <MapView
            incidents={incidents}
            selectedCity={selectedCity}
            onVoteIncident={handleVoteIncident}
            onShareIncident={(incident) => {
              window.history.pushState({ modal: 'share' }, '');
              setSharedIncident(incident);
            }}
            onOpenReport={() => changeTab('report')}
            isActive={activeTab === 'map' && secondaryView === 'none'}
          />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="report"
          isActive={activeTab === 'report' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <ReportView
            selectedCity={selectedCity}
            onReportSuccess={() => {
              refreshAppData();
              changeTab('home');
            }}
            onBack={() => changeTab('home')}
          />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="sentinel"
          isActive={activeTab === 'sentinel' && secondaryView === 'none'}
          scrollable={false}
          padding={false}
        >
          <SentinelView 
            onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
            onBack={() => changeTab('home')}
          />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="alerts"
          isActive={activeTab === 'alerts' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <AlertsView selectedCity={selectedCity} />
        </ViewScrollContainer>

        <ViewScrollContainer
          viewKey="profile"
          isActive={activeTab === 'profile' && secondaryView === 'none'}
          scrollable={true}
          padding={true}
        >
          <ProfileView 
            user={user} 
            onUserDataChanged={refreshAppData} 
            onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
            onOpenSentinelHub={() => changeView('sentinel')}
            onOpenProDashboard={() => changeView('pro')}
            onOpenWallet={() => changeView('wallet')}
            onOpenFamily={() => changeView('family')}
          />
        </ViewScrollContainer>
      </AndroidPageLayout>

      {/* Global Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        onSelectTheme={(mode) => setTheme(mode)}
        onOpenFounderDashboard={isSuperFounder ? () => {
          setIsSettingsOpen(false);
          setSecondaryView('founder');
        } : undefined}
        deferredPrompt={deferredPrompt}
        onInstallPwa={handleInstallPwa}
      />

      {/* Global Modals */}
      <SOSModal
        isOpen={isSOSOpen}
        onClose={() => setIsSOSOpen(false)}
        selectedCity={selectedCity}
      />

      <ShareIncidentModal
        incident={sharedIncident}
        onClose={() => setSharedIncident(null)}
      />

      <MonetizationDrawer
        isOpen={isMonetizationOpen}
        onClose={() => setIsMonetizationOpen(false)}
      />

      <LeftDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        user={user}
        selectedCity={selectedCity}
        theme={theme}
        onOpenProfile={() => changeTab('profile')}
        onOpenWallet={() => changeView('wallet')}
        onOpenMonetization={() => {
          window.history.pushState({ modal: 'monetization' }, '');
          setIsMonetizationOpen(true);
        }}
        onOpenPro={() => changeView('pro')}
        onOpenSentinelHub={() => changeView('sentinel')}
        onOpenIntelligence={() => changeView('intelligence')}
        onOpenInbox={() => changeView('inbox')}
        onOpenExplore={() => changeView('explore')}
        onOpenPublications={() => changeView('publications')}
        onOpenTripProtection={() => changeView('trip-protection')}
        onOpenFamily={() => changeView('family')}
        onOpenServices={() => changeView('services')}
        onOpenCopilot={() => changeView('copilot')}
        onOpenSettings={() => changeView('settings')}
        onOpenHelp={() => changeView('help')}
        onOpenSupportChat={() => changeView('support-chat')}
        onOpenPwaDiagnostic={() => {
          window.location.href = '/pwa-diagnostic';
        }}
        onOpenFounderDashboard={isSuperFounder ? openFounderDashboard : undefined}
        isSuperFounder={isSuperFounder}
      />

    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ModuleRegistryProvider>
        <CountryRegistryProvider>
          <MainAppContent />
        </CountryRegistryProvider>
      </ModuleRegistryProvider>
    </AuthProvider>
  );
}
