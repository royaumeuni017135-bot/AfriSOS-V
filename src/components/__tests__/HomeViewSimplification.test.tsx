import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HomeView } from '../Views/HomeView';
import { SettingsView } from '../Views/SettingsView';
import { Header } from '../Navigation/Header';
import { LeftDrawer } from '../Navigation/LeftDrawer';
import { Alert, CityPreset, SentinelleUser } from '../../types';
import { AlertRepository } from '../../repositories/AlertRepository';
import { getStoredPreferences, savePreferences } from '../../utils/storage';

vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onIdTokenChanged: () => () => {},
  onAuthStateChanged: () => () => {}
}));

vi.mock('firebase/firestore', () => ({
  collection: () => ({}),
  doc: () => ({}),
  query: () => ({}),
  where: () => ({}),
  orderBy: () => ({}),
  onSnapshot: () => () => {},
  getDoc: vi.fn(async () => ({ exists: () => false })),
  getDocs: vi.fn(async () => ({ docs: [] })),
  setDoc: vi.fn(async () => {}),
  addDoc: vi.fn(async () => ({ id: 'mock' })),
  deleteDoc: vi.fn(async () => {})
}));

vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: false,
  isFirestore: () => false,
  auth: { currentUser: { uid: 'citizen_123', email: 'citizen@afrisos.org' } },
  db: {}
}));

let mockTripStatus: 'ACTIVE' | 'COMING_SOON' = 'COMING_SOON';
let mockFamilyStatus: 'ACTIVE' | 'COMING_SOON' | 'INACTIVE' | 'HIDDEN' = 'INACTIVE';
let mockCityAlerts: Alert[] = [];

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleOperationalForCitizen: (id: string) => {
      if (id === 'trip_protection') return mockTripStatus === 'ACTIVE';
      if (id === 'family') return mockFamilyStatus === 'ACTIVE';
      return true;
    },
    isModuleVisible: (id: string) => {
      if (id === 'family') return mockFamilyStatus !== 'INACTIVE' && mockFamilyStatus !== 'HIDDEN';
      return true;
    },
    getModuleStatus: (id: string) => {
      if (id === 'trip_protection') return mockTripStatus;
      if (id === 'family') return mockFamilyStatus;
      return 'ACTIVE';
    },
    isModuleCitizenVisible: () => true,
    getModule: (id: string) => {
      if (id === 'family') {
        return {
          id: 'family',
          status: mockFamilyStatus,
          isCitizenVisible: mockFamilyStatus !== 'INACTIVE' && mockFamilyStatus !== 'HIDDEN',
          showInDrawer: true
        };
      }
      return undefined;
    },
    getParentModule: () => undefined
  }),
  useSubFeature: () => ({ visible: true, active: true, status: 'ACTIVE' })
}));

vi.mock('../../context/CountryRegistryContext', () => ({
  useCountryRegistry: () => ({
    visibleCountriesList: [
      {
        code: 'CI',
        name: "Côte d'Ivoire",
        flag: '🇨🇮',
        active: true,
        status: 'ACTIVE',
        availableCitiesCount: 24,
        region: "Afrique de l'Ouest"
      }
    ]
  })
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    isGuest: false,
    user: {
      id: 'citizen_123',
      name: 'Citoyen Test',
      email: 'citizen@afrisos.org'
    },
    firebaseUser: { uid: 'citizen_123', email: 'citizen@afrisos.org' },
    triggerAuthRequiredModal: vi.fn(),
    systemConfig: {}
  })
}));

vi.mock('../../hooks/useUnifiedFeed', () => ({
  useUnifiedFeed: () => ({
    feedItems: [
      {
        id: 'pub-video-1',
        itemType: 'PUBLICATION',
        title: 'Circulation dense sur le boulevard',
        content: 'Ralentissement observé',
        locationName: 'Cocody, Abidjan',
        timeAgo: 'Il y a 10 min',
        badgeLabel: '🎥 Vidéo citoyenne',
        badgeType: 'info',
        isCritical: false,
        isNearby: true,
        status: 'ACTIVE',
        mediaType: 'VIDEO',
        mediaUrl: 'https://example.com/traffic.mp4',
        publicationData: {
          id: 'pub-video-1',
          authorId: 'user_2',
          authorName: 'Koffi',
          caption: 'Circulation dense sur le boulevard',
          mediaType: 'VIDEO',
          mediaUrl: 'https://example.com/traffic.mp4',
          createdAt: new Date().toISOString(),
          status: 'PUBLISHED',
          visibility: 'PUBLIC',
          likesCount: 3,
          likedBy: [],
          commentsCount: 1,
          comments: [],
          reportCount: 0,
          reportedBy: []
        }
      }
    ],
    criticalIncidents: []
  })
}));

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  country: 'CI',
  flag: '🇨🇮',
  lat: 5.36,
  lng: -4.008,
  zoom: 12,
  districts: ['Cocody', 'Plateau']
};

