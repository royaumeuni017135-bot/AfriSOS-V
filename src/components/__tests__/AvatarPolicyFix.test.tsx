import { describe, test, expect } from 'vitest';
import { getSafePublicAvatar, DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../../utils/publicIdentity';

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

  test('2. COFONDATEUR (avec photo de Galerie base64) -> Doit afficher sa VRAIE PHOTO', () => {
    const cofounderUser = {
      authorId: 'cofounder_uid_999',
      authorEmail: 'cofondateur.officiel@afrisos.org',
      role: 'COFOUNDER',
      authorAvatar: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY...'
    };

    const avatar = getSafePublicAvatar(cofounderUser, cofounderUser.authorAvatar);
    expect(avatar).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHY...');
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

});
