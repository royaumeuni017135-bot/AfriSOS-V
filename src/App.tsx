import React, { useState, useEffect } from 'react';
import { Header } from './components/Navigation/Header';
import { BottomNav, MainTab } from './components/Navigation/BottomNav';
import { HomeView } from './components/Views/HomeView';
import { MapView } from './components/Views/MapView';
import { ReportView } from './components/Views/ReportView';
import { AlertsView } from './components/Views/AlertsView';
import { ProfileView } from './components/Views/ProfileView';
import { InboxView } from './components/Views/InboxView';
import { ExploreView } from './components/Views/ExploreView';
import { CopilotView } from './components/Views/CopilotView';
import { SuperFounderDashboardView } from './components/Views/SuperFounderDashboardView';
import { PwaDiagnosticView } from './components/Views/PwaDiagnosticView';
import { SettingsModal } from './components/SettingsModal';
import { SOSModal } from './components/SOSModal';
import { ShareIncidentModal } from './components/ShareIncidentModal';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { VersionUpdateBanner } from './components/VersionUpdateBanner';
import { PwaInstallBanner } from './components/PwaInstallBanner';
import { OfflineBanner } from './components/OfflineBanner';
import { SplashScreen } from './components/SplashScreen';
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
  voteIncident 
} from './utils/storage';

import { 
  registerServiceWorker, 
  checkAppVersion, 
  applyVersionUpdate, 
  VersionData 
} from './utils/pwa';

import { AuthProvider, useAuth } from './context/AuthContext';

