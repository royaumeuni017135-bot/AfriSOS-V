import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { ProfileView } from '../Views/ProfileView';
import { ModuleRegistryProvider } from '../../context/ModuleRegistryContext';
import { AuthProvider } from '../../context/AuthContext';
import { UserRepository } from '../../repositories/UserRepository';
import { ModuleRegistryRepository } from '../../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../../config/defaultModules';
import { CityPreset, SentinelleUser } from '../../types';
import { SystemModuleConfig } from '../../types/moduleRegistry';
import { getSafePublicAvatar, isPersonalPhotoUrl, DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../../utils/publicIdentity';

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
  id: 'citizen_123',
  name: 'Amadou Koné',
  pseudo: 'amadou_k',
  email: 'amadou@gmail.com',
  role: 'USER',
  level: 'Observateur',
  badgeTitle: 'Citoyen',
  avatar: 'https://lh3.googleusercontent.com/a/ACg8ocTestPhoto',
  publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  city: 'Abidjan',
  district: 'Cocody',
  points: 50,
  trustScore: 85,
  totalReports: 0,
  totalConfirmations: 0,
  usefulIncidentsCount: 0,
  isOfficialNeighborhoodSentinelle: false,
  badges: []
};

function getMockModules(overrides: Record<string, Partial<SystemModuleConfig>> = {}) {
  const map: Record<string, SystemModuleConfig> = {};
  CANONICAL_DEFAULT_MODULES.forEach(m => {
    map[m.id] = { ...m, ...(overrides[m.id] || {}) };
  });
  return map;
}

describe('Audit Anonymat et Profil Citoyen', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(UserRepository, 'get').mockReturnValue(mockCitizenUser);
  });

  it('Point 1 : Le bouton photo de galerie depuis le téléphone est présent et inchangé', async () => {
    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView
            user={mockCitizenUser}
            openEditMode={true}
          />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    const galleryBtn = await screen.findByText('Choisir une photo depuis le téléphone');
    expect(galleryBtn).toBeDefined();

    const cameraButton = await screen.findByTitle('Changer la photo depuis le téléphone');
    expect(cameraButton).toBeDefined();
  });

  it('Point 3 : Un compte ayant une photo Google ne l\'expose JAMAIS en avatar public', () => {
    const googleUser = {
      ...mockCitizenUser,
      avatar: 'https://lh3.googleusercontent.com/a/ACg8ocPersonalGooglePhoto',
      publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR
    };

    // Vérification de la fonction de filtrage
    expect(isPersonalPhotoUrl(googleUser.avatar)).toBe(true);

    const safeAvatar = getSafePublicAvatar(googleUser, googleUser.avatar);
    expect(safeAvatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    expect(isPersonalPhotoUrl(safeAvatar)).toBe(false);
  });

  it('Point 2 : La grille des PHOTOS simples gratuites reste visible même si avatar_shop est inactif', async () => {
    const mockMap = getMockModules({
      avatar_shop: { status: 'INACTIVE', isCitizenVisible: false }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({ modules: mockMap, hasCache: true });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView
            user={mockCitizenUser}
            openEditMode={true}
          />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    // Attendre la fin du chargement initial
    await screen.findByText('Choisir une photo depuis le téléphone');

    // 1. La section Avatars Officiels reste bien présente
    expect(screen.getByText('Avatars Officiels')).toBeDefined();

    // 2. Le bouton '+' vers la boutique d'avatars est MASQUÉ
    expect(screen.queryByTitle("Plus d'avatars (Boutique)")).toBeNull();
    // 3. Le switcher 3D est MASQUÉ
    expect(screen.queryByText('✨ Avatars 3D')).toBeNull();

    // 4. La grille des photos simples gratuites s'affiche
    const firstRealAvatar = screen.getByTitle('Homme Africain');
    expect(firstRealAvatar).toBeDefined();
  });
});
