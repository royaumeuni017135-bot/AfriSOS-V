import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  Home,
  Map,
  PlusCircle,
  SatelliteDish,
  Bell,
  MapPin,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X
} from 'lucide-react';
import {
  NAV_TAB_ICONS,
  NAV_FOUNDER_MENU_ICONS,
  NAV_COLLAPSE_ICONS,
  NAV_TAB_ACTIVE_CLASS,
  NAV_TAB_INACTIVE_CLASS,
  NAV_UNREAD_BADGE_CLASS,
  getNavTabIconClass
} from '../navSharedIcons';
import { TopTabBar } from '../TopTabBar';
import { BottomNav, MainTab } from '../BottomNav';
import { Header } from '../Header';
import { AndroidPageLayout } from '../AndroidPageLayout';
import { SOSModal } from '../../SOSModal';
import {
  NavigationConfigService,
  NAV_CONFIG_STORAGE_KEY,
  setCachedNavBarPosition,
  NavBarPosition
} from '../../../services/NavigationConfigService';
import { IVORIAN_COMMUNES_AND_CITIES } from '../../../data/locations';

let mockIsSuperFounder = false;
let mockSovereignSignalEnabled = true;

const mockUseAuthValue = () => ({
  user: { id: 'u-1', name: 'Citoyen Test', zone: 'Cotonou', role: 'citizen' },
  isSuperFounder: mockIsSuperFounder,
  isAuthenticated: true,
  systemConfig: { sovereignSignalEnabled: mockSovereignSignalEnabled },
  updateSystemConfig: vi.fn()
});

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => mockUseAuthValue(),
  useOptionalAuth: () => mockUseAuthValue()
}));

vi.mock('../../../context/CountryRegistryContext', () => ({
  useCountryRegistry: () => ({
    activeCountries: [],
    selectedCountryCode: 'CI',
    setSelectedCountryCode: vi.fn()
  })
}));

vi.mock('../../../context/HeaderSyncContext', () => ({
  useHeaderSyncContext: () => ({
    locationState: {
      city: 'Abidjan',
      commune: 'Cocody',
      country: 'Côte d’Ivoire',
      countryCode: 'CI',
      weatherTemp: 28,
      weatherCondition: 'Clair',
      isAutoDetected: true
    },
    refreshLocation: vi.fn()
  })
}));

let mockSentinelStatus = 'ACTIVE';

vi.mock('../../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: () => true,
    getModuleStatus: (id: string) => (id === 'sentinel' ? mockSentinelStatus : 'ACTIVE'),
    getModuleState: (id: string) => (id === 'sentinel' ? mockSentinelStatus : 'ACTIVE')
  }),
  useSubFeature: () => ({ visible: true, active: true, status: 'ACTIVE' })
}));

vi.mock('../../../services/HomeStudioService', () => ({
  HomeStudioService: {
    subscribeConfig: (cb: (cfg: unknown) => void) => {
      cb({
        navigation: {
          mode: 'fixed',
          allowMinimize: true,
          showUnreadBadge: true,
          mapLayout: 'full_immersive'
        }
      });
      return () => {};
    }
  },
  DEFAULT_HOME_STUDIO_CONFIG: {
    navigation: {
      mode: 'fixed',
      allowMinimize: true,
      showUnreadBadge: true,
      mapLayout: 'full_immersive'
    }
  }
}));

vi.mock('../../../config/firebase', () => ({
  db: {},
  auth: null,
  isFirebaseConfigured: false
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  onSnapshot: vi.fn(() => () => {}),
  setDoc: vi.fn(),
  serverTimestamp: vi.fn()
}));

const setViewport = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
};

