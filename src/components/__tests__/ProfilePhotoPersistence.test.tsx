import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor, act } from '@testing-library/react';

const firestoreUsersStore: Record<string, Record<string, any>> = {};
let authStateCallback: ((user: any) => void) | null = null;
const mockSetDoc = vi.fn();
const mockGetDoc = vi.fn();
const mockOnSnapshot = vi.fn();

vi.mock('../../config/firebase', () => ({
  auth: { currentUser: null },
  db: { __isMockFirestore: true },
  isFirebaseConfigured: true,
  googleProvider: {},
  appleProvider: {},
  isFirestore: () => true,
  getFirebaseConfigStatus: () => ({ isConfigured: true, missingVars: [] })
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('mock-token') } })),
  onAuthStateChanged: vi.fn((_auth: any, cb: (user: any) => void) => {
    authStateCallback = cb;
    return () => {
      authStateCallback = null;
    };
  }),
  onIdTokenChanged: vi.fn(() => () => {}),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(() => Promise.resolve(null)),
  signOut: vi.fn(() => Promise.resolve())
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({ __isMockFirestore: true })),
  doc: vi.fn((_db: any, ...segments: string[]) => ({
    path: segments.join('/'),
    id: segments[segments.length - 1]
  })),
  setDoc: (...args: any[]) => mockSetDoc(...args),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  onSnapshot: (...args: any[]) => mockOnSnapshot(...args),
  deleteDoc: vi.fn(() => Promise.resolve()),
  updateDoc: vi.fn(() => Promise.resolve()),
  collection: vi.fn((_db: any, colName: string) => ({ colName })),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(async () => ({ empty: true, docs: [] }))
}));

import {
  ProfileView,
  AVATARS_3D,
  AVATARS_REAL,
  compressImageElementToMaxBytes,
  MAX_GALLERY_AVATAR_BYTES
} from '../Views/ProfileView';
import { ModuleRegistryProvider } from '../../context/ModuleRegistryContext';
import {
  AuthProvider,
  useAuth,
  resolvePrivateAvatarPriority,
  MAX_PRIVATE_AVATAR_BYTES
} from '../../context/AuthContext';
import { UserRepository } from '../../repositories/UserRepository';
import { ModuleRegistryRepository } from '../../repositories/ModuleRegistryRepository';
import { CANONICAL_DEFAULT_MODULES } from '../../config/defaultModules';
import { SentinelleUser } from '../../types';
import { SystemModuleConfig } from '../../types/moduleRegistry';
import { DEFAULT_NEUTRAL_PUBLIC_AVATAR, PUBLIC_ROBOT_AVATARS } from '../../utils/publicIdentity';

const GOOGLE_PHOTO_URL = 'https://lh3.googleusercontent.com/a/ACg8ocGoogleDefaultPhoto123';
const SERVER_DEFAULT_PHOTO_URL = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';

const baseCitizenUser: SentinelleUser = {
  id: 'citizen_persist_001',
  name: 'Koffi Kouadio',
  pseudo: 'koffi_k',
  publicPseudo: 'Veilleur-104-882',
  email: 'koffi@example.com',
  role: 'USER',
  level: 'Observateur',
  badgeTitle: 'Citoyen',
  avatar: GOOGLE_PHOTO_URL,
  publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  city: 'Cocody',
  district: 'Angré',
  points: 120,
  trustScore: 50,
  totalReports: 2,
  totalConfirmations: 1,
  usefulIncidentsCount: 1,
  isOfficialNeighborhoodSentinelle: false,
  badges: []
};

const mockFirebaseUser = {
  uid: baseCitizenUser.id,
  email: baseCitizenUser.email,
  displayName: baseCitizenUser.name,
  photoURL: GOOGLE_PHOTO_URL,
  providerData: [{ providerId: 'google.com' }],
  getIdToken: vi.fn().mockResolvedValue('mock-token')
};

function getMockModules(overrides: Record<string, Partial<SystemModuleConfig>> = {}) {
  const map: Record<string, SystemModuleConfig> = {};
  CANONICAL_DEFAULT_MODULES.forEach((m) => {
    map[m.id] = { ...m, ...(overrides[m.id] || {}) };
  });
  return map;
}

const ActiveUserProbe: React.FC = () => {
  const { user } = useAuth();
  return (
    <div>
      <span data-testid="probe-user-avatar">{user.avatar}</span>
      <span data-testid="probe-user-avatar-private">{user.avatarPrivate || ''}</span>
      <span data-testid="probe-user-public-avatar">{user.publicAvatar || ''}</span>
    </div>
  );
};

