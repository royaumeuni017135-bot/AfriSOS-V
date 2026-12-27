import { describe, it, expect } from 'vitest';
import fs from 'fs';

const server = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/identity/founderBackfillRoutes.ts', 'utf8') + fs.readFileSync('server/profile/profileEnsureRoutes.ts', 'utf8');
const rules = fs.readFileSync('firestore.rules', 'utf8');

describe('Identifiant public aléatoire (étape 1)', () => {
  it('le serveur crée un identifiant aléatoire et la table de correspondance', () => {
    expect(server).toMatch(/export async function executeEnsurePublicId/);
    expect(server).toMatch(/crypto\.randomBytes\(8\)/);
    expect(server).toMatch(/publicIdOwners/);
  });
  it("l'attribution à la connexion ne peut pas bloquer la connexion", () => {
    const i = server.indexOf('executeEnsurePublicId(adminDb, authUser.uid)');
    expect(server.slice(i - 40, i + 200)).toMatch(/try \{/);
    expect(server.slice(i, i + 300)).toMatch(/catch/);
  });
  it('le rattrapage est réservé au Fondateur', () => {
    const i = server.indexOf('/api/founder/backfill-public-ids');
    expect(server.slice(i, i + 700)).toMatch(/verifyFounderAuth/);
  });
  it("la table de correspondance n'est lisible par aucun client", () => {
    expect(rules).not.toMatch(/publicIdOwners/);
  });
  it("l'identifiant ne contient pas l'UID", () => {
    const i = server.indexOf('export async function executeEnsurePublicId');
    expect(server.slice(i, i + 1600)).toMatch(/'p' \+ crypto/);
  });
});