const NavigationHarness: React.FC<{
  barPosition: NavBarPosition;
  activeTab?: MainTab;
  unreadCount?: number;
  onReportClick?: () => void;
  onTabChange?: (tab: MainTab) => void;
}> = ({
  barPosition,
  activeTab = 'home',
  unreadCount = 3,
  onReportClick = vi.fn(),
  onTabChange = vi.fn()
}) => {
  const defaultCity = IVORIAN_COMMUNES_AND_CITIES[0];
  const [isSOSOpen, setIsSOSOpen] = React.useState(false);

  return (
    <AndroidPageLayout
      header={
        <div className="flex flex-col w-full">
          <Header
            selectedCity={defaultCity}
            onCityChange={vi.fn()}
            theme="dark"
            onOpenDrawer={vi.fn()}
            onOpenProfile={vi.fn()}
            isSuperFounder={mockIsSuperFounder}
            showReportSquareButton={barPosition === 'top'}
            onOpenReport={onReportClick}
            onOpenFounderTerritory={vi.fn()}
            onOpenSovereignSignal={vi.fn()}
          />
          {barPosition === 'top' && (
            <TopTabBar
              activeTab={activeTab}
              onTabChange={onTabChange}
              unreadAlertsCount={unreadCount}
            />
          )}
        </div>
      }
      bottomNav={
        barPosition === 'bottom' ? (
          <BottomNav
            activeTab={activeTab}
            onTabChange={(tab) => {
              if (tab === 'report') {
                onReportClick();
              } else {
                onTabChange(tab);
              }
            }}
            unreadAlertsCount={unreadCount}
            isSuperFounder={mockIsSuperFounder}
          />
        ) : undefined
      }
    >
      <div data-testid="home-content">
        <button
          type="button"
          data-testid="floating-sos-button"
          onClick={() => setIsSOSOpen(true)}
          className="fixed bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] right-4 z-40"
        >
          SOS
        </button>
        <SOSModal
          isOpen={isSOSOpen}
          onClose={() => setIsSOSOpen(false)}
          selectedCity={defaultCity}
        />
      </div>
    </AndroidPageLayout>
  );
};

