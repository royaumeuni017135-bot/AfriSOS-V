import { describe, test, expect, beforeEach, vi } from 'vitest';
import { 
  getSafePublicAvatar, 
  getPublicAuthorName,
  DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  PUBLIC_ROBOT_AVATARS,
  isReservedPseudo,
  isReservedTextTitle
} from '../../utils/publicIdentity';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { UserRepository } from '../../repositories/UserRepository';

describe('Politique d\'Affichage des Avatars - Fondateur, Cofondateur & Citoyens', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  test('1. FONDATEUR (avec photo Google ou Galerie) -> Doit afficher sa VRAIE PHOTO', () => {
    const founderUser = {
      authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      authorEmail: 'Jhs.kmj7@gmail.com',
      role: 'FOUNDER',
      authorAvatar: 'https://lh3.googleusercontent.com/a/ACg8ocKgWZUh88ICX_L_founder_photo'
    };

    const avatar = getSafePublicAvatar(founderUser, founderUser.authorAvatar);
    expect(avatar).toBe('https://lh3.googleusercontent.com/a/ACg8ocKgWZUh88ICX_L_founder_photo');
  });

  test('2. FONDATEUR avec Custom Claim supremeFounder sur session -> Doit afficher sa VRAIE PHOTO', () => {
    const founderWithClaim = {
      authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      tokenClaims: { supremeFounder: true },
      authorAvatar: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY...'
    };

    const avatar = getSafePublicAvatar(founderWithClaim, founderWithClaim.authorAvatar);
    expect(avatar).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY...');
  });

  test('2b. TENTATIVE D\'USURPATION (citoyen avec role COFOUNDER, email ou nom Fondateur) -> Doit être MASQUÉ par l\'AVATAR NEUTRE', () => {
    const imposterUser = {
      authorId: 'citizen_attacker_999',
      authorEmail: 'Jhs.kmj7@gmail.com',
      role: 'COFOUNDER',
      authorName: 'Fondateur AfriSOS Officiel',
      authorPseudo: 'Veilleur-000-001',
      authorAvatar: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY_private_stolen'
    };

    const avatar = getSafePublicAvatar(imposterUser, imposterUser.authorAvatar);
    expect(avatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  test('3. CITOYEN avec photo Google -> Doit être masquée par l\'AVATAR NEUTRE', () => {
    const citizenGoogleUser = {
      authorId: 'citizen_123',
      role: 'CITIZEN',
      authorAvatar: 'https://lh3.googleusercontent.com/a/ACg8ocJLA4tSXaYlt6_citizen_photo'
    };

    const avatar = getSafePublicAvatar(citizenGoogleUser, citizenGoogleUser.authorAvatar);
    expect(avatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  test('4. CITOYEN avec photo de Galerie (base64) -> Doit être masquée par l\'AVATAR NEUTRE', () => {
    const citizenGalleryUser = {
      authorId: 'citizen_456',
      role: 'CITIZEN',
      authorAvatar: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY_citizen'
    };

    const avatar = getSafePublicAvatar(citizenGalleryUser, citizenGalleryUser.authorAvatar);
    expect(avatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  test('5. CITOYEN avec avatar public robot/icône choisi -> Conserve son robot public, mais toute photo réelle (Unsplash ou galerie) reste privée', () => {
    const chosenRobotUrl = PUBLIC_ROBOT_AVATARS[0].url;
    const citizenWithRobot = {
      id: 'citizen_789',
      role: 'CITIZEN',
      avatar: 'data:image/jpeg;base64,private_photo_only_for_owner',
      publicAvatar: chosenRobotUrl
    };

    expect(getSafePublicAvatar(citizenWithRobot, citizenWithRobot.avatar)).toBe(chosenRobotUrl);

    // Option "Aucun" (publicAvatar vide) -> utilise l'avatar par défaut
    const citizenWithNone = {
      id: 'citizen_789',
      role: 'CITIZEN',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
      publicAvatar: ''
    };
    expect(getSafePublicAvatar(citizenWithNone, citizenWithNone.avatar)).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  test('6. Pseudos et Titres Réservés -> Doivent être systématiquement rejetés pour un citoyen', () => {
    // Titres réservés interdits
    expect(isReservedPseudo('fondateur')).toBe(true);
    expect(isReservedPseudo('Fondateur AfriSOS')).toBe(true);
    expect(isReservedPseudo('admin')).toBe(true);
    expect(isReservedPseudo('AfriSOS officiel')).toBe(true);
    expect(isReservedPseudo('Veilleur-000-001')).toBe(true);
    expect(isReservedPseudo('Veilleur-000-050')).toBe(true);
    expect(isReservedTextTitle('super_founder')).toBe(true);
    expect(isReservedTextTitle('moderateur')).toBe(true);
    expect(isReservedTextTitle('Fondateur')).toBe(true);
    expect(isReservedTextTitle('fondateur')).toBe(true);

    // Noms réels ordinaires autorisés (un citoyen peut s'appeler Raphaël Koffi)
    expect(isReservedTextTitle('Raphaël Koffi')).toBe(false);
    expect(isReservedTextTitle('moussa_diallo')).toBe(false);
    expect(isReservedTextTitle('Support Client')).toBe(false);

    // Pseudo checks (supportive ne contient pas de marque officielle, exact support est bloqué)
    expect(isReservedPseudo('Veilleur-457-587')).toBe(false);
    expect(isReservedPseudo('Raphaël Koffi')).toBe(false);
    expect(isReservedPseudo('supportive')).toBe(false);
    expect(isReservedPseudo('support')).toBe(true);
    expect(isReservedPseudo('raphael')).toBe(true);
  });

  test('7. Nom public : citoyen et sentinelle citoyenne utilisent uniquement le nom anonyme Veilleur, comptes officiels inchangés', () => {
    const citizenSentinel = {
      authorId: 'citizen_sentinel_42',
      authorName: 'Kouassi Jean',
      authorPseudo: 'jean_k',
      authorLevel: 'Sentinelle',
      role: 'SENTINEL'
    };
    const publicName = getPublicAuthorName(citizenSentinel);
    expect(publicName).toMatch(/^Veilleur-\d{3}-\d{3}$/);
    expect(publicName).not.toBe('Kouassi Jean');
    expect(publicName).not.toBe('jean_k');

    // Comptes officiels inchangés
    expect(
      getPublicAuthorName({
        authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
        role: 'FOUNDER',
        isOfficial: true
      })
    ).toBe('Fondateur Suprême');

    expect(
      getPublicAuthorName({
        authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
        authorName: 'AfriSOS officiel',
        isOfficial: true
      })
    ).toBe('AfriSOS officiel');
  });

  test('8. Anciennes publications et anciens signalements prennent automatiquement le nouvel avatar public à l\'affichage', () => {
    const newRobotAvatar = PUBLIC_ROBOT_AVATARS[2].url;
    vi.spyOn(UserRepository, 'get').mockReturnValue({
      id: 'citizen_old_pubs',
      name: 'Awa Koné',
      pseudo: 'awa_k',
      publicPseudo: 'Veilleur-482-109',
      role: 'USER',
      avatar: 'data:image/jpeg;base64,private_uploaded_photo',
      publicAvatar: newRobotAvatar
    } as any);

    const oldPublications = [
      {
        id: 'pub_old_1',
        authorId: 'citizen_old_pubs',
        authorName: 'Awa Koné',
        authorPseudo: 'awa_k',
        authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        caption: 'Ancienne publication 1',
        createdAt: '2026-01-10T10:00:00.000Z'
      },
      {
        id: 'pub_old_2',
        authorId: 'citizen_old_pubs',
        authorName: 'Awa Koné',
        authorPseudo: 'Veilleur-482-109',
        authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
        caption: 'Ancienne publication 2',
        createdAt: '2026-02-15T12:00:00.000Z'
      }
    ] as any;

    const normalizedPubs = PublicationRepository.normalizeAuthorAvatars(oldPublications);
    expect(normalizedPubs[0].authorAvatar).toBe(newRobotAvatar);
    expect(normalizedPubs[1].authorAvatar).toBe(newRobotAvatar);
    expect(normalizedPubs[0].authorName).toBe('Veilleur-482-109');
    expect(normalizedPubs[1].authorName).toBe('Veilleur-482-109');

    const oldIncidents = [
      {
        id: 'inc_1776000000001',
        authorId: 'citizen_old_pubs',
        authorName: 'Awa Koné',
        authorPseudo: 'awa_k',
        authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        title: 'Ancien signalement',
        description: 'Signalement test',
        createdAt: '2026-01-10T10:00:00.000Z'
      }
    ] as any;

    const normalizedIncs = IncidentRepository.normalizeAuthorAvatars(oldIncidents);
    expect(normalizedIncs[0].authorAvatar).toBe(newRobotAvatar);
    expect(normalizedIncs[0].authorName).toBe('Veilleur-482-109');
  });

});

