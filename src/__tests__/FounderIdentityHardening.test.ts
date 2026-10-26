import { describe, test, expect } from 'vitest';
import { getPublicAuthorName, isFounderOrCofounder } from '../utils/publicIdentity';
import { PublicationService } from '../services/PublicationService';
import { isSupremeFounder } from '../config/founder';
import { UserRepository } from '../repositories/UserRepository';

describe('Durcissement de l\'Identité Fondateur & Officielle', () => {

  test('1. Protection contre la suppression de compte : exige FOUNDER_UID ou le claim supremeFounder', () => {
    const founderUid = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';
    expect(isSupremeFounder(founderUid)).toBe(true);
    expect(isSupremeFounder('random_uid_123')).toBe(false);
  });

  test('2. Ne laisse plus isOfficial ou authorName="AfriSOS officiel" donner le statut officiel dans getPublicAuthorName', () => {
    const fakeOfficialAuthor = {
      authorId: 'user_fake_999',
      authorName: 'AfriSOS officiel',
      isOfficial: true,
      publicPseudo: 'Veilleur-123-456'
    };

    const result = getPublicAuthorName(fakeOfficialAuthor);
    expect(result).not.toBe('AfriSOS officiel');
    expect(result).toBe('Veilleur-123-456');
  });

  test('3. getPublicAuthorName : Fondateur Suprême (officiel vs citoyen) et Cofondateur (pseudo public sans authorName)', () => {
    const officialFounderAuthor = {
      authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      authorName: 'Jean-Hubert Sylvester',
      isOfficial: true,
      role: 'FOUNDER',
      publicPseudo: 'Veilleur-000-001'
    };

    const citizenFounderAuthor = {
      authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      authorName: 'Jean-Hubert Sylvester',
      isOfficial: false,
      role: 'USER',
      publicPseudo: 'Veilleur-000-001'
    };

    const cofounderAuthor = {
      authorId: 'cofounder_uid_555',
      authorName: 'Nom Secret Cofondateur',
      displayRole: 'COFOUNDER',
      isCoFounder: true,
      publicPseudo: 'Cofondateur-Alpha'
    };

    // Pour le Fondateur Suprême : ne renvoie JAMAIS son vrai nom 'Jean-Hubert Sylvester'
    expect(getPublicAuthorName(officialFounderAuthor)).toBe('Fondateur Suprême');
    expect(getPublicAuthorName(citizenFounderAuthor)).toBe('Veilleur-000-001');

    // Pour le Cofondateur : utilise son pseudo public, jamais son authorName 'Nom Secret Cofondateur'
    expect(getPublicAuthorName(cofounderAuthor)).toBe('Cofondateur-Alpha');
  });

  test('4. UserRepository sanitizes profile : displayRole is FOUNDER and badgeTitle is 👑 Fondateur Suprême', () => {
    const rawFounder = {
      uid: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      role: 'FOUNDER',
      displayRole: 'COFOUNDER',
      name: 'Fondateur',
      publicPseudo: 'Veilleur-000-001'
    };

    UserRepository.save(rawFounder as any);
    const sanitized = UserRepository.get();
    expect(sanitized?.role).toBe('FOUNDER');
    expect(sanitized?.displayRole).toBe('FOUNDER');
    expect(sanitized?.badgeTitle).toBe('👑 Fondateur Suprême');
  });

  test('5. Suppression de la détection par nom "KMJ" pour le nom d\'affichage du Fondateur', () => {
    const fakeKmjUser = {
      name: 'JHS KMJ',
      uid: 'ordinary_user_123'
    };

    expect(isSupremeFounder(fakeKmjUser)).toBe(false);
  });

});