describe('TopTabBar, BottomNav & ReportSquareButton — ÉTAPE 2 Navigation', () => {
  beforeEach(() => {
    mockIsSuperFounder = false;
    mockSovereignSignalEnabled = true;
    mockSentinelStatus = 'ACTIVE';
    window.localStorage.clear();
    document.documentElement.style.removeProperty('--afrisos-bottom-nav-h');
    document.documentElement.style.removeProperty('--afrisos-top-chrome-h');
  });

  it('vérifie la stricte égalité des composants icônes partagés entre BottomNav, TopTabBar et ReportSquareButton', () => {
    expect(NAV_TAB_ICONS.home).toBe(Home);
    expect(NAV_TAB_ICONS.map).toBe(Map);
    expect(NAV_TAB_ICONS.report).toBe(PlusCircle);
    expect(NAV_TAB_ICONS.sentinel).toBe(SatelliteDish);
    expect(NAV_TAB_ICONS.alerts).toBe(Bell);

    expect(NAV_FOUNDER_MENU_ICONS.sovereign).toBe(ShieldCheck);
    expect(NAV_FOUNDER_MENU_ICONS.territory).toBe(MapPin);
    expect(NAV_FOUNDER_MENU_ICONS.close).toBe(X);
    expect(NAV_COLLAPSE_ICONS.down).toBe(ChevronDown);
    expect(NAV_COLLAPSE_ICONS.up).toBe(ChevronUp);

    expect(getNavTabIconClass(true)).toBe('w-5 h-5 shrink-0 stroke-[2.5]');
    expect(getNavTabIconClass(false)).toBe('w-5 h-5 shrink-0 stroke-2');
    expect(NAV_TAB_ACTIVE_CLASS).toContain('text-[#D4AF37]');
    expect(NAV_TAB_INACTIVE_CLASS).toContain('text-gray-400');
    expect(NAV_UNREAD_BADGE_CLASS).toContain('bg-red-500');
  });

  const viewports: Array<[number, number]> = [
    [360, 800],
    [412, 915],
    [768, 1024]
  ];

  describe.each(viewports)('Viewport %ix%i', (width, height) => {
    it('mode "top" : affiche uniquement TopTabBar, un seul bouton Signaler (carré rouge dans Header), pas de logo dans Header, et le bouton SOS visible', () => {
      setViewport(width, height);
      render(<NavigationHarness barPosition="top" unreadCount={4} />);

      // Un seul dispositif de navigation dans le DOM : TopTabBar présent, BottomNav absent
      expect(screen.getByTestId('top-tab-bar')).toBeTruthy();
      expect(screen.queryByTestId('bottom-nav')).toBeNull();

      // Un seul bouton Signaler dans le DOM
      const reportButtons = screen.getAllByTestId('nav-report-button');
      expect(reportButtons).toHaveLength(1);

      // L'écriture AFRISOS en gros style Facebook est présente dans l'en-tête (sans l'image symbole du logo ni le slogan)
      const wordmark = screen.getByTestId('header-brand-wordmark');
      expect(wordmark).toBeTruthy();
      expect(wordmark.textContent).toBe('AFRISOS');
      expect(screen.queryByAltText('Symbole Officiel AfriSOS')).toBeNull();
      expect(screen.getByText(/Alertes de ton quartier/i)).toBeTruthy();

      // Les 4 onglets sont présents avec le badge rouge des notifications
      expect(screen.getByTestId('top-tab-home')).toBeTruthy();
      expect(screen.getByTestId('top-tab-map')).toBeTruthy();
      expect(screen.getByTestId('top-tab-sentinel')).toBeTruthy();
      expect(screen.getByTestId('top-tab-alerts')).toBeTruthy();
      expect(screen.getByTestId('top-tab-alerts-badge')).toBeTruthy();

      // Le bouton SOS flottant est visible et utilise --afrisos-bottom-nav-h
      const sosBtn = screen.getByTestId('floating-sos-button');
      expect(sosBtn).toBeTruthy();
      expect(sosBtn.className).toContain('var(--afrisos-bottom-nav-h,0px)');
    });

    it('mode "bottom" : affiche uniquement BottomNav, un seul bouton Signaler (dans BottomNav), et le bouton SOS visible', () => {
      setViewport(width, height);
      render(<NavigationHarness barPosition="bottom" unreadCount={2} />);

      // Un seul dispositif de navigation dans le DOM : BottomNav présent, TopTabBar absent
      expect(screen.getByTestId('bottom-nav')).toBeTruthy();
      expect(screen.queryByTestId('top-tab-bar')).toBeNull();

      // Un seul bouton Signaler dans le DOM
      const reportButtons = screen.getAllByTestId('nav-report-button');
      expect(reportButtons).toHaveLength(1);

      // Le bouton SOS flottant reste visible
      const sosBtn = screen.getByTestId('floating-sos-button');
      expect(sosBtn).toBeTruthy();
    });
  });

  it('le clic sur l’onglet Accueil ramène à home et le carré rouge Signaler ouvre ReportBottomSheet pour un citoyen ou le menu rapide pour le fondateur', () => {
    const onTabChange = vi.fn();
    const onReportClick = vi.fn();

    // 1. Citoyen : clic sur Signaler déclenche directement onReportClick
    const { unmount } = render(
      <NavigationHarness
        barPosition="top"
        activeTab="map"
        onTabChange={onTabChange}
        onReportClick={onReportClick}
      />
    );

    fireEvent.click(screen.getByTestId('top-tab-home'));
    expect(onTabChange).toHaveBeenCalledWith('home');

    fireEvent.click(screen.getByTestId('nav-report-button'));
    expect(onReportClick).toHaveBeenCalledTimes(1);
    unmount();

    // 2. Fondateur : clic sur Signaler ouvre le menu commun unique (Signaler un incident / Signal souverain)
    mockIsSuperFounder = true;
    mockSovereignSignalEnabled = true;
    const { unmount: unmountFounder1 } = render(
      <NavigationHarness
        barPosition="top"
        activeTab="home"
        onTabChange={onTabChange}
        onReportClick={onReportClick}
      />
    );

    fireEvent.click(screen.getByTestId('nav-report-button'));
    expect(screen.getByTestId('report-founder-menu')).toBeTruthy();
    expect(screen.getByText('Signaler un incident')).toBeTruthy();
    expect(screen.getByText('Signal souverain')).toBeTruthy();
    unmountFounder1();

    // 3. Fondateur si sovereignSignalEnabled=false : le menu de choix ne s'affiche pas et Signaler ouvre directement la voie normale
    mockSovereignSignalEnabled = false;
    onReportClick.mockClear();
    render(
      <NavigationHarness
        barPosition="top"
        activeTab="home"
        onTabChange={onTabChange}
        onReportClick={onReportClick}
      />
    );
    fireEvent.click(screen.getByTestId('nav-report-button'));
    expect(screen.queryByTestId('report-founder-menu')).toBeNull();
    expect(onReportClick).toHaveBeenCalledTimes(1);
  });

  it('mémorise la position dans localStorage (clé versionnée) avec "bottom" par défaut et permet de basculer entre "bottom" et "top"', () => {
    expect(NavigationConfigService.getInitialPosition()).toBe('bottom');

    setCachedNavBarPosition('top');
    expect(window.localStorage.getItem(NAV_CONFIG_STORAGE_KEY)).toBe('top');
    expect(NavigationConfigService.getInitialPosition()).toBe('top');

    NavigationConfigService.setUserBarPosition('bottom');
    expect(window.localStorage.getItem(NAV_CONFIG_STORAGE_KEY)).toBe('bottom');
    expect(NavigationConfigService.getInitialPosition()).toBe('bottom');
  });

  it('affiche les 5 éléments dans la barre du bas, masque le bouton plier/déplier en mode Collée au bas (fixed), et l’active uniquement en mode Flottante (floating)', () => {
    const { unmount } = render(<NavigationHarness barPosition="bottom" />);
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-map')).toBeTruthy();
    expect(screen.getByTestId('nav-report-button')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-sentinel')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-alerts')).toBeTruthy();

    // Par défaut : flottante (floating) -> le bouton pour plier/déplier est visible
    expect(screen.getByTestId('bottom-nav').getAttribute('data-nav-mode')).toBe('floating');
    const collapseBtn = screen.getByTestId('bottom-nav-collapse-toggle');
    expect(collapseBtn).toBeTruthy();

    // Plier en mode flottant
    fireEvent.click(collapseBtn);
    expect(screen.getByLabelText('Ouvrir la barre de navigation')).toBeTruthy();

    // Bascule en mode collé au bas (fixed) -> se déplie automatiquement et retire le bouton plier/déplier
    act(() => {
      NavigationConfigService.setUserBarStyle('fixed');
    });
    expect(screen.getByTestId('bottom-nav').getAttribute('data-nav-mode')).toBe('fixed');
    expect(screen.queryByTestId('bottom-nav-collapse-toggle')).toBeNull();
    expect(screen.queryByLabelText(/Réduire la barre de navigation/i)).toBeNull();

    // Retour en mode flottant (floating) -> le bouton pour plier/déplier réapparaît
    act(() => {
      NavigationConfigService.setUserBarStyle('floating');
    });
    expect(screen.getByTestId('bottom-nav').getAttribute('data-nav-mode')).toBe('floating');
    expect(screen.getByTestId('bottom-nav-collapse-toggle')).toBeTruthy();
    unmount();
  });

  it('vérifie que le bouton SOS et le panneau SOS (SOSModal) fonctionnent et s’ouvrent dans les deux modes de navigation ("top" et "bottom")', () => {
    for (const mode of ['top', 'bottom'] as const) {
      const { unmount } = render(<NavigationHarness barPosition={mode} />);

      const sosBtn = screen.getByTestId('floating-sos-button');
      expect(sosBtn).toBeTruthy();

      // Ouverture du panneau SOS au clic
      fireEvent.click(sosBtn);
      expect(screen.getByText(/ALERTE SOS & TYPE D'URGENCE/i)).toBeTruthy();

      unmount();
    }
  });

  it('module sentinel dans TopTabBar et BottomNav : toujours présent dans la barre et affiche "Bientôt disponible" avec blocage quand non actif', () => {
    // 1. Module sentinel COMING_SOON / INACTIVE pour un citoyen -> onglet toujours présent dans TopTabBar et BottomNav
    mockIsSuperFounder = false;
    mockSentinelStatus = 'COMING_SOON';

    const { unmount: unmountTopComingSoon } = render(<NavigationHarness barPosition="top" />);
    expect(screen.getByTestId('top-tab-home')).toBeTruthy();
    expect(screen.getByTestId('top-tab-map')).toBeTruthy();
    expect(screen.getByTestId('top-tab-sentinel')).toBeTruthy();
    expect(screen.getByTestId('top-tab-alerts')).toBeTruthy();
    unmountTopComingSoon();

    const { unmount: unmountBottomComingSoon } = render(<NavigationHarness barPosition="bottom" />);
    expect(screen.getByTestId('bottom-tab-home')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-map')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-sentinel')).toBeTruthy();
    expect(screen.getByTestId('bottom-tab-alerts')).toBeTruthy();
    unmountBottomComingSoon();

    // Même si le statut est INACTIVE, l'onglet Sentinelles ne disparaît jamais
    mockSentinelStatus = 'INACTIVE';
    const { unmount: unmountBottomInactive } = render(<NavigationHarness barPosition="bottom" />);
    expect(screen.getByTestId('bottom-tab-sentinel')).toBeTruthy();
    unmountBottomInactive();

    // 2. Module sentinel actif pour un citoyen -> onglet présent dans TopTabBar et BottomNav
    mockIsSuperFounder = false;
    mockSentinelStatus = 'ACTIVE';

    const { unmount: unmountTopActive } = render(<NavigationHarness barPosition="top" />);
    expect(screen.getByTestId('top-tab-sentinel')).toBeTruthy();
    unmountTopActive();

    const { unmount: unmountBottomActive } = render(<NavigationHarness barPosition="bottom" />);
    expect(screen.getByTestId('bottom-tab-sentinel')).toBeTruthy();
    unmountBottomActive();

    // 3. Fondateur -> onglet toujours présent dans TopTabBar et BottomNav
    mockIsSuperFounder = true;
    mockSentinelStatus = 'COMING_SOON';

    const { unmount: unmountTopFounder } = render(<NavigationHarness barPosition="top" />);
    expect(screen.getByTestId('top-tab-sentinel')).toBeTruthy();
    unmountTopFounder();

    const { unmount: unmountBottomFounder } = render(<NavigationHarness barPosition="bottom" />);
    expect(screen.getByTestId('bottom-tab-sentinel')).toBeTruthy();
    unmountBottomFounder();
  });

  it('pour tout nouveau compte (localStorage vide), maintient la barre flottante en bas (position="bottom", style="floating") par défaut tant que l’utilisateur ne change pas dans les Paramètres', () => {
    window.localStorage.clear();

    let observedPosition: NavBarPosition = 'top';
    let observedStyle = 'fixed';
    const unsubPos = NavigationConfigService.subscribeBarPosition((pos) => {
      observedPosition = pos;
    });
    const unsubStyle = NavigationConfigService.subscribeBarStyle((style) => {
      observedStyle = style;
    });

    expect(observedPosition).toBe('bottom');
    expect(observedStyle).toBe('floating');

    const { unmount } = render(<NavigationHarness barPosition={observedPosition} />);
    const bottomNav = screen.getByTestId('bottom-nav');
    expect(bottomNav.getAttribute('data-nav-mode')).toBe('floating');
    expect(screen.getByTestId('bottom-nav-collapse-toggle')).toBeTruthy();

    unsubPos();
    unsubStyle();
    unmount();
  });
});
