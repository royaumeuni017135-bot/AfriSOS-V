import "@testing-library/jest-dom";
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileView } from '../Views/ProfileView';
import { GUEST_USER } from '../../context/AuthContext';
import {
  saveTheme,
  saveFontFamily,
  saveTextSize,
  savePreferences,
  getStoredTheme,
  getStoredFontFamily,
  getStoredTextSize,
  getStoredPreferences,
  buildCurrentUserPreferences,
  restoreOrInitCloudSettings
} from '../../utils/storage';
import { NavigationConfigService } from '../../services/NavigationConfigService';

let mockIsGuest = true;
let mockHeaderLocation: {
  locationStatus: string;
  detectedCommune: string | null;
  detectedMetropole: string | null;
} = {
  locationStatus: 'UNAVAILABLE',
  detectedCommune: null,
  detectedMetropole: null
};

vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onIdTokenChanged: () => () => {},
  onAuthStateChanged: () => () => {}
}));

vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: true,
  isFirestore: () => false,
  auth: { currentUser: { uid: 'user_cloud_1', displayName: 'Citoyen Connecté' } },
  db: null
}));

vi.mock('../../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../context/AuthContext')>();
  return {
    ...actual,
    useAuth: () => ({
      isGuest: mockIsGuest,
      isAuthenticated: !mockIsGuest,
      user: mockIsGuest
        ? actual.GUEST_USER
        : { id: 'user_cloud_1', name: 'Citoyen Connecté', email: 'citoyen@example.com', city: '', district: '' },
      firebaseUser: mockIsGuest ? null : { uid: 'user_cloud_1', email: 'citoyen@example.com' },
      updateUserProfile: vi.fn().mockResolvedValue(true),
      signInWithGoogle: vi.fn(),
      signInWithApple: vi.fn(),
      signOutUser: vi.fn(),
      executeSignOut: vi.fn(),
      triggerAuthRequiredModal: vi.fn(),
      systemConfig: {}
    })
  };
});

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModule: () => null,
    getModuleStatus: () => 'ACTIVE',
    isModuleCitizenVisible: () => true,
    isModuleActive: () => true,
    isModuleVisible: () => true,
    isModuleOperationalForCitizen: () => true
  }),
  useSubFeature: () => ({ active: true })
}));

vi.mock('../../hooks/useSentinelPass', () => ({
  useSentinelPass: () => ({ active: false, currentLevel: 1, currentXp: 0, nextLevelXp: 100 })
}));

vi.mock('../../hooks/useHeaderSync', () => ({
  useHeaderSync: () => ({
    ...mockHeaderLocation,
    locationText: '📍 Position indisponible',
    coords: null,
    territoryChain: null,
    weatherStatus: 'UNAVAILABLE',
    weatherText: 'Météo indisponible',
    weatherData: null,
    localTimeStr: '12:00',
    alertsStatus: 'AVAILABLE',
    alertsText: 'Aucune alerte majeure',
    activeAlertsCount: 0,
    criticalAlertsCount: 0
  })
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(),
  doc: vi.fn(),
  setDoc: vi.fn().mockResolvedValue(undefined),
  getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
  onSnapshot: vi.fn(() => () => {}),
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
  getDocs: vi.fn().mockResolvedValue({ docs: [] })
}));

