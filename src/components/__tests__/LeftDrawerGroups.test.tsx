import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { LeftDrawer } from '../Navigation/LeftDrawer';
import { ModuleRegistryProvider } from '../../context/ModuleRegistryContext';
import { AuthProvider } from '../../context/AuthContext';
import { UserRepository } from '../../repositories/UserRepository';
import { ModuleRegistryRepository } from '../../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../../config/defaultModules';
import { CityPreset, SentinelleUser } from '../../types';
import { SystemModuleConfig } from '../../types/moduleRegistry';
import { ThemeMode } from '../../utils/storage';

import { FOUNDER_UID, FOUNDER_EMAIL } from '../../config/founder';

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  lat: 5.3364,
  lng: -4.0267,
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

const mockCitizenUser: SentinelleUser = {
  id: 'citizen_test_456',
  name: 'Citoyen Yao',
  email: 'yao@afrisos.org',
  role: 'USER',
  level: 'Observateur',
  badgeTitle: 'Citoyen Actif',
  avatar: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=150',
  city: 'Abidjan',
  district: 'Cocody',
  points: 120,
  trustScore: 90,
  totalReports: 0,
  totalConfirmations: 0,
  usefulIncidentsCount: 0,
  isOfficialNeighborhoodSentinelle: false,
  badges: []
};

const mockFounderUser: SentinelleUser = {
  ...mockCitizenUser,
  id: FOUNDER_UID,
  name: 'Fondateur Suprême',
  email: FOUNDER_EMAIL,
  role: 'FOUNDER'
};

const defaultDrawerProps = {
  isOpen: true,
  onClose: () => {},
  user: mockCitizenUser,
  theme: 'dark' as ThemeMode,
  selectedCity: mockCity,
  onOpenProfile: () => {},
  onOpenMap: () => {},
  onOpenTripProtection: () => {},
  onOpenFamily: () => {},
  onOpenCopilot: () => {},
  onOpenPublications: () => {},
  onOpenExplore: () => {},
  onOpenServices: () => {},
  onOpenIntelligence: () => {},
  onOpenCommunications: () => {},
  onOpenWallet: () => {},
  onOpenMonetization: () => {},
  onOpenPro: () => {},
  onOpenSettings: () => {},
  onOpenHelp: () => {},
  onOpenSupportChat: () => {}
};

function getMockModules(overrides: Record<string, Partial<SystemModuleConfig>> = {}) {
  const map: Record<string, SystemModuleConfig> = {};
  CANONICAL_DEFAULT_MODULES.forEach(m => {
    map[m.id] = { ...m, ...(overrides[m.id] || {}) };
  });
  return map;
}

