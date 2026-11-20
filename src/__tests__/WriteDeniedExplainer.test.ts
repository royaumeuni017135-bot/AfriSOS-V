import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { MESSAGES, isPermissionDenied } from '../utils/writeDeniedExplainer';

const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf-8');

describe('Refus d\'écriture : message clair en français', () => {
  it('reconnaît les erreurs de droits', () => {
    expect(isPermissionDenied({ code: 'permission-denied' })).toBe(true);
    expect(isPermissionDenied({ message: 'Missing or insufficient permissions.' })).toBe(true);
    expect(isPermissionDenied({ code: 'unavailable' })).toBe(false);
  });
  it('chaque cas a un message en français avec une action', () => {
    expect(MESSAGES.EMAIL).toContain('Confirme ton adresse e-mail');
    expect(MESSAGES.PSEUDO).toContain('réessaie');
    expect(MESSAGES.SESSION).toContain('Reconnecte-toi');
  });
  it('signalements, publications et commentaires utilisent l\'explication', () => {
    expect(read('../repositories/IncidentRepository.ts')).toContain('explainWriteDenied');
    expect(read('../repositories/PublicationRepository.ts')).toContain('explainWriteDenied');
    expect(read('../services/PublicationService.ts')).toContain('explainWriteDenied');
  });
  it('le profil synchronisé ne contient aucun champ interdit par les règles', () => {
    const auth = read('../context/AuthContext.tsx');
    const block = auth.slice(auth.indexOf('const profileToSync'), auth.indexOf('await setDoc(userRef, profileToSync'));
    for (const f of ['level:', 'points:', 'status:', 'role:', 'publicPseudo:']) {
      expect(block.includes(f) && !block.includes('// SOUVERAINETÉ')).toBe(false);
    }
  });
});
