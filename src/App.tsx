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
import { SOSModal } from './components/SOSModal';
import { ShareIncidentModal } from './components/ShareIncidentModal';
import { MonetizationDrawer } from './components/MonetizationDrawer';
import { VersionUpdateBanner } from './components/VersionUpdateBanner';
import { OfflineBanner } from './components/OfflineBanner';
import { SplashScreen } from './components/SplashScreen';

import { 
  Incident, 
  CityPreset, 
  SentinelleUser 
} from './types';

import { CITY_PRESETS } from './data/mockData';
import { 
  getStoredIncidents, 
  getStoredUser, 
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

export default function App() {
  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(getStoredTheme());

  // City & Navigation state
  const [selectedCity, setSelectedCity] = useState<CityPreset>(CITY_PRESETS[0]); // Default Abidjan
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [secondaryView, setSecondaryView] = useState<'none' | 'inbox' | 'explore' | 'copilot'>('none');

  // Modals state
  const [isSOSOpen, setIsSOSOpen] = useState(false);
  const [sharedIncident, setSharedIncident] = useState<Incident | null>(null);
  const [isMonetizationOpen, setIsMonetizationOpen] = useState(false);

  // Data state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [user, setUser] = useState<SentinelleUser>(getStoredUser());
  const [unreadNotifsCount, setUnreadNotifsCount] = useState(2);

  // PWA states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [updateAvailable, setUpdateAvailable] = useState<VersionData | null>(null);

  const refreshAppData = () => {
    setIncidents(getStoredIncidents());
    setUser(getStoredUser());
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

    // 2. Load incidents & user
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

  // Handle Voting
  const handleVoteIncident = (incidentId: string, voteType: 'confirm' | 'contest') => {
    const res = voteIncident(incidentId, voteType);
    setIncidents(res.incidents);
    setUser(getStoredUser());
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

  return (
    <div className={`min-h-screen w-full transition-colors font-sans ${
      theme === 'dark' ? 'bg-[#0B0F17] text-gray-100' : 'bg-[#FBF9F5] text-gray-900'
    }`}>
      
      {/* App Launch Splash Screen */}
      <SplashScreen />

      {/* Offline Status Indicator */}
      <OfflineBanner />

      {/* PWA Version Update Banner */}
      {updateAvailable && (
        <VersionUpdateBanner
          versionData={updateAvailable}
          onApplyUpdate={applyVersionUpdate}
        />
      )}

      {/* Main Container - Optimized naturally for Android mobile widths (360px - 480px + fluid) */}
      <div className="w-full max-w-lg mx-auto min-h-screen flex flex-col relative">
        
        {/* Top Sticky Header */}
        <Header
          selectedCity={selectedCity}
          onCityChange={setSelectedCity}
          unreadNotifsCount={unreadNotifsCount}
          onOpenInbox={() => setSecondaryView('inbox')}
          onOpenCopilot={() => setSecondaryView('copilot')}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          deferredPrompt={deferredPrompt}
          onInstallPwa={handleInstallPwa}
        />

        {/* Main Content View Switcher */}
        <main className="flex-1 px-3 py-3 w-full overflow-x-hidden">
          
          {/* Secondary Views Overlays */}
          {secondaryView === 'inbox' ? (
            <InboxView onBack={() => {
              setSecondaryView('none');
              refreshAppData();
            }} />
          ) : secondaryView === 'explore' ? (
            <ExploreView
              selectedCity={selectedCity}
              onOpenMonetization={() => setIsMonetizationOpen(true)}
              onBack={() => setSecondaryView('none')}
            />
          ) : secondaryView === 'copilot' ? (
            <CopilotView
              incidents={incidents}
              selectedCity={selectedCity}
              onBack={() => setSecondaryView('none')}
            />
          ) : (
            <>
              {/* Primary Tabs */}
              {activeTab === 'home' && (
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
              )}

              {activeTab === 'map' && (
                <MapView
                  incidents={incidents}
                  selectedCity={selectedCity}
                  onVoteIncident={handleVoteIncident}
                  onShareIncident={setSharedIncident}
                  onOpenReport={() => setActiveTab('report')}
                />
              )}

              {activeTab === 'report' && (
                <ReportView
                  selectedCity={selectedCity}
                  onReportSuccess={() => {
                    refreshAppData();
                    setActiveTab('home');
                  }}
                />
              )}

              {activeTab === 'alerts' && (
                <AlertsView selectedCity={selectedCity} />
              )}

              {activeTab === 'profile' && (
                <ProfileView user={user} onUserDataChanged={refreshAppData} />
              )}
            </>
          )}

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
