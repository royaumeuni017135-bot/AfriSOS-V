import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('Communauté de confiance : modules masqués par défaut', () => {
  const ids = ['community_trust', 'referral', 'arrival_confirm', 'neighborhood_groups', 'transparency_report'];
  it.each(ids)('%s est HIDDEN et invisible aux citoyens par défaut', (id) => {
    const m = CANONICAL_DEFAULT_MODULES.find((x) => x.id === id);
    expect(m).toBeTruthy();
    expect(m!.status).toBe('HIDDEN');
    expect(m!.isCitizenVisible).toBe(false);
    expect(m!.showInHome).toBe(false);
  });
  it('les 4 services sont enfants du module parent', () => {
    const parent = CANONICAL_DEFAULT_MODULES.find((x) => x.id === 'community_trust');
    expect(parent!.childrenIds).toEqual(['referral', 'arrival_confirm', 'neighborhood_groups', 'transparency_report']);
  });
  it('rien dans l’accueil', () => {
    expect(read('src/components/Views/HomeView.tsx')).not.toContain('CommunityTrust');
  });
});

describe('Routes serveur de la communauté', () => {
  const server = read('server.ts') + read('server/community/neighborhood.ts') + read('server/community/referral.ts') + read('server/community/communityExtras.ts');
  it.each([
    '/api/referral/my-code',
    '/api/referral/redeem',
    '/api/neighborhood/groups',
    '/api/neighborhood/join',
    '/api/neighborhood/:id/messages',
    '/api/transparency/summary',
    '/api/founder/community-stats'
  ])('route %s', (r) => {
    expect(server).toContain(`"${r}"`);
  });
  it('le parrainage refuse son propre code et un second code', () => {
    expect(server).toContain('"SELF"');
    expect(server).toContain('"ALREADY"');
  });
  it('la transparence n’expose aucun auteur', () => {
    const i = server.indexOf('"/api/transparency/summary"');
    const block = server.slice(i, i + 2500);
    expect(block).not.toContain('authorId');
    expect(block).not.toContain('authorName');
  });
});

describe('Interrupteur appliqué côté serveur', () => {
  it('les 9 routes de voisinage/transparence passent par gateCommunity et les 2 routes de parrainage par gateReferral (masqué = refusé)', () => {
    const server = read('server.ts') + read('server/community/neighborhood.ts') + read('server/community/referral.ts') + read('server/community/communityExtras.ts');
    expect(server.match(/gateCommunity\(req, res,/g)?.length).toBe(9);
    expect(server.match(/gateReferral\(req, res\)/g)?.length).toBe(2);
    expect(server).toContain('defaultStatus: "HIDDEN"');
  });
});
