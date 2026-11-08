/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  resolvePrivateAvatarPriority,
  isRobotOrPlaceholderAvatar
} from '../context/AuthContext';
import { DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../utils/publicIdentity';
import { ProfileView } from '../components/Views/ProfileView';
import { SentinelleUser, CityPreset } from '../types';

const mockGooglePhoto = 'https://lh3.googleusercontent.com/a/ACg8ocL_sample_photo=s96-c';
const mockRobotAvatar = 'https://api.dicebear.com/7.x/bottts/svg?seed=Veilleur-123';
const mockChosenPrivateAvatar = 'https://api.dicebear.com/7.x/adventurer/svg?seed=KofiPrivate';
const mockRealPhotoGallery = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD...';

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau']
};

vi.mock('../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../context/AuthContext')>();
  return {
    ...actual,
    useAuth: () => ({
      isInitializing: false,
      isGuest: false,
      user: {
        id: 'user_citizen_123',
        name: 'Kouame Testeur',
        email: 'kouame@afrisos.org',
        role: 'USER',
        level: 'Sentinelle',
        avatar: mockGooglePhoto,
        publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR
      },
      logout: vi.fn(),
      updateProfile: vi.fn()
    })
  };
});

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true }),
  useModuleRegistry: () => ({
    modules: [],
    categories: [],
    isModuleVisible: () => true,
    isModuleCitizenVisible: () => true,
    getModuleStatus: () => 'ACTIVE'
  })
}));

describe('Personal Profile Avatar Priority & Sovereignty', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('(1) compte avec avatar robot dans "avatar" et photo Google -> la photo Google s\'affiche', () => {
    const resolved = resolvePrivateAvatarPriority({
      localAvatar: mockRobotAvatar,
      googlePhotoUrl: mockGooglePhoto,
      localAvatarPrivate: undefined,
      firestoreAvatarPrivate: undefined
    });

    expect(resolved).toBe(mockGooglePhoto);
    expect(resolved).not.toBe(mockRobotAvatar);
  });

  it('(2) compte avec avatarPrivate choisi -> il est conserve', () => {
    const resolved = resolvePrivateAvatarPriority({
      localAvatarPrivate: mockChosenPrivateAvatar,
      localAvatar: mockRobotAvatar,
      googlePhotoUrl: mockGooglePhoto,
      firestoreAvatarPrivate: undefined
    });

    expect(resolved).toBe(mockChosenPrivateAvatar);

    const resolvedFirestore = resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: mockRealPhotoGallery,
      localAvatar: mockRobotAvatar,
      googlePhotoUrl: mockGooglePhoto
    });

    expect(resolvedFirestore).toBe(mockRealPhotoGallery);
  });

  it('(3) compte sans photo Google ni avatarPrivate -> avatar par defaut', () => {
    const resolved = resolvePrivateAvatarPriority({
      localAvatar: mockRobotAvatar,
      googlePhotoUrl: undefined,
      firestorePhotoUrl: undefined,
      localAvatarPrivate: undefined,
      firestoreAvatarPrivate: undefined,
      defaultAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR
    });

    expect(resolved).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  it('(4) publicAvatar jamais utilise dans le profil personnel', async () => {
    const customPublicRobot = 'https://api.dicebear.com/7.x/bottts/svg?seed=PublicRobotForFeeds';
    const citizenUser: SentinelleUser = {
      id: 'user_citizen_456',
      name: 'Aya Citoyenne',
      email: 'aya@afrisos.org',
      role: 'USER',
      level: 'Sentinelle',
      badgeTitle: '🛡 SENTINELLE ACTIVE',
      points: 100,
      trustScore: 85,
      totalReports: 5,
      totalConfirmations: 2,
      usefulIncidentsCount: 5,
      isOfficialNeighborhoodSentinelle: false,
      badges: [],
      city: 'Abidjan',
      district: 'Cocody',
      avatar: mockGooglePhoto,
      publicAvatar: customPublicRobot
    };

    render(
      <ProfileView
        user={citizenUser}
        onBack={vi.fn()}
      />
    );

    // L'en-tête du profil personnel doit afficher la photo personnelle (mockGooglePhoto) et NON customPublicRobot
    await waitFor(() => {
      const mainHeaderAvatarImg = screen.getByAltText('Avatar') as HTMLImageElement;
      expect(mainHeaderAvatarImg.src).toContain(mockGooglePhoto);
      expect(mainHeaderAvatarImg.src).not.toContain(customPublicRobot);
    });
  });

  it('(5) compte fondateur inchange', () => {
    const founderUser: SentinelleUser = {
      id: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      name: 'Fondateur Suprême',
      email: 'founder@afrisos.org',
      role: 'FOUNDER',
      displayRole: 'FOUNDER',
      level: 'Protecteur',
      badgeTitle: '👑 Fondateur Suprême',
      points: 9999,
      trustScore: 99,
      totalReports: 100,
      totalConfirmations: 100,
      usefulIncidentsCount: 100,
      isOfficialNeighborhoodSentinelle: true,
      badges: [],
      city: 'Abidjan',
      district: 'Plateau',
      avatar: mockGooglePhoto,
      avatarPrivate: mockRealPhotoGallery,
      publicAvatar: mockGooglePhoto
    };

    const resolved = resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: founderUser.avatarPrivate,
      localAvatar: founderUser.avatar,
      googlePhotoUrl: founderUser.avatar
    });

    expect(resolved).toBe(mockRealPhotoGallery);
    expect(founderUser.role).toBe('FOUNDER');
    expect(founderUser.displayRole).toBe('FOUNDER');
  });
});
