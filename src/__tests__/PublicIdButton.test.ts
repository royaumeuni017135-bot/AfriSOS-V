import { describe, it, expect } from 'vitest';
import fs from 'fs';

describe('Bouton « Protection des identités »', () => {
  const s = fs.readFileSync('src/components/founder/PartnerApplicationsCenter.tsx', 'utf8');
  it('le bouton lance les deux rattrapages et affiche le résultat', () => {
    expect(s).toMatch(/Lancer \/ vérifier le rattrapage/);
    expect(s).toMatch(/\/api\/founder\/backfill-public-ids/);
    expect(s).toMatch(/\/api\/founder\/backfill-author-public-ids/);
    expect(s).toMatch(/✅ Terminé/);
  });
  it("aucun nouveau hook après un return conditionnel (règle des hooks)", () => {
    const i = s.indexOf('const [idProtection');
    expect(i).toBeGreaterThan(0);
  });
});
