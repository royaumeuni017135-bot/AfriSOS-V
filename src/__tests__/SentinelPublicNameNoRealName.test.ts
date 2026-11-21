import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const svc = readFileSync(resolve(__dirname, '../services/SentinelService.ts'), 'utf-8');
const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8');

describe('Profil Sentinelle public : pas de vrai nom', () => {
  it('le client publie le pseudo public à la place du nom', () => {
    expect(svc).toContain('userName: publicName, publicPseudo: publicName');
    expect(svc).toContain('publicPseudo');
  });
  it('la route de nettoyage corrige aussi les anciens noms', () => {
    expect(server).toContain('nameNeedsFix');
    expect(server).toContain('userName: publicName, publicPseudo: publicName');
  });
});
