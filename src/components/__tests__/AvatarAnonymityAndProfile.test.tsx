import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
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

  it('Point 4 : Reconnaissance stricte du Fondateur uniquement par FOUNDER_UID ou claim supremeFounder, jamais par e-mail ni rôle', async () => {
    const { isFounderOrCofounder, FOUNDER_UID, generateStablePublicPseudo, FOUNDER_FIXED_CITIZEN_PSEUDO } = await import('../../utils/publicIdentity');
    const { isSupremeFounder } = await import('../../config/founder');

    expect(isFounderOrCofounder(FOUNDER_UID)).toBe(true);
    expect(isFounderOrCofounder({ uid: 'custom_uid', claims: { supremeFounder: true } })).toBe(true);
    expect(isFounderOrCofounder({ uid: 'citizen_uid', email: 'Jhs.kmj7@gmail.com', role: 'FOUNDER' })).toBe(false);
    expect(isSupremeFounder({ uid: 'citizen_uid', email: 'Jhs.kmj7@gmail.com', role: 'FOUNDER' })).toBe(false);
    expect(generateStablePublicPseudo(FOUNDER_UID)).toBe(FOUNDER_FIXED_CITIZEN_PSEUDO);
    expect(generateStablePublicPseudo('citizen_uid_999', 'FOUNDER', 'Test', 'Jhs.kmj7@gmail.com')).not.toBe(FOUNDER_FIXED_CITIZEN_PSEUDO);
  });

  it('Point 5 : PublicProfileModal utilise computeRealAuthorReportsCount dédupliqué sans gonfler avec totalReports fictif', async () => {
    const { computeRealAuthorReportsCount } = await import('../PublicProfileModal');
    const { PublicationRepository } = await import('../../repositories/PublicationRepository');
    const { IncidentRepository } = await import('../../repositories/IncidentRepository');

    vi.spyOn(IncidentRepository, 'getAll').mockReturnValue([
      { id: 'inc_1001', authorId: 'user_abc', title: 'Incident 1' } as any,
      { id: 'inc_1002', authorId: 'user_abc', title: 'Incident 2' } as any,
    ]);
    vi.spyOn(PublicationRepository, 'getAll').mockReturnValue([
      // Publication miroir de inc_1001 -> ne doit pas être comptée deux fois
      { id: 'inc_1001', emergencyEventId: 'inc_1001', authorId: 'user_abc', caption: 'Miroir Incident 1' } as any,
      // Publication autonome -> doit être comptée
      { id: 'pub_2001', authorId: 'user_abc', caption: 'Publication autonome' } as any,
    ]);

    const count = computeRealAuthorReportsCount({
      authorId: 'user_abc',
      totalReports: 99, // valeur stockée obsolète qui ne doit pas écraser le vrai décompte
    });
    expect(count).toBe(3); // 2 incidents + 1 publication autonome (miroir inc_1001 dédupliqué)
  });

  it('Point 6 : BLACKLISTED_FOUNDER_EMAILS refuse systématiquement fondateur et cofondateur même avec displayRole ou isCoFounder, et isSentinelOrFounder refuse authorName/isOfficial sans UID ou claim', async () => {
    const { BLACKLISTED_FOUNDER_EMAILS, isSupremeFounder, FOUNDER_UID } = await import('../../config/founder');
    const { isFounderOrCofounder, isSentinelOrFounder } = await import('../../utils/publicIdentity');
    const { PublicationService } = await import('../../services/PublicationService');
    const { FounderSandboxService } = await import('../../utils/founderSandbox');
    const { UserRepository } = await import('../../repositories/UserRepository');
    const { getUserStatusLabel } = await import('../../utils/userStatus');

    expect(BLACKLISTED_FOUNDER_EMAILS).toContain('royaumeuni017135@gmail.com');

    const blacklistedDocWithCofounder = {
      id: 'some_uid_123',
      uid: 'some_uid_123',
      email: 'royaumeuni017135@gmail.com',
      role: 'FOUNDER',
      displayRole: 'COFOUNDER',
      isFounder: true,
      isCoFounder: true,
      claims: { supremeFounder: true },
    };

    expect(isSupremeFounder(blacklistedDocWithCofounder)).toBe(false);
    expect(isFounderOrCofounder(blacklistedDocWithCofounder)).toBe(false);
    PublicationService.registerCofounderEmail('royaumeuni017135@gmail.com');
    expect(PublicationService.isFounder('royaumeuni017135@gmail.com', blacklistedDocWithCofounder)).toBe(false);
    expect(FounderSandboxService.isFounder(blacklistedDocWithCofounder as any, blacklistedDocWithCofounder as any)).toBe(false);

    const sanitized = UserRepository.sanitizeUser(blacklistedDocWithCofounder as any);
    expect(sanitized.role).toBe('USER');
    expect(sanitized.displayRole).toBeUndefined();
    expect((sanitized as any).isFounder).toBeUndefined();
    expect((sanitized as any).isCoFounder).toBeUndefined();
    expect(getUserStatusLabel(blacklistedDocWithCofounder as any)).not.toContain('Fondateur');
    expect(getUserStatusLabel(blacklistedDocWithCofounder as any)).not.toContain('Cofondateur');

    // Vérification de isSentinelOrFounder : ne reconnaît plus par authorName ("AfriSOS officiel") ni isOfficial ni authorLevel ("Fondateur Suprême")
    expect(isSentinelOrFounder({ authorId: 'citizen_999', authorName: 'AfriSOS officiel' })).toBe(false);
    expect(isSentinelOrFounder({ authorId: 'citizen_999', authorName: 'Canal AfriSOS officiel' })).toBe(false);
    expect(isSentinelOrFounder({ authorId: 'citizen_999', isOfficial: true })).toBe(false);
    expect(isSentinelOrFounder({ authorId: 'citizen_999', authorLevel: 'Fondateur Suprême' })).toBe(false);

    // Mais reconnaît toujours le vrai fondateur par FOUNDER_UID ou claim supremeFounder
    expect(isSentinelOrFounder({ authorId: FOUNDER_UID })).toBe(true);
    expect(isSentinelOrFounder({ authorId: 'uid_with_claim', claims: { supremeFounder: true } } as any)).toBe(true);
  });

  it('Point 7 : Dans Modifier le profil, affiche le nom anonyme public en lecture seule avec "Ce nom est visible par les autres." et la galerie "Avatar public" (robots/icônes + Aucun)', async () => {
    const { generateStablePublicPseudo, PUBLIC_ROBOT_AVATARS } = await import('../../utils/publicIdentity');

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

    const readOnlyPseudoInput = await screen.findByTestId('public-anonymous-name-input') as HTMLInputElement;
    const expectedAnonymousName = generateStablePublicPseudo(
      mockCitizenUser.id,
      mockCitizenUser.role,
      mockCitizenUser.name,
      mockCitizenUser.email
    );
    expect(readOnlyPseudoInput.value).toBe(expectedAnonymousName);
    expect(readOnlyPseudoInput.readOnly).toBe(true);
    expect(readOnlyPseudoInput.disabled).toBe(true);

    const caption = await screen.findByTestId('public-anonymous-name-caption');
    expect(caption.textContent).toBe('Ce nom est visible par les autres.');

    expect(screen.getByText('Avatar public')).toBeDefined();
    const noneOption = screen.getByTestId('public-avatar-option-none');
    expect(noneOption.textContent).toContain('Aucun');

    for (const robot of PUBLIC_ROBOT_AVATARS) {
      const btn = screen.getByTestId(`public-avatar-option-${robot.id}`);
      expect(btn).toBeDefined();
      expect(robot.url.includes('unsplash.com')).toBe(false);
    }
  });

  it('Point 8 : Choisir un avatar anonyme puis enregistrer = relire le profil donne le même avatar', async () => {
    const { PUBLIC_ROBOT_AVATARS } = await import('../../utils/publicIdentity');
    let savedProfile: SentinelleUser | null = { ...mockCitizenUser };
    vi.spyOn(UserRepository, 'get').mockImplementation(() => savedProfile);
    const saveSpy = vi.spyOn(UserRepository, 'save').mockImplementation((user) => {
      savedProfile = { ...user };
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

    // 1. Sélectionner un avatar robot dans la galerie (ex: Sentinelle Alpha)
    const targetRobot = PUBLIC_ROBOT_AVATARS[0];
    const robotBtn = await screen.findByTestId(`public-avatar-option-${targetRobot.id}`);
    fireEvent.click(robotBtn);

    // 2. Cliquer sur le bouton Enregistrer
    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    fireEvent.click(saveBtn);

    // 3. Vérifier que la sauvegarde s'est exécutée avec le bon avatar public
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      const lastSaved = saveSpy.mock.calls[saveSpy.mock.calls.length - 1][0];
      expect(lastSaved.publicAvatar).toBe(targetRobot.url);
    });

    // 4. Relire le profil depuis le repository = donne le même avatar choisi
    const reloaded = UserRepository.get();
    expect(reloaded?.publicAvatar).toBe(targetRobot.url);
    expect(reloaded?.publicAvatar).not.toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  it('Point 9 : Affiche une erreur claire si l\'enregistrement échoue (sans retour silencieux au défaut)', async () => {
    const { PUBLIC_ROBOT_AVATARS } = await import('../../utils/publicIdentity');
    const AuthContextModule = await import('../../context/AuthContext');

    const mockUpdate = vi.fn().mockRejectedValue(new Error('Erreur réseau Firestore : permission refusée ou document indisponible'));
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: mockCitizenUser,
      isGuest: false,
      isAuthenticated: true,
      firebaseUser: { uid: 'citizen_123' } as any,
      updateUserProfile: mockUpdate,
      signInWithGoogle: vi.fn(),
      signInWithApple: vi.fn(),
      signOutUser: vi.fn(),
      executeSignOut: vi.fn(),
      authError: null,
      setAuthError: vi.fn(),
      triggerAuthRequiredModal: vi.fn(),
      systemConfig: { appleLoginEnabled: false } as any
    } as any);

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

    // 1. Sélectionner un avatar robot
    const targetRobot = PUBLIC_ROBOT_AVATARS[1];
    const robotBtn = await screen.findByTestId(`public-avatar-option-${targetRobot.id}`);
    fireEvent.click(robotBtn);

    // 2. Soumettre le formulaire
    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    fireEvent.click(saveBtn);

    // 3. Vérifier que les messages d'erreur clairs s'affichent et que l'utilisateur en est averti
    await waitFor(() => {
      const footerError = screen.getByTestId('profile-save-error-footer');
      expect(footerError).toBeDefined();
      expect(footerError.textContent).toContain('Erreur réseau Firestore');

      const avatarSectionError = screen.getByTestId('public-avatar-error-banner');
      expect(avatarSectionError).toBeDefined();
      expect(avatarSectionError.textContent).toContain('Erreur réseau Firestore');
    });

    // Le formulaire d'édition ne s'est pas fermé silencieusement
    expect(screen.getByTestId('public-avatar-gallery')).toBeDefined();
  });

  it('Point 10 : Le module de sélection est compact (vignettes réduites et espacement optimisé)', async () => {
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

    const gallery = await screen.findByTestId('public-avatar-gallery');
    expect(gallery.className).toContain('gap-1.5');
    expect(gallery.className).toContain('grid-cols-4');

    const noneBtn = screen.getByTestId('public-avatar-option-none');
    expect(noneBtn.className).toContain('p-1.5');
    const imgWrapper = noneBtn.querySelector('div');
    expect(imgWrapper?.className).toContain('w-8 h-8');
  });
});

