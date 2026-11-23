import { describe, it, expect } from 'vitest';
import fs from 'fs';
const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Protections contre les plantages rares', () => {
  it("la page « Qui est derrière AfriSOS » ne plante pas si Firebase n'est pas prêt", () => {
    const s = read('src/components/Views/AboutAfriSOSView.tsx');
    expect(s).not.toMatch(/const canExport = Boolean\(getAuth\(\)\.currentUser\);/);
    expect(s).toMatch(/try \{ return Boolean\(getAuth\(\)\.currentUser\)/);
    expect(s).toMatch(/String\(about\?\.founderName \?\? ''\)/);
  });
  it("un SOS sans position ne fait pas planter le tableau Famille", () => {
    const s = read('src/components/Views/FamilyDashboardView.tsx');
    expect(s).toMatch(/sos\.location\?\.lat/);
    expect(s).not.toMatch(/sos\.location\.lat/);
  });
  it('une publication sans position ne fait pas planter', () => {
    const s = read('src/services/PublicationService.ts');
    expect(s).toMatch(/const inLoc: any = input\.location \|\| \{\}/);
  });
  it("l'écran d'erreur garde et permet de copier l'erreur", () => {
    const s = read('src/components/ErrorBoundary.tsx');
    expect(s).toMatch(/afrisos_last_error_v1/);
    expect(s).toMatch(/Copier l'erreur/);
  });
  it("pas d'attribut dupliqué sur les en-têtes Raphaël et Services", () => {
    for (const f of ['src/components/Views/CopilotView.tsx', 'src/components/Views/ServicesView.tsx']) {
      const s = read(f);
      const i = s.indexOf('<PageHeader');
      const j = s.indexOf('/>', s.indexOf('onBack', i));
      expect((s.slice(i, j).match(/\n\s+className=/g) || []).length).toBeLessThanOrEqual(1);
    }
  });
});