function MainAppContent() {
  const { user, firebaseUser, isGuest, loading, triggerAuthRequiredModal } = useAuth();

  // Check if current authenticated user is the Super Founder
  const currentUserEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
  const isSuperFounder = currentUserEmail === 'jhs.kmj7@gmail.com';

  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(getStoredTheme());

  // City & Navigation state
  const [selectedCity, setSelectedCity] = useState<CityPreset>(CITY_PRESETS[0]); // Default Abidjan
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [secondaryView, setSecondaryView] = useState<'none' | 'inbox' | 'explore' | 'copilot' | 'founder'>('none');

  // Modals state
  const [isSOSOpen, setIsSOSOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [sharedIncident, setSharedIncident] = useState<Incident | null>(null);
  const [isMonetizationOpen, setIsMonetizationOpen] = useState(false);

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

  // Load initial data & PWA handlers
  useEffect(() => {
    // 1. Sync theme class on HTML element
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    saveTheme(theme);

    // 2. Load incidents
    refreshAppData();

    // 3. Register SW
    registerServiceWorker();

    // 4. Check app version
    checkAppVersion('1.0.0').then((res) => {
      if (res.hasUpdate && res.latestVersion) {
        setUpdateAvailable(res.latestVersion);
      }
    });

    // 5. PWA install prompt handler for Android Chrome
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, [theme]);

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
    return (
      <div className="min-h-screen w-full bg-[#0B0F17] flex flex-col items-center justify-center p-4 text-center text-white space-y-4 font-sans">
        <div className="w-12 h-12 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin" />
        <div className="space-y-1">
          <h2 className="text-base font-bold font-serif text-[#D4AF37]">AfriSOS</h2>
          <p className="text-xs text-gray-400">Vérification de la session en cours...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen w-full transition-colors font-sans ${
      theme === 'dark' ? 'bg-[#0B0F17] text-gray-100' : 'bg-[#FBF9F5] text-gray-900'
    }`}>
      
      {/* App Launch Splash Screen */}
      <SplashScreen />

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
      {secondaryView === 'founder' && (
        <div className="fixed inset-0 z-50 bg-[#04060B] text-white overflow-hidden animate-in fade-in duration-300">
          <SuperFounderDashboardView onBack={() => {
            setSecondaryView('none');
            refreshAppData();
          }} />
        </div>
      )}

      {/* Main Container - Strict Viewport Height Layout for Independent Tab Scrolling */}
      <div className="w-full max-w-lg mx-auto h-[100dvh] flex flex-col relative overflow-hidden bg-[#0B0F17] light:bg-[#F8F6F0]">
        
        {/* Top Fixed Header */}
        <Header
          selectedCity={selectedCity}
          onCityChange={setSelectedCity}
          unreadNotifsCount={unreadNotifsCount}
          onOpenInbox={() => setSecondaryView('inbox')}
          onOpenCopilot={() => setSecondaryView('copilot')}
          onOpenFounderDashboard={isSuperFounder ? () => setSecondaryView('founder') : undefined}
          onOpenSettings={() => setIsSettingsOpen(true)}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          deferredPrompt={deferredPrompt}
          onInstallPwa={handleInstallPwa}
        />

        {/* Main Content Area - Houses independent scroll views */}
        <main className="flex-1 w-full relative overflow-hidden">

          {/* Secondary View: Inbox */}
          {secondaryView === 'inbox' && (
            <div className="h-full w-full overflow-y-auto px-3 py-3 scroll-smooth">
              <InboxView onBack={() => {
                setSecondaryView('none');
                refreshAppData();
              }} />
            </div>
          )}

          {/* Secondary View: Explore */}
          {secondaryView === 'explore' && (
            <div className="h-full w-full overflow-y-auto px-3 py-3 scroll-smooth">
              <ExploreView
                selectedCity={selectedCity}
                onOpenMonetization={() => setIsMonetizationOpen(true)}
                onBack={() => setSecondaryView('none')}
              />
            </div>
          )}

          {/* Secondary View: Copilot */}
          {secondaryView === 'copilot' && (
            <div className="h-full w-full overflow-y-auto px-3 py-3 scroll-smooth">
              <CopilotView
                incidents={incidents}
                selectedCity={selectedCity}
                onBack={() => setSecondaryView('none')}
              />
            </div>
          )}

          {/* Primary Tabs - Each with 100% Independent Scroll State */}
          <div className={`h-full w-full overflow-y-auto px-3 py-3 scroll-smooth ${activeTab === 'home' && secondaryView === 'none' ? 'block' : 'hidden'}`}>
            <HomeView
              user={user}
              incidents={incidents}
              selectedCity={selectedCity}
              onNavigateTab={setActiveTab}
              onOpenSOS={() => setIsSOSOpen(true)}
              onOpenCopilot={() => setSecondaryView('copilot')}
              onOpenExplore={() => setSecondaryView('explore')}
              onVoteIncident={handleVoteIncident}
              onShareIncident={setSharedIncident}
            />
          </div>

          <div className={`h-full w-full overflow-y-auto px-3 py-3 scroll-smooth ${activeTab === 'map' && secondaryView === 'none' ? 'block' : 'hidden'}`}>
            <MapView
              incidents={incidents}
              selectedCity={selectedCity}
              onVoteIncident={handleVoteIncident}
              onShareIncident={setSharedIncident}
              onOpenReport={() => setActiveTab('report')}
            />
          </div>

          <div className={`h-full w-full overflow-y-auto px-3 py-3 scroll-smooth ${activeTab === 'report' && secondaryView === 'none' ? 'block' : 'hidden'}`}>
            <ReportView
              selectedCity={selectedCity}
              onReportSuccess={() => {
                refreshAppData();
                setActiveTab('home');
              }}
            />
          </div>

          <div className={`h-full w-full overflow-y-auto px-3 py-3 scroll-smooth ${activeTab === 'alerts' && secondaryView === 'none' ? 'block' : 'hidden'}`}>
            <AlertsView selectedCity={selectedCity} />
          </div>

          <div className={`h-full w-full overflow-y-auto px-3 py-3 scroll-smooth ${activeTab === 'profile' && secondaryView === 'none' ? 'block' : 'hidden'}`}>
            <ProfileView 
              user={user} 
              onUserDataChanged={refreshAppData} 
              onOpenFounderDashboard={isSuperFounder ? () => setSecondaryView('founder') : undefined}
            />
          </div>

        </main>

        {/* Fixed Bottom Navigation */}
        <BottomNav
          activeTab={activeTab}
          onTabChange={(tab) => {
            setSecondaryView('none');
            setActiveTab(tab);
            refreshAppData();
          }}
          unreadAlertsCount={unreadNotifsCount}
        />

      </div>

      {/* Global Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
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

    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
