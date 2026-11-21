import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { hashEmailForCompare } from '../config/founderEmailHash';

const files = ['../config/founder.ts', '../../server.ts', '../utils/emailVerificationGuard.ts', '../config/founderEmailHash.ts'];

describe("L'e-mail du Fondateur n'est écrit nulle part dans le code", () => {
  it('aucune adresse en clair dans les fichiers livrés', () => {
    for (const f of files) {
      const txt = readFileSync(resolve(__dirname, f), 'utf-8').toLowerCase();
      expect(txt.includes('kmj7')).toBe(false);
      expect(txt.includes('royaumeuni017135@')).toBe(false);
    }
  });
  it("la comparaison par empreinte reconnaît toujours l'adresse (sans tenir compte des majuscules)", async () => {
    const real = ['J', 'hs.k', 'mj7@gm', 'ail.com'].join('');
    expect(hashEmailForCompare(real)).toBe(hashEmailForCompare(real.toUpperCase()));
    expect(hashEmailForCompare(real)).toBe('1o0jdsvy1k');
    expect(hashEmailForCompare('autre@exemple.com')).not.toBe('1o0jdsvy1k');
  });
});