describe('Persistance de la photo de profil citoyen (prédéfinie & galerie)', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();

    Object.keys(firestoreUsersStore).forEach((k) => delete firestoreUsersStore[k]);
    firestoreUsersStore[baseCitizenUser.id] = {
      uid: baseCitizenUser.id,
      displayName: baseCitizenUser.name,
      pseudo: baseCitizenUser.pseudo,
      publicPseudo: baseCitizenUser.publicPseudo,
      email: baseCitizenUser.email,
      photoURL: SERVER_DEFAULT_PHOTO_URL,
      publicAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      role: 'USER',
      trustScore: 50
    };

    const mockMap = getMockModules({
      avatar_shop: { status: 'ACTIVE', isCitizenVisible: true }
    });
    vi.spyOn(ModuleRegistryRepository, 'getModulesFromCache').mockReturnValue({
      modules: mockMap,
      hasCache: true
    });
    vi.spyOn(ModuleRegistryRepository, 'subscribeModules').mockImplementation((cb) => {
      cb(mockMap);
      return () => {};
    });

    mockSetDoc.mockImplementation(async (docRef: any, data: Record<string, any>, options?: any) => {
      if (docRef?.path === `users/${baseCitizenUser.id}`) {
        if (options?.merge) {
          firestoreUsersStore[baseCitizenUser.id] = {
            ...(firestoreUsersStore[baseCitizenUser.id] || {}),
            ...data
          };
        } else {
          firestoreUsersStore[baseCitizenUser.id] = { ...data };
        }
      }
    });

    mockGetDoc.mockImplementation(async (docRef: any) => {
      if (docRef?.path === `users/${baseCitizenUser.id}`) {
        const stored = firestoreUsersStore[baseCitizenUser.id];
        return {
          exists: () => Boolean(stored),
          data: () => (stored ? { ...stored } : undefined)
        };
      }
      return { exists: () => false, data: () => undefined };
    });

    mockOnSnapshot.mockImplementation((docRef: any, onNext: any) => {
      if (typeof onNext === 'function' && docRef?.path === `users/${baseCitizenUser.id}`) {
        const stored = firestoreUsersStore[baseCitizenUser.id];
        onNext({
          exists: () => Boolean(stored),
          data: () => (stored ? { ...stored } : undefined)
        });
      }
      return () => {};
    });
  });

  it('1. Choisir une image prédéfinie (AVATARS_3D / AVATARS_REAL), sauvegarder, simuler un rechargement : l\'image est conservée dans avatarPrivate et non écrasée par photoURL', async () => {
    UserRepository.save({ ...baseCitizenUser });

    const { unmount } = render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView user={baseCitizenUser} openEditMode={true} />
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    // Choisir un avatar 3D prédéfini
    const chosenPreset = AVATARS_3D[2]; // Kofi 3D
    const presetBtn = await screen.findByTitle(chosenPreset.name);
    fireEvent.click(presetBtn);

    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(firestoreUsersStore[baseCitizenUser.id].avatarPrivate).toBe(chosenPreset.url);
    });

    const userWriteCalls = mockSetDoc.mock.calls.filter(
      (call) => call[0]?.path === `users/${baseCitizenUser.id}`
    );
    expect(userWriteCalls.length).toBeGreaterThan(0);
    const savedPayload = userWriteCalls[userWriteCalls.length - 1][1];

    expect(savedPayload.avatarPrivate).toBe(chosenPreset.url);
    // Ne doit PAS envoyer publicAvatar puisqu'il n'a pas changé
    expect('publicAvatar' in savedPayload).toBe(false);
    // Ne doit JAMAIS envoyer photoURL pour un citoyen
    expect('photoURL' in savedPayload).toBe(false);

    // Message de succès affiché
    expect(await screen.findByText(/Profil mis à jour avec succès/i)).toBeDefined();

    // Simuler un rechargement complet (même si localStorage est vidé et que uData.photoURL contient toujours la photo par défaut)
    unmount();
    localStorage.clear();

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    await waitFor(() => {
      expect(screen.getByTestId('probe-user-avatar').textContent).toBe(chosenPreset.url);
      expect(screen.getByTestId('probe-user-avatar-private').textContent).toBe(chosenPreset.url);
    });

    // Vérifier aussi avec un avatar de la liste AVATARS_REAL
    cleanup();
    const chosenReal = AVATARS_REAL[3]; // Citoyenne Engagée
    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView user={UserRepository.get() || baseCitizenUser} openEditMode={true} />
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    const photosTabBtn = await screen.findByText(/Photos/i);
    fireEvent.click(photosTabBtn);

    const realPresetBtn = await screen.findByTitle(chosenReal.name);
    fireEvent.click(realPresetBtn);

    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/i }));

    await waitFor(() => {
      expect(firestoreUsersStore[baseCitizenUser.id].avatarPrivate).toBe(chosenReal.url);
    });

    // Rechargement : l'image AVATARS_REAL choisie est toujours présente
    cleanup();
    localStorage.clear();
    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    await waitFor(() => {
      expect(screen.getByTestId('probe-user-avatar').textContent).toBe(chosenReal.url);
    });
  });

  it('2. Choisir une photo de galerie (data:image/jpeg <= 150 Ko), sauvegarder, simuler un rechargement : elle persiste dans avatarPrivate et ne fuit jamais dans publicAvatar ni photoURL', async () => {
    UserRepository.save({ ...baseCitizenUser });

    const sampleGalleryJpeg =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
    expect(sampleGalleryJpeg.length).toBeLessThanOrEqual(MAX_GALLERY_AVATAR_BYTES);

    class MockFileReader {
      onload: ((ev: any) => void) | null = null;
      readAsDataURL() {
        if (this.onload) {
          this.onload({ target: { result: sampleGalleryJpeg } });
        }
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    const { unmount } = render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView user={baseCitizenUser} openEditMode={true} />
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    await screen.findByText('Choisir une photo depuis le téléphone');
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const fakeFile = new File(['fake-jpeg-bytes'], 'selfie.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [fakeFile] } });

    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(firestoreUsersStore[baseCitizenUser.id].avatarPrivate).toBe(sampleGalleryJpeg);
    });

    const userWriteCalls = mockSetDoc.mock.calls.filter(
      (call) => call[0]?.path === `users/${baseCitizenUser.id}`
    );
    const savedPayload = userWriteCalls[userWriteCalls.length - 1][1];

    expect(savedPayload.avatarPrivate).toBe(sampleGalleryJpeg);
    expect(savedPayload.avatarPrivate.length).toBeLessThanOrEqual(MAX_PRIVATE_AVATAR_BYTES);
    expect('publicAvatar' in savedPayload).toBe(false);
    expect('photoURL' in savedPayload).toBe(false);
    expect(firestoreUsersStore[baseCitizenUser.id].publicAvatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);

    // Simuler un rechargement complet
    unmount();
    localStorage.clear();

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    await waitFor(() => {
      expect(screen.getByTestId('probe-user-avatar').textContent).toBe(sampleGalleryJpeg);
      expect(screen.getByTestId('probe-user-avatar-private').textContent).toBe(sampleGalleryJpeg);
      expect(screen.getByTestId('probe-user-public-avatar').textContent).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    });

    vi.unstubAllGlobals();
  });

  it('3. Vérifie l\'ordre de priorité strict au chargement : avatarPrivate > local > photo Google > défaut', () => {
    const presetChoice = AVATARS_REAL[0].url;
    const localChoice = AVATARS_3D[0].url;

    // 1) avatarPrivate Firestore gagne sur tout (local, Google, photoURL serveur, défaut)
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: presetChoice,
        localAvatarPrivate: localChoice,
        localAvatar: localChoice,
        googlePhotoUrl: GOOGLE_PHOTO_URL,
        firestorePhotoUrl: SERVER_DEFAULT_PHOTO_URL
      })
    ).toBe(presetChoice);

    // 2) Choix local gagne sur photo Google et photoURL serveur si avatarPrivate Firestore est absent
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: undefined,
        localAvatarPrivate: localChoice,
        localAvatar: localChoice,
        googlePhotoUrl: GOOGLE_PHOTO_URL,
        firestorePhotoUrl: SERVER_DEFAULT_PHOTO_URL
      })
    ).toBe(localChoice);

    // 3) Photo Google gagne sur le défaut si aucun choix privé/local n'existe
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: undefined,
        localAvatarPrivate: undefined,
        localAvatar: undefined,
        googlePhotoUrl: GOOGLE_PHOTO_URL,
        firestorePhotoUrl: SERVER_DEFAULT_PHOTO_URL
      })
    ).toBe(GOOGLE_PHOTO_URL);

    // 4) Défaut si rien d'autre n'est présent
    expect(
      resolvePrivateAvatarPriority({
        firestoreAvatarPrivate: undefined,
        localAvatarPrivate: undefined,
        localAvatar: undefined,
        googlePhotoUrl: undefined,
        firestorePhotoUrl: undefined
      })
    ).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  it('4. En cas d\'échec Firestore dans updateUserProfile, affiche une erreur claire et NE montre jamais « Profil mis à jour avec succès »', async () => {
    UserRepository.save({ ...baseCitizenUser });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView user={baseCitizenUser} openEditMode={true} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    const chosenPreset = AVATARS_3D[1];
    const presetBtn = await screen.findByTitle(chosenPreset.name);
    fireEvent.click(presetBtn);

    mockSetDoc.mockImplementation(async (docRef: any) => {
      if (docRef?.path === `users/${baseCitizenUser.id}`) {
        throw new Error("Échec d'écriture Firestore : quota ou réseau indisponible");
      }
    });

    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const errorFooter = screen.getByTestId('profile-save-error-footer');
      expect(errorFooter.textContent).toContain("Échec d'écriture Firestore");
    });

    // Ne montre JAMAIS "Profil mis à jour avec succès"
    expect(screen.queryByText(/Profil mis à jour avec succès/i)).toBeNull();
  });

  it('5. N\'envoie publicAvatar à Firestore que s\'il a réellement changé', async () => {
    UserRepository.save({ ...baseCitizenUser });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ProfileView user={baseCitizenUser} openEditMode={true} />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.(mockFirebaseUser);
    });

    // Cas A : modification de la bio uniquement -> publicAvatar NON envoyé à Firestore
    const bioInput = await screen.findByPlaceholderText(/Citoyen engagé/i);
    fireEvent.change(bioInput, { target: { value: 'Nouvelle bio citoyenne' } });
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/i }));

    await waitFor(() => {
      expect(mockSetDoc).toHaveBeenCalled();
    });

    const firstCallPayload = mockSetDoc.mock.calls[mockSetDoc.mock.calls.length - 1][1];
    expect(firstCallPayload.bio).toBe('Nouvelle bio citoyenne');
    expect('publicAvatar' in firstCallPayload).toBe(false);

    // Cas B : changement explicite de l'avatar public robot -> publicAvatar envoyé à Firestore
    const targetRobot = PUBLIC_ROBOT_AVATARS[2];
    const robotBtn = await screen.findByTestId(`public-avatar-option-${targetRobot.id}`);
    fireEvent.click(robotBtn);
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/i }));

    await waitFor(() => {
      const lastCallPayload = mockSetDoc.mock.calls[mockSetDoc.mock.calls.length - 1][1];
      expect(lastCallPayload.publicAvatar).toBe(targetRobot.url);
    });
  });

  it('6. Rejette toute photo data: dépassant 150 Ko', () => {
    const oversizedDataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_GALLERY_AVATAR_BYTES + 100);
    const dummyImg = new Image();
    expect(() =>
      compressImageElementToMaxBytes(dummyImg, MAX_GALLERY_AVATAR_BYTES, oversizedDataUrl)
    ).toThrow(/150 Ko/);
  });

  it('7. Réparation à la connexion : un compte Google dont avatarPrivate contient le robot par défaut bascule sur la photo Google (y compris via providerData) et retire ce robot de Firestore sans toucher à publicAvatar', async () => {
    firestoreUsersStore[baseCitizenUser.id] = {
      ...firestoreUsersStore[baseCitizenUser.id],
      avatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      publicAvatar: PUBLIC_ROBOT_AVATARS[1].url
    };
    UserRepository.save({
      ...baseCitizenUser,
      avatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      avatarPrivate: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
      publicAvatar: PUBLIC_ROBOT_AVATARS[1].url
    });

    render(
      <AuthProvider>
        <ModuleRegistryProvider>
          <ActiveUserProbe />
        </ModuleRegistryProvider>
      </AuthProvider>
    );

    await act(async () => {
      await authStateCallback?.({
        ...mockFirebaseUser,
        photoURL: null,
        providerData: [{ providerId: 'google.com', photoURL: GOOGLE_PHOTO_URL }]
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('probe-user-avatar').textContent).toBe(GOOGLE_PHOTO_URL);
      expect(screen.getByTestId('probe-user-avatar-private').textContent).toBe('');
      expect(screen.getByTestId('probe-user-public-avatar').textContent).toBe(PUBLIC_ROBOT_AVATARS[1].url);
    });

    expect(firestoreUsersStore[baseCitizenUser.id].avatarPrivate).toBeNull();
    expect(firestoreUsersStore[baseCitizenUser.id].publicAvatar).toBe(PUBLIC_ROBOT_AVATARS[1].url);
  });
});