const mockUser = {
  id: 'citizen_123',
  name: 'Citoyen Test',
  email: 'citizen@afrisos.org',
  city: 'Abidjan',
  district: 'Cocody',
  reputationScore: 100,
  badges: [],
  emergencyContacts: [],
  joinedAt: new Date().toISOString()
} as unknown as SentinelleUser;

describe('Étape 1 : Simplification de l’Accueil (mobile 390px, PC 980px et 1440px)', () => {
  beforeEach(() => {
    mockTripStatus = 'COMING_SOON';
    mockFamilyStatus = 'HIDDEN';
    mockCityAlerts = [];
    localStorage.clear();
    AlertRepository.saveAll([]);
  });

  it('affiche le titre AFRISOS écrit en gros style Facebook dans l’en-tête, garde la section Zone sur l’en-tête pour l’affichage PC (hidden desktop:flex) et dans le menu latéral sur mobile entre le profil et Sécurité & Vigilance', () => {
    const onCityChange = vi.fn();
    const { container } = render(
      <>
        <Header
          selectedCity={mockCity}
          onCityChange={onCityChange}
          activeAlertsCount={0}
          theme="dark"
          showReportSquareButton={true}
          onOpenReport={vi.fn()}
        />
        <LeftDrawer
          isOpen={true}
          onClose={vi.fn()}
          user={mockUser}
          selectedCity={mockCity}
          onCityChange={onCityChange}
          theme="dark"
          onOpenProfile={vi.fn()}
          onOpenMonetization={vi.fn()}
          onOpenPro={vi.fn()}
          onOpenSettings={vi.fn()}
          onOpenMap={vi.fn()}
          onOpenTripProtection={vi.fn()}
        />
      </>
    );

    const wordmark = screen.getByTestId('header-brand-wordmark');
    expect(wordmark).toBeTruthy();
    expect(wordmark.textContent).toBe('AFRISOS');
    expect(wordmark.className).toContain('text-xl');
    expect(screen.getByTestId('nav-report-button')).toBeTruthy();

    // 1. Sur PC, la section Zone est toujours sur l'en-tête (hidden desktop:flex)
    const headerZoneSection = screen.getByTestId('header-zone-section');
    expect(headerZoneSection).toBeTruthy();
    expect(headerZoneSection.className).toContain('hidden');
    expect(headerZoneSection.className).toContain('desktop:flex');

    const headerZoneBtn = screen.getByTestId('header-zone-button');
    fireEvent.click(headerZoneBtn);
    const headerZoneModal = screen.getByTestId('header-zone-modal');
    expect(headerZoneModal).toBeTruthy();
    expect(headerZoneModal.textContent).toContain("Territoire & Zone d'Opération");
    fireEvent.click(screen.getByLabelText('Fermer'));

    // 2. Sur mobile, le bouton Zone est dans le menu latéral entre le profil et la section SÉCURITÉ & VIGILANCE
    const drawerZoneSection = screen.getByTestId('drawer-zone-section');
    const drawerSecuritySection = screen.getByTestId('drawer-security-section');
    expect(
      drawerZoneSection.compareDocumentPosition(drawerSecuritySection) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    const zoneBtn = screen.getByTestId('drawer-zone-button');
    fireEvent.click(zoneBtn);

    const zoneModal = screen.getByTestId('drawer-zone-modal');
    expect(zoneModal).toBeTruthy();
    expect(zoneModal.textContent).toContain("Territoire & Zone d'Opération");
    expect(zoneModal.textContent).toContain('Communes du Grand Abidjan');
  });

  it('affiche les Actions Rapides sans Carte (remplacée par Cercle familial qui reste en HIDDEN pour la bêta sans laisser d’espace vide, puis visible à l’activation) à 390px, 980px et 1440px', () => {
    const onNavigateTab = vi.fn();
    const onOpenTripProtection = vi.fn();
    const onOpenFamily = vi.fn();
    const onOpenServices = vi.fn();
    const onOpenCopilot = vi.fn();

    // Par défaut, les Actions Rapides sont désactivées
    expect(getStoredPreferences().quickActionsEnabled).toBe(false);
    const { unmount: unmountDefaultDisabled } = render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={onNavigateTab}
        onOpenSOS={vi.fn()}
        onOpenCopilot={onOpenCopilot}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={onOpenTripProtection}
        onOpenFamily={onOpenFamily}
        onOpenServices={onOpenServices}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );
    expect(screen.queryByTestId('home-quick-actions')).toBeNull();
    unmountDefaultDisabled();

    // Une fois activées dans les paramètres
    savePreferences({ quickActionsEnabled: true });

    for (const width of [390, 980, 1440]) {
      window.innerWidth = width;
      window.innerHeight = 844;
      window.dispatchEvent(new Event('resize'));

      // 1. Pour la bêta, Cercle familial est en HIDDEN : pas d'espace vide ni de bouton Carte dans Actions Rapides
      mockFamilyStatus = 'HIDDEN';
      const { unmount } = render(
        <HomeView
          user={mockUser}
          incidents={[]}
          selectedCity={mockCity}
          onNavigateTab={onNavigateTab}
          onOpenSOS={vi.fn()}
          onOpenCopilot={onOpenCopilot}
          onOpenExplore={vi.fn()}
          onOpenTripProtection={onOpenTripProtection}
          onOpenFamily={onOpenFamily}
          onOpenServices={onOpenServices}
          onVoteIncident={vi.fn()}
          onShareIncident={vi.fn()}
        />
      );

      const quickActionsRow = screen.getByTestId('home-quick-actions-row');
      expect(quickActionsRow).toBeTruthy();

      // Aucun bouton Carte, Photo terrain, Vidéo terrain, Signaler ni Cercle familial dans Actions Rapides en bêta
      expect(quickActionsRow.textContent).not.toContain('Carte');
      expect(screen.queryByText('Photo terrain')).toBeNull();
      expect(screen.queryByText('Vidéo terrain')).toBeNull();
      expect(screen.queryByText('Signaler')).toBeNull();
      expect(screen.queryByText('Cercle familial')).toBeNull();

      // Aucun espace vide : exactement 3 boutons enfants dans la rangée (Mon trajet, Services & Dépannage, Raphaël IA)
      expect(quickActionsRow.children).toHaveLength(3);

      // Mon trajet partage la même source de vérité que Protection de Trajet
      const monTrajetBtn = screen.getByText('Mon trajet').closest('button')!;
      expect(monTrajetBtn).toBeTruthy();
      expect(screen.getByText('Bientôt')).toBeTruthy();
      fireEvent.click(monTrajetBtn);
      expect(onOpenTripProtection).toHaveBeenCalled();

      // Services & Dépannage
      const servicesBtn = screen.getByText('Services & Dépannage').closest('button')!;
      expect(servicesBtn).toBeTruthy();
      fireEvent.click(servicesBtn);
      expect(onOpenServices).toHaveBeenCalled();

      // Raphaël IA intact
      const raphaelBtn = screen.getByText('Raphaël IA').closest('button')!;
      fireEvent.click(raphaelBtn);
      expect(onOpenCopilot).toHaveBeenCalled();

      unmount();

      // 2. Lorsque le Fondateur passe Cercle familial en ACTIVE, il apparaît à la place de Carte (4 boutons)
      mockFamilyStatus = 'ACTIVE';
      const { unmount: unmountWithFamily } = render(
        <HomeView
          user={mockUser}
          incidents={[]}
          selectedCity={mockCity}
          onNavigateTab={onNavigateTab}
          onOpenSOS={vi.fn()}
          onOpenCopilot={onOpenCopilot}
          onOpenExplore={vi.fn()}
          onOpenTripProtection={onOpenTripProtection}
          onOpenFamily={onOpenFamily}
          onOpenServices={onOpenServices}
          onVoteIncident={vi.fn()}
          onShareIncident={vi.fn()}
        />
      );

      const quickActionsRowActive = screen.getByTestId('home-quick-actions-row');
      expect(quickActionsRowActive.children).toHaveLength(4);
      expect(quickActionsRowActive.textContent).not.toContain('Carte');

      const familyBtn = screen.getByText('Cercle familial').closest('button')!;
      expect(familyBtn).toBeTruthy();
      fireEvent.click(familyBtn);
      expect(onOpenFamily).toHaveBeenCalled();

      unmountWithFamily();
    }
  });

  it('affiche une alerte officielle en haut de l’accueil uniquement si elle date de moins de 48 h', () => {
    const recentIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString(); // 2h
    const oldIso = new Date(Date.now() - 60 * 3600 * 1000).toISOString(); // 60h (> 48h)

    AlertRepository.saveAll([
      {
        alertId: 'official_old',
        title: 'Ancienne alerte municipale',
        description: 'Plus de 48h',
        type: 'inondation',
        severity: 'critique',
        status: 'ACTIVE',
        location: { lat: 5.36, lng: -4.008, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
        radius: 1000,
        createdAt: oldIso,
        updatedAt: oldIso,
        expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        createdBy: 'official_municipality',
        sourceEventIds: [],
        sourceClusterIds: [],
        engineVersion: '1.0',
        simulation: false,
        confidenceScore: 95,
        riskScore: 90,
        acknowledgedCount: 4
      }
    ]);

    const { unmount } = render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={vi.fn()}
        onOpenSOS={vi.fn()}
        onOpenCopilot={vi.fn()}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={vi.fn()}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );

    expect(screen.queryByTestId('home-official-alert-banner')).toBeNull();
    expect(screen.queryByText('Ancienne alerte municipale')).toBeNull();
    unmount();

    // Maintenant avec une alerte officielle de moins de 48h
    AlertRepository.saveAll([
      {
        alertId: 'official_recent',
        title: 'Alerte météo officielle récente',
        description: 'Moins de 48h',
        type: 'inondation',
        severity: 'critique',
        status: 'ACTIVE',
        location: { lat: 5.36, lng: -4.008, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
        radius: 1000,
        createdAt: recentIso,
        updatedAt: recentIso,
        expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        createdBy: 'official_municipality',
        sourceEventIds: [],
        sourceClusterIds: [],
        engineVersion: '1.0',
        simulation: false,
        confidenceScore: 95,
        riskScore: 90,
        acknowledgedCount: 4
      }
    ]);

    render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={vi.fn()}
        onOpenSOS={vi.fn()}
        onOpenCopilot={vi.fn()}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={vi.fn()}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );

    expect(screen.getByTestId('home-official-alert-banner')).toBeTruthy();
    expect(screen.getByText('Alerte météo officielle récente')).toBeTruthy();
  });

  it('remplace Tendances, Vigilance détaillé et Modules complémentaires par « ● Situation calme » qui ouvre le détail au clic, et affiche « Dans ton quartier » en colonne verticale avec « Le lancement » épinglé et vidéos sans autoplay', () => {
    const { container } = render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={vi.fn()}
        onOpenSOS={vi.fn()}
        onOpenCopilot={vi.fn()}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={vi.fn()}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );

    // Retrait de Tendances et Modules complémentaires
    expect(screen.queryByText(/MODULES COMPLÉMENTAIRES/i)).toBeNull();
    expect(screen.queryByText(/TENDANCES •/i)).toBeNull();

    // Ligne unique « ● Situation calme »
    const statusLine = screen.getByTestId('vigilance-status-line');
    expect(statusLine.textContent).toContain('● Situation calme');

    // Les compteurs ne sont pas affichés avant le clic
    expect(screen.queryByTestId('vigilance-detail-modal')).toBeNull();

    // Un clic ouvre le détail de la vigilance avec Incidents / Perturbations / Critiques
    fireEvent.click(statusLine);
    const modal = screen.getByTestId('vigilance-detail-modal');
    expect(modal).toBeTruthy();
    expect(screen.getByText('Incidents')).toBeTruthy();
    expect(screen.getByText('Perturbations')).toBeTruthy();
    expect(screen.getByText('Critiques')).toBeTruthy();

    // Fil « Dans ton quartier » en colonne verticale sans bloc vide d'annonce épinglée si aucune annonce
    expect(screen.getByText('Dans ton quartier')).toBeTruthy();
    expect(screen.queryByTestId('pinned-launch-announcement')).toBeNull();

    // Vidéo sans autoplay avant clic utilisateur
    const videosBeforeClick = container.querySelectorAll('video');
    expect(videosBeforeClick.length).toBe(1);
    expect(videosBeforeClick[0].hasAttribute('autoplay')).toBe(false);

    // Appui sur le bouton de lecture lance la vidéo
    const playBtn = screen.getByLabelText('Lire la vidéo');
    fireEvent.click(playBtn);
    const videoAfterClick = container.querySelector('video')!;
    expect(videoAfterClick.hasAttribute('controls')).toBe(true);
  });

  it('place le bloc Actions rapides dans les paramètres juste avant la barre de navigation, désactivé par défaut, filtre les modules désactivés et permet de réorganiser les 3 ou 4 éléments', () => {
    localStorage.clear();
    mockTripStatus = 'COMING_SOON';
    mockFamilyStatus = 'HIDDEN';

    const { unmount } = render(
      <SettingsView
        onBack={vi.fn()}
        user={mockUser}
        theme="dark"
        onSelectTheme={vi.fn()}
        textSize="standard"
        onSelectTextSize={vi.fn()}
        fontFamily="inter"
        onSelectFontFamily={vi.fn()}
      />
    );

    const quickActionsSection = screen.getByTestId('settings-quick-actions-section');
    const navPositionSection = screen.getByTestId('settings-nav-position-section');

    // Le bloc Actions rapides est placé juste avant la section Position de la barre de navigation
    expect(
      quickActionsSection.compareDocumentPosition(navPositionSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Désactivé par défaut
    const toggleBtn = screen.getByTestId('settings-quick-actions-toggle');
    expect(toggleBtn.getAttribute('aria-checked')).toBe('false');

    // Cercle familial étant désactivé (HIDDEN), seuls 3 éléments apparaissent (Mon trajet avec Bientôt, Services & Dépannage, Raphaël IA)
    const orderList = screen.getByTestId('settings-quick-actions-order-list');
    expect(orderList.children).toHaveLength(3);
    expect(screen.queryByTestId('settings-quick-action-item-family')).toBeNull();
    expect(screen.getByTestId('settings-quick-action-item-trip_protection').textContent).toContain('Bientôt');

    // L'utilisateur met Raphaël IA en 1er et active les Actions rapides
    fireEvent.click(screen.getByTestId('quick-action-move-first-raphael_ia'));
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-checked')).toBe('true');

    // Vérifie que Raphaël IA est maintenant en 1ère position dans la liste des 3 éléments
    expect(orderList.children[0].getAttribute('data-testid')).toBe('settings-quick-action-item-raphael_ia');

    unmount();

    // À l'accueil, les Actions rapides s'affichent avec Raphaël IA en premier et sans Cercle familial
    const { unmount: unmountHome } = render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={vi.fn()}
        onOpenSOS={vi.fn()}
        onOpenCopilot={vi.fn()}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={vi.fn()}
        onOpenFamily={vi.fn()}
        onOpenServices={vi.fn()}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );

    const homeRow = screen.getByTestId('home-quick-actions-row');
    expect(homeRow.children).toHaveLength(3);
    expect(homeRow.children[0].getAttribute('data-testid')).toBe('home-quick-action-raphael_ia');
    expect(screen.queryByTestId('home-quick-action-family')).toBeNull();
    unmountHome();

    // Si Cercle familial est réaffiché (ACTIVE ou COMING_SOON), les 4 éléments apparaissent et peuvent être réorganisés
    mockFamilyStatus = 'ACTIVE';
    const { unmount: unmountSettings4 } = render(
      <SettingsView
        onBack={vi.fn()}
        user={mockUser}
        theme="dark"
        onSelectTheme={vi.fn()}
        textSize="standard"
        onSelectTextSize={vi.fn()}
        fontFamily="inter"
        onSelectFontFamily={vi.fn()}
      />
    );

    const orderList4 = screen.getByTestId('settings-quick-actions-order-list');
    expect(orderList4.children).toHaveLength(4);
    expect(screen.getByTestId('settings-quick-action-item-family')).toBeTruthy();

    // Mettre Cercle familial en 1er parmi les 4
    fireEvent.click(screen.getByTestId('quick-action-move-first-family'));
    expect(orderList4.children[0].getAttribute('data-testid')).toBe('settings-quick-action-item-family');
    unmountSettings4();

    const { unmount: unmountHome4 } = render(
      <HomeView
        user={mockUser}
        incidents={[]}
        selectedCity={mockCity}
        onNavigateTab={vi.fn()}
        onOpenSOS={vi.fn()}
        onOpenCopilot={vi.fn()}
        onOpenExplore={vi.fn()}
        onOpenTripProtection={vi.fn()}
        onOpenFamily={vi.fn()}
        onOpenServices={vi.fn()}
        onVoteIncident={vi.fn()}
        onShareIncident={vi.fn()}
      />
    );

    const homeRow4 = screen.getByTestId('home-quick-actions-row');
    expect(homeRow4.children).toHaveLength(4);
    expect(homeRow4.children[0].getAttribute('data-testid')).toBe('home-quick-action-family');
    unmountHome4();
  });
});
