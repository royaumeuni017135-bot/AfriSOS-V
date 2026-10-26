import { describe, test, expect } from 'vitest';
import { getPublicAuthorName, isFounderOrCofounder } from '../utils/publicIdentity';
import { PublicationService } from '../services/PublicationService';
import { isSupremeFounder } from '../config/founder';

describe('Durcissement de l\'Identité Fondateur & Officielle', () => {

  test('1. Protection contre la suppression de compte : exige FOUNDER_UID ou le claim supremeFounder', () => {
    // Vérification de la détection stricte du Fondateur par UID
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

    // Pour un citoyen non-fondateur et non-sentinelle, getPublicAuthorName doit retourner son pseudonyme citoyen, pas "AfriSOS officiel"
    const result = getPublicAuthorName(fakeOfficialAuthor);
    expect(result).not.toBe('AfriSOS officiel');
    expect(result).toBe('Veilleur-123-456');
  });

  test('3. Pour le Fondateur Suprême, getPublicAuthorName renvoie le nom officiel du Fondateur', () => {
    const founderAuthor = {
      authorId: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
      authorName: 'Fondateur Suprême',
      publicPseudo: 'Veilleur-000-001'
    };

    expect(isFounderOrCofounder(founderAuthor)).toBe(true);
    expect(getPublicAuthorName(founderAuthor)).toBe('Fondateur Suprême');
  });

  test('4. PublicationService ne permet plus à isOfficial ou authorName="AfriSOS officiel" d\'usurper l\'identité officielle', () => {
    const isFounderResult = PublicationService.isFounder('fake_citizen@gmail.com', {
      authorId: 'citizen_888',
      authorName: 'AfriSOS officiel',
      isOfficial: true
    });

    expect(isFounderResult).toBe(false);
  });

  test('5. Suppression de la détection par nom "KMJ" pour le nom d\'affichage du Fondateur', () => {
    const fakeKmjUser = {
      name: 'JHS KMJ',
      uid: 'ordinary_user_123'
    };

    // Un utilisateur ordinaire qui s'appelle "JHS KMJ" ne doit PAS être reconnu comme Fondateur Suprême
    expect(isSupremeFounder(fakeKmjUser)).toBe(false);
  });

});
