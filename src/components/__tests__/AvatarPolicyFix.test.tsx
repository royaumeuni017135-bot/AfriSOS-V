import { describe, test, expect } from 'vitest';
import { 
  getSafePublicAvatar, 
  DEFAULT_NEUTRAL_PUBLIC_AVATAR,
  isReservedPseudo,
  isReservedTextTitle
} from '../../utils/publicIdentity';

describe('Politique d\'Affichage des Avatars - Fondateur, Cofondateur & Citoyens', () => {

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

  test('5. CITOYEN avec avatar simple gratuit (Unsplash) -> Doit CONSERVER son avatar simple', () => {
    const simpleAvatarUrl = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb';
    const citizenSimpleUser = {
      authorId: 'citizen_789',
      role: 'CITIZEN',
      authorAvatar: simpleAvatarUrl
    };

    const avatar = getSafePublicAvatar(citizenSimpleUser, citizenSimpleUser.authorAvatar);
    expect(avatar).toBe(simpleAvatarUrl);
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

});
