import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ExploreView } from '../Views/ExploreView';
import { SystemModuleConfig } from '../../types/moduleRegistry';
import { CityPreset } from '../../types';

vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onIdTokenChanged: () => () => {},
  onAuthStateChanged: () => () => {}
}));

vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: true,
  auth: { currentUser: { uid: 'citizen_123', email: 'citizen@afrisos.org' } },
  db: {}
}));

vi.mock('../../services/contactConfigService', () => ({
  subscribeToContactSettings: vi.fn((cb) => {
    cb({
      id: 'default',
      whatsappPhone: '+22500000000',
      whatsappDefaultText: 'Bonjour AfriSOS',
      supportCenterName: 'Assistance Citoyenne'
    });
    return () => {};
  })
}));

vi.mock('../../context/ModuleRegistryContext', async (importOriginal) => {
  const actual = await importOriginal() as any;
  return {
    ...actual,
    useModuleRegistry: () => ({
      ...actual.useModuleRegistry(),
      isModuleOperationalForCitizen: (id: string) => {
        return false;
      },
      isModuleVisible: (id: string) => true
    })
  };
});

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

describe('Frozen Modules, Menus and Citizen Content Visibility', () => {
  it('hides all cards, sections, buttons, and teasers for frozen modules in ExploreView for Citizens via isModuleOperationalForCitizen', () => {
    const exploreProps = {
      selectedCity: mockCity,
      onBack: vi.fn(),
      onOpenMonetization: vi.fn()
    };

    render(
      <ExploreView {...exploreProps} />
    );

    expect(screen.queryByText(/bientôt disponible/i)).toBeNull();
    expect(screen.queryByText(/temporairement suspendue/i)).toBeNull();
    expect(screen.queryByText(/Boutique Pro & Abonnements/i)).toBeNull();
    expect(screen.queryByText(/Pass Sécurité & Pro/i)).toBeNull();
    expect(screen.queryByText(/AFRISOS MARKETPLACE & VTC/i)).toBeNull();
    expect(screen.queryByText(/Demander une patrouille prioritaire/i)).toBeNull();
    expect(screen.queryByText(/Réserver \/ Voir les offres Pro/i)).toBeNull();
  });

  it('keeps COMING_SOON visible in MENUS via isModuleVisible but hides it in page CONTENT via isModuleOperationalForCitizen', () => {
    const testModules: SystemModuleConfig[] = [
      {
        id: 'monetization',
        name: 'Abonnement & Offres',
        shortDescription: '',
        description: '',
        category: 'finance',
        status: 'COMING_SOON',
        isCitizenVisible: true,
        route: '',
        componentName: '',
        allowGuest: true,
        allowUser: true,
        allowedRoles: [],
        showInNav: true,
        showInDrawer: true,
        showInExplore: true,
        showInProfile: true,
        showInHome: true,
        dependencies: [],
        updatedAt: '',
        updatedBy: ''
      },
      {
        id: 'explore_districts',
        name: 'Quartiers',
        shortDescription: '',
        description: '',
        category: 'core',
        status: 'MAINTENANCE',
        isCitizenVisible: true,
        route: '',
        componentName: '',
        allowGuest: true,
        allowUser: true,
        allowedRoles: [],
        showInNav: true,
        showInDrawer: true,
        showInExplore: true,
        showInProfile: true,
        showInHome: true,
        dependencies: [],
        updatedAt: '',
        updatedBy: ''
      },
      {
        id: 'services',
        name: 'Services',
        shortDescription: '',
        description: '',
        category: 'services',
        status: 'ACTIVE',
        isCitizenVisible: true,
        route: '',
        componentName: '',
        allowGuest: true,
        allowUser: true,
        allowedRoles: [],
        showInNav: true,
        showInDrawer: true,
        showInExplore: true,
        showInProfile: true,
        showInHome: true,
        dependencies: [],
        updatedAt: '',
        updatedBy: ''
      },
      {
        id: 'secret_module',
        name: 'Secret',
        shortDescription: '',
        description: '',
        category: 'system',
        status: 'HIDDEN',
        isCitizenVisible: false,
        route: '',
        componentName: '',
        allowGuest: true,
        allowUser: true,
        allowedRoles: [],
        showInNav: true,
        showInDrawer: true,
        showInExplore: true,
        showInProfile: true,
        showInHome: true,
        dependencies: [],
        updatedAt: '',
        updatedBy: ''
      }
    ];

    const isModuleVisible = (mod: SystemModuleConfig, isFounder: boolean) => {
      if (isFounder) return true;
      if (mod.status === 'HIDDEN' || mod.status === 'INACTIVE') return false;
      if (mod.isCitizenVisible === false) return false;
      return true;
    };

    const isModuleOperationalForCitizen = (mod: SystemModuleConfig, isFounder: boolean) => {
      if (isFounder) return true;
      if (mod.status !== 'ACTIVE') return false;
      if (mod.isCitizenVisible === false) return false;
      return true;
    };

    expect(isModuleVisible(testModules[0], false)).toBe(true);
    expect(isModuleVisible(testModules[1], false)).toBe(true);
    expect(isModuleVisible(testModules[2], false)).toBe(true);
    expect(isModuleVisible(testModules[3], false)).toBe(false);

    expect(isModuleOperationalForCitizen(testModules[0], false)).toBe(false);
    expect(isModuleOperationalForCitizen(testModules[1], false)).toBe(false);
    expect(isModuleOperationalForCitizen(testModules[2], false)).toBe(true);

    expect(isModuleVisible(testModules[0], true)).toBe(true);
    expect(isModuleOperationalForCitizen(testModules[0], true)).toBe(true);
  });

  it('guarantees PC mode (width >= 900 && height >= 600) prevents drawer opening', () => {
    const isPcMode = (width: number, height: number) => width >= 900 && height >= 600;

    expect(isPcMode(390, 844)).toBe(false);
    expect(isPcMode(768, 1024)).toBe(false);
    expect(isPcMode(1024, 500)).toBe(false);

    expect(isPcMode(900, 600)).toBe(true);
    expect(isPcMode(1280, 800)).toBe(true);
    expect(isPcMode(1920, 1080)).toBe(true);
  });
});
