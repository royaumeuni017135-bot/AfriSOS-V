import { describe, it, expect } from 'vitest';
import fs from 'fs';
const read = (p: string) => fs.readFileSync(p, 'utf8');
const map = read('src/components/Views/MapView.tsx');

describe('Carte : clôture directe par le Fondateur et miniature adaptée', () => {
  it('les 3 fenêtres ont un bouton Clôturer réservé au Fondateur', () => {
    for (const id of ['map-founder-close-sos', 'map-founder-close-publication', 'map-founder-close-incident']) {
      const i = map.indexOf(id);
      expect(i).toBeGreaterThan(0);
      expect(map.slice(i - 260, i)).toMatch(/isFounderAuthorized/);
    }
  });
  it('un élément clôturé disparaît de la carte tout de suite', () => {
    expect(map).toMatch(/closedLocalIds\.has\(pub\.id\)/);
    expect(map).toMatch(/mapClosedAt/);
    expect(map).toMatch(/closedLocalIds, sosRefreshTick\]/);
  });
  it('la miniature remplit le cadre sans bande noire et joue en muet', () => {
    expect(map).toMatch(/aspectRatio: selectedPublication\.mediaType === 'PHOTO'/);
    expect(map).toMatch(/absolute inset-0 w-full h-full object-cover/);
    expect(map).not.toMatch(/max-h-48 bg-black object-contain/);
    const i = map.indexOf('key={selectedPublication.id}');
    expect(map.slice(i, i + 600)).toMatch(/autoPlay[\s\S]*muted/);
  });
  it('le Centre d’urgence a un onglet Clôturés qui permet de réactiver', () => {
    const ec = read('src/components/founder/EmergencyCenter.tsx');
    expect(ec).toMatch(/CLÔTURÉS/);
    const p = read('src/components/founder/ClosedItemsPanel.tsx');
    expect(p).toMatch(/Réactiver/);
    expect(p).toMatch(/reopenOnMap/);
    expect(p).toMatch(/status: 'ACTIVE'/);
  });
  it('la clôture ne supprime rien', () => {
    const svc = read('src/services/MapClosureService.ts');
    expect(svc).not.toMatch(/deleteDoc/);
    expect(svc).toMatch(/mapClosedAt/);
  });
});
