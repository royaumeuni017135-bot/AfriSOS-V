import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

const read = (p: string) => readFileSync(p, 'utf8');

describe("Page favorite de la barre du bas : pas d'en-tête propre", () => {
  const app = read('src/App.tsx');
  const header = read('src/components/Navigation/PageHeader.tsx');

  it("PageHeader n'affiche pas son titre quand la page est intégrée", () => {
    expect(header).toContain('useEmbeddedPage');
    expect(header).toContain('if (embedded)');
  });

  it("l'en-tête et la barre de l'accueil restent affichés pour la page favorite", () => {
    expect(app).toContain('const slotEmbedded = slotViewOpen !== null && secondaryView === slotViewOpen;');
    expect(app).toContain('slotEmbedded || (secondaryView ===');
    expect(app).toContain('<EmbeddedPageContext.Provider value={slotEmbedded}>');
  });

  it("le menu latéral et les autres ouvertures gardent l'en-tête de la page", () => {
    const drawer = app.slice(app.indexOf('const openViewFromDrawer'), app.indexOf('const changeTab'));
    expect(drawer).toContain('setSlotViewOpen(null)');
    expect(app).toContain('setSlotViewOpen(target);');
  });
});
