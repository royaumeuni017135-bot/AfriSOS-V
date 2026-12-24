import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { setCachedPublicId, getCachedPublicId, stampAuthorPublicId, clearCachedPublicId } from '../services/PublicIdService';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Identifiant public sur les nouveaux contenus (étape 2)', () => {
  it("n'ajoute rien tant que l'identifiant est inconnu", () => {
    clearCachedPublicId();
    const p = { authorId: 'u1', text: 'x' };
    expect(stampAuthorPublicId(p, 'u1')).toEqual(p);
  });
  it("ajoute l'identifiant, sans toucher à authorId", () => {
    clearCachedPublicId();
    setCachedPublicId('u1', 'p0123456789abcdef');
    const out: any = stampAuthorPublicId({ authorId: 'u1', text: 'x' }, 'u1');
    expect(out.authorPublicId).toBe('p0123456789abcdef');
    expect(out.authorId).toBe('u1');
  });
  it("n'ajoute jamais l'identifiant d'un autre compte", () => {
    clearCachedPublicId();
    setCachedPublicId('u1', 'p0123456789abcdef');
    expect((stampAuthorPublicId({ authorId: 'u2' }, 'u1') as any).authorPublicId).toBeUndefined();
    expect(getCachedPublicId('u2')).toBe('');
  });
  it('refuse un identifiant mal formé', () => {
    clearCachedPublicId();
    setCachedPublicId('u1', 'uid-reel-123');
    expect(getCachedPublicId('u1')).toBe('');
  });
  it('les dépôts de données signent publications, commentaires et incidents', () => {
    expect(read('src/repositories/PublicationRepository.ts').match(/stampAuthorPublicId\(/g)?.length).toBe(2);
    expect(read('src/repositories/IncidentRepository.ts')).toMatch(/stampAuthorPublicId\(/);
  });
  it('les règles empêchent de se faire passer pour un autre identifiant', () => {
    const r = read('firestore.rules');
    expect((r.match(/authorPublicId == get\(/g) || []).length).toBe(6);
    expect((r.match(/'publicPseudo', 'publicId'/g) || []).length).toBe(2);
  });
  it('le rattrapage des anciens contenus ne supprime rien', () => {
    const s = read('server.ts') + read('server/identity/founderBackfillRoutes.ts');
    const i = s.indexOf('/api/founder/backfill-author-public-ids');
    const body = s.slice(i, i + 4500);
    expect(body).toMatch(/verifyFounderAuth/);
    expect(body).toMatch(/authorPublicId: pid/);
    expect(body).not.toMatch(/\.delete\(|FieldValue\.delete/);
  });
});
