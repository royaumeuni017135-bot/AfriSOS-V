import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('Liaison de numéro : pas d\'index Firestore composite requis', () => {
  it('les demandes de code (liaison et déliaison) ne combinent plus égalités et filtre de date', () => {
    const s = readFileSync('server.ts', 'utf8') + readFileSync('server/phone/phoneRoutes.ts', 'utf8');
    // Ancienne forme (déclenchait une erreur serveur quand l'index n'existait pas)
    expect(s).not.toMatch(/\.where\("phoneHash", "==", phoneHash\)\s*\.where\("createdAt", ">="/);
    expect(s).toMatch(/challengesAll\.docs\.filter/);
    expect(s).toMatch(/recentAll\.docs\.filter/);
  });
});