describe('LeftDrawer - Rendu des 4 Groupes Parents et Absence Résiduelle', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(UserRepository, 'get').mockReturnValue(mockCitizenUser);
  });

  it('1. TOUS ACTIFS : Affiche les 4 en-têtes et leurs entrées pour un citoyen lorsque les 4 sections sont actives', () => {
    const mockMap = getMockModules({
      drawer_my_space_offers: { status: 'ACTIVE', isCitizenVisible: true }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    expect(screen.getByText('SÉCURITÉ & VIGILANCE')).toBeDefined();
    expect(screen.getByText('DÉCOUVERTES & SERVICES')).toBeDefined();
    expect(screen.getByText('MON ESPACE & OFFRES')).toBeDefined();
    expect(screen.getByText('APPLICATION & SUPPORT')).toBeDefined();
    expect(screen.getByText('Carte Interactive & Radars')).toBeDefined();
    expect(screen.getByText('Fil Communautaire en Direct')).toBeDefined();
    expect(screen.getByText('Wallet')).toBeDefined();
    expect(screen.getByText('Paramètres')).toBeDefined();
  });

  it('2. SÉCURITÉ & VIGILANCE INACTIF : Disparition intégrale sans en-tête ni espace résiduel pour un citoyen', () => {
    const mockMap = getMockModules({
      drawer_security_vigilance: { status: 'INACTIVE', isCitizenVisible: false },
      drawer_my_space_offers: { status: 'ACTIVE', isCitizenVisible: true }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // L'en-tête doit avoir totalement disparu
    expect(screen.queryByText('SÉCURITÉ & VIGILANCE')).toBeNull();
    // Les entrées filles directes de ce groupe doivent avoir disparu
    expect(screen.queryByText('Carte Interactive & Radars')).toBeNull();
    expect(screen.queryByText('Protection de Trajet')).toBeNull();
    expect(screen.queryByText('Cercle Familial')).toBeNull();
    expect(screen.queryByText('Raphaël AI')).toBeNull();

    // Les autres sections doivent rester visibles sans perturbation
    expect(screen.getByText('DÉCOUVERTES & SERVICES')).toBeDefined();
    expect(screen.getByText('MON ESPACE & OFFRES')).toBeDefined();
    expect(screen.getByText('APPLICATION & SUPPORT')).toBeDefined();
  });

  it('3. DÉCOUVERTES & SERVICES INACTIF : Disparition intégrale sans en-tête ni résidu pour un citoyen', () => {
    const mockMap = getMockModules({
      drawer_discovery_services: { status: 'INACTIVE', isCitizenVisible: false },
      drawer_my_space_offers: { status: 'ACTIVE', isCitizenVisible: true }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    expect(screen.queryByText('DÉCOUVERTES & SERVICES')).toBeNull();
    expect(screen.queryByText('Fil Communautaire en Direct')).toBeNull();
    expect(screen.queryByText('Explorer la Métropole')).toBeNull();
    expect(screen.queryByText('Services & Dépannage')).toBeNull();
    expect(screen.queryByText('Intelligence Territoriale')).toBeNull();

    expect(screen.getByText('SÉCURITÉ & VIGILANCE')).toBeDefined();
    expect(screen.getByText('MON ESPACE & OFFRES')).toBeDefined();
  });

  it('4. OFFRES ET WALLET (MON ESPACE & OFFRES) DÉSACTIVÉ PAR DÉFAUT POUR LES UTILISATEURS : Disparition intégrale sans en-tête ni résidu', () => {
    const mockMap = getMockModules();
    expect(mockMap.drawer_my_space_offers.status).toBe('INACTIVE');
    expect(mockMap.drawer_my_space_offers.isCitizenVisible).toBe(false);

    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    expect(screen.queryByText('MON ESPACE & OFFRES')).toBeNull();
    expect(screen.queryByText('Wallet')).toBeNull();
    expect(screen.queryByText('Abonnement & Offres')).toBeNull();
    expect(screen.queryByText('Espace Pro')).toBeNull();

    // Les 3 autres sections restent visibles pour les utilisateurs
    expect(screen.getByText('SÉCURITÉ & VIGILANCE')).toBeDefined();
    expect(screen.getByText('DÉCOUVERTES & SERVICES')).toBeDefined();
    expect(screen.getByText('APPLICATION & SUPPORT')).toBeDefined();
  });

  it('5. APPLICATION & SUPPORT INACTIF : Disparition intégrale sans en-tête ni résidu pour un citoyen', () => {
    const mockMap = getMockModules({
      drawer_app_support: { status: 'INACTIVE', isCitizenVisible: false }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    expect(screen.queryByText('APPLICATION & SUPPORT')).toBeNull();
    expect(screen.queryByText('Paramètres')).toBeNull();
    expect(screen.queryByText('Aide & assistance')).toBeNull();
    expect(screen.queryByText('Messagerie Assistance')).toBeNull();
  });

  it('6. FONDATEUR : Voit TOUTES les 4 sections et TOUS les modules même lorsqu’ils sont désactivés (INACTIVE) ou masqués (HIDDEN)', () => {
    vi.spyOn(UserRepository, 'get').mockReturnValue(mockFounderUser);

    const mockMap = getMockModules({
      drawer_security_vigilance: { status: 'INACTIVE', isCitizenVisible: false },
      drawer_discovery_services: { status: 'INACTIVE', isCitizenVisible: false },
      drawer_my_space_offers: { status: 'INACTIVE', isCitizenVisible: false },
      drawer_app_support: { status: 'INACTIVE', isCitizenVisible: false },
      wallet: { status: 'INACTIVE', isCitizenVisible: false },
      monetization: { status: 'HIDDEN', isCitizenVisible: false },
      pro_dashboard: { status: 'INACTIVE', isCitizenVisible: false },
      family: { status: 'HIDDEN', isCitizenVisible: false }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <LeftDrawer {...defaultDrawerProps} user={mockFounderUser} isSuperFounder={true} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // Les 4 sections doivent rester 100% visibles pour le Fondateur
    expect(screen.getByText('SÉCURITÉ & VIGILANCE')).toBeDefined();
    expect(screen.getByText('DÉCOUVERTES & SERVICES')).toBeDefined();
    expect(screen.getByText('MON ESPACE & OFFRES')).toBeDefined();
    expect(screen.getByText('APPLICATION & SUPPORT')).toBeDefined();

    // Tous les modules (y compris Offres et wallet / Cercle Familial / etc.) restent visibles pour le Fondateur
    expect(screen.getByText('Carte Interactive & Radars')).toBeDefined();
    expect(screen.getByText('Cercle Familial')).toBeDefined();
    expect(screen.getByText('Fil Communautaire en Direct')).toBeDefined();
    expect(screen.getByText('Wallet')).toBeDefined();
    expect(screen.getByText('Abonnement & Offres')).toBeDefined();
    expect(screen.getByText('Espace Pro')).toBeDefined();
    expect(screen.getByText('Paramètres')).toBeDefined();
  });
});