describe('Profil — Localisation honnête (Invité & Connecté) et Synchronisation Multi-Appareils des Paramètres', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockIsGuest = true;
    mockHeaderLocation = {
      locationStatus: 'UNAVAILABLE',
      detectedCommune: null,
      detectedMetropole: null
    };
  });

  it('affiche "Indisponible" pour la localisation en mode Invité (ne mentionne jamais Plateau ni Abidjan)', async () => {
    mockIsGuest = true;
    expect(GUEST_USER.city).toBe('');
    expect(GUEST_USER.district).toBe('');

    render(<ProfileView user={GUEST_USER} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });

    const locText = screen.getByTestId('profile-location-text');
    expect(locText.textContent).toBe('Indisponible');
    expect(locText.textContent).not.toContain('Plateau');
    expect(locText.textContent).not.toContain('Abidjan');
  });

  it('pour un utilisateur connecté sans accès GPS, affiche "Indisponible" sans inventer Cocody ou Korhogo, et affiche la vraie position quand le GPS est actif', async () => {
    mockIsGuest = false;
    mockHeaderLocation = {
      locationStatus: 'DENIED',
      detectedCommune: null,
      detectedMetropole: null
    };

    const connectedUser: any = {
      id: 'user_cloud_1',
      name: 'Koffi Citoyen',
      pseudo: 'koffi',
      role: 'USER',
      city: 'Abidjan', // Même si d'anciennes données par défaut existaient sans locationExplicitlySet
      district: 'Cocody',
      points: 10,
      trustScore: 50,
      badges: []
    };

    const { rerender } = render(<ProfileView user={connectedUser} />);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });

    expect(screen.getByTestId('profile-location-text').textContent).toBe('Indisponible');
    expect(screen.getByTestId('profile-public-territory').textContent).toBe('Indisponible');

    // Lorsque l'accès GPS réel est disponible
    mockHeaderLocation = {
      locationStatus: 'AVAILABLE',
      detectedCommune: 'Yopougon',
      detectedMetropole: 'Abidjan'
    };

    rerender(<ProfileView user={{ ...connectedUser }} />);
    expect(screen.getByTestId('profile-location-text').textContent).toBe('Yopougon, Abidjan');
    expect(screen.getByTestId('profile-public-territory').textContent).toBe('Yopougon, Abidjan');
  });

  it('sauvegarde et restaure fidèlement tous les paramètres (thème, police, taille de texte, alertes, barre de navigation) à la reconnexion sur un autre téléphone', () => {
    // 1. L'utilisateur sur le Téléphone A personnalise tous ses paramètres
    saveTheme('dark');
    saveFontFamily('playfair');
    saveTextSize('grand');
    savePreferences({
      soundAlerts: false,
      hapticFeedback: false,
      assistanceNotifs: true,
      emergencyAlerts: true,
      raphaelSummary: false
    });
    NavigationConfigService.setUserBarPosition('top');
    NavigationConfigService.setUserBarStyle('floating');

    const cloudSnapshot = buildCurrentUserPreferences();
    expect(cloudSnapshot.theme).toBe('dark');
    expect(cloudSnapshot.fontFamily).toBe('playfair');
    expect(cloudSnapshot.textSize).toBe('grand');
    expect(cloudSnapshot.navBarPosition).toBe('top');
    expect(cloudSnapshot.navBarStyleV2).toBe('floating');
    expect(cloudSnapshot.appPrefs.soundAlerts).toBe(false);
    expect(cloudSnapshot.appPrefs.hapticFeedback).toBe(false);

    // 2. Simulation d'un nouveau téléphone B (localStorage entièrement remis à zéro)
    window.localStorage.clear();
    expect(getStoredTheme()).toBe('light');
    expect(getStoredFontFamily()).toBe('system');
    expect(getStoredTextSize()).toBe('standard');
    expect(NavigationConfigService.getInitialPosition()).toBe('bottom');
    expect(NavigationConfigService.getInitialStyle()).toBe('fixed');

    // 3. L'utilisateur se reconnecte sur le Téléphone B -> ses préférences Cloud sont appliquées
    restoreOrInitCloudSettings('user_cloud_1', cloudSnapshot);

    expect(getStoredTheme()).toBe('dark');
    expect(getStoredFontFamily()).toBe('playfair');
    expect(getStoredTextSize()).toBe('grand');
    expect(NavigationConfigService.getInitialPosition()).toBe('top');
    expect(NavigationConfigService.getInitialStyle()).toBe('floating');
    expect(getStoredPreferences().soundAlerts).toBe(false);
    expect(getStoredPreferences().hapticFeedback).toBe(false);
    expect(getStoredPreferences().raphaelSummary).toBe(false);
  });
});
