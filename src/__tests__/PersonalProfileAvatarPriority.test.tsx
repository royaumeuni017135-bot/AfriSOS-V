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

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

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

  it('(6) cas « robot par défaut dans avatarPrivate + photo Google » -> ignore le robot par défaut et affiche la photo Google', async () => {
    const { AFRICAN_DEFAULT_AVATAR } = await import('../context/AuthContext');
    const serverDefaultUnsplash = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';

    // Robot par défaut (DEFAULT_NEUTRAL_PUBLIC_AVATAR) dans Firestore ou local -> ignoré au profit de la photo Google
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        localAvatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        googlePhotoUrl: mockGooglePhoto
      })
    ).toBe(mockGooglePhoto);

    // SERVER_DEFAULT_UNSPLASH_PHOTO dans avatarPrivate -> ignoré au profit de la photo Google
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: serverDefaultUnsplash,
        localAvatarPrivate: serverDefaultUnsplash,
        googlePhotoUrl: mockGooglePhoto
      })
    ).toBe(mockGooglePhoto);

    // « Homme Africain » (galerie) enregistré dans avatarPrivate = vrai choix de l'utilisateur -> conservé devant la photo Google
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: AFRICAN_DEFAULT_AVATAR,
        localAvatarPrivate: AFRICAN_DEFAULT_AVATAR,
        googlePhotoUrl: mockGooglePhoto
      })
    ).toBe(AFRICAN_DEFAULT_AVATAR);
  });

  it('(7) cas « robot de la grille AVATARS_3D choisi » dans avatarPrivate -> conservé en priorité 1 devant la photo Google', async () => {
    const { AVATARS_3D } = await import('../components/Views/ProfileView');
    const chosen3dRobot = AVATARS_3D.find((a) => a.id === '3d-alpha-bot') || AVATARS_3D[0];

    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: chosen3dRobot.url,
        googlePhotoUrl: mockGooglePhoto
      })
    ).toBe(chosen3dRobot.url);

    expect(
      resolvePrivateAvatarPriority({
        localAvatarPrivate: chosen3dRobot.url,
        googlePhotoUrl: mockGooglePhoto
      })
    ).toBe(chosen3dRobot.url);
  });

  it('(8) serveur executeEnsureUserProfile utilise picture du jeton Google à la place de SERVER_DEFAULT_UNSPLASH_PHOTO', async () => {
    const { executeEnsureUserProfile } = await import('../../server');
    const savedDocs: Record<string, any> = {};
    const mockDb = {
      collection: () => ({
        doc: (id: string) => ({
          get: async () => ({ exists: Boolean(savedDocs[id]), data: () => savedDocs[id] }),
          set: async (data: any) => { savedDocs[id] = { ...data }; },
          update: async (data: any) => { savedDocs[id] = { ...(savedDocs[id] || {}), ...data }; }
        })
      }),
      runTransaction: async (fn: any) => {
        const tx = {
          get: (ref: any) => ref.get(),
          set: (ref: any, data: any) => ref.set(data),
          update: (ref: any, data: any) => ref.update(data)
        };
        return await fn(tx);
      }
    };

    await executeEnsureUserProfile(mockDb, {
      uid: 'google_user_pic_1',
      email: 'googlepic@afrisos.ci',
      picture: mockGooglePhoto
    });
    expect(savedDocs['google_user_pic_1'].photoURL).toBe(mockGooglePhoto);

    await executeEnsureUserProfile(mockDb, {
      uid: 'email_user_no_pic_1',
      email: 'emailnopic@afrisos.ci'
    });
    expect(savedDocs['email_user_no_pic_1'].photoURL).toBe(
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
    );
  });

  it('(9) compte e-mail neuf sans photo -> avatar vide (pastille)', () => {
    const resolved = resolvePrivateAvatarPriority({
      localAvatar: '',
      googlePhotoUrl: undefined,
      firestorePhotoUrl: undefined,
      localAvatarPrivate: undefined,
      firestoreAvatarPrivate: undefined,
      defaultAvatar: ''
    });
    expect(resolved).toBe('');
  });

  it('(10) compte e-mail avec ancien robot automatique dans avatar ou avatarPrivate -> bascule sur vide (pastille)', () => {
    const resolvedFromRobotInAvatar = resolvePrivateAvatarPriority({
      localAvatar: mockRobotAvatar,
      googlePhotoUrl: undefined,
      firestorePhotoUrl: undefined,
      defaultAvatar: ''
    });
    expect(resolvedFromRobotInAvatar).toBe('');

    const resolvedFromAutoRobotInPrivate = resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      localAvatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      googlePhotoUrl: undefined,
      firestorePhotoUrl: undefined,
      defaultAvatar: ''
    });
    expect(resolvedFromAutoRobotInPrivate).toBe('');
  });

  it('(11) compte avec robot choisi dans la grille AVATARS_3D -> conservé en avatar privé', async () => {
    const { AVATARS_3D } = await import('../components/Views/ProfileView');
    const chosenGridRobot = AVATARS_3D[1];

    const resolved = resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: chosenGridRobot.url,
      localAvatarPrivate: chosenGridRobot.url,
      googlePhotoUrl: undefined
    });
    expect(resolved).toBe(chosenGridRobot.url);
  });

  it('(12) compte Google sans choix privé -> photo Google conservée', () => {
    const resolved = resolvePrivateAvatarPriority({
      googlePhotoUrl: mockGooglePhoto,
      localAvatar: '',
      firestoreAvatarPrivate: undefined,
      localAvatarPrivate: undefined
    });
    expect(resolved).toBe(mockGooglePhoto);
  });

  it('(13) photo téléchargée (galerie base64) -> conservée en priorité', () => {
    const resolved = resolvePrivateAvatarPriority({
      firestoreAvatarPrivate: mockRealPhotoGallery,
      googlePhotoUrl: mockGooglePhoto,
      localAvatar: ''
    });
    expect(resolved).toBe(mockRealPhotoGallery);
  });

  it('(14) vie privée : l\'initiale de la personne n\'apparaît JAMAIS dans le fil public, getSafePublicAvatar renvoie toujours un avatar public robot/neutre', async () => {
    const { getSafePublicAvatar } = await import('../utils/publicIdentity');
    const citizenEmailUser: SentinelleUser = {
      id: 'citizen_email_999',
      name: 'Bamba Sekou',
      email: 'bamba.sekou@example.com',
      role: 'USER',
      avatar: '',
      avatarPrivate: undefined,
      publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      city: 'Abidjan',
      district: 'Yopougon',
      level: 'Nouveau',
      badgeTitle: 'Citoyen',
      points: 10,
      trustScore: 20,
      totalReports: 0,
      totalConfirmations: 0,
      usefulIncidentsCount: 0,
      isOfficialNeighborhoodSentinelle: false,
      badges: []
    };

    // getSafePublicAvatar doit retourner DEFAULT_NEUTRAL_PUBLIC_AVATAR et jamais '' ni de photo privée
    const publicAvatarForFeed = getSafePublicAvatar(citizenEmailUser, citizenEmailUser.publicAvatar);
    expect(publicAvatarForFeed).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    expect(publicAvatarForFeed).not.toBe('');
    expect(publicAvatarForFeed.startsWith('https://api.dicebear.com/')).toBe(true);

    // Même si un citoyen a un avatar vide ou une photo de galerie, son publicAvatar pour publication reste l'avatar robot public
    const publicAvatarFromObject = getSafePublicAvatar({
      id: citizenEmailUser.id,
      name: citizenEmailUser.name,
      avatar: '',
      publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR
    });
    expect(publicAvatarFromObject).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });
});
