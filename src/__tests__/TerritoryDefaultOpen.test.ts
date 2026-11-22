import { describe, it, expect } from 'vitest';
import { cityPresetToTerritoryNode } from '../utils/territoryAdapters';
import { IVORIAN_COMMUNES_AND_CITIES } from '../data/locations';

describe('Villes ouvertes par défaut', () => {
  it("les villes de l'intérieur de la Côte d'Ivoire sont ouvertes", () => {
    const interior = IVORIAN_COMMUNES_AND_CITIES.filter(c => c.category === 'interior');
    expect(interior.length).toBeGreaterThan(5);
    for (const c of interior) expect(cityPresetToTerritoryNode(c).territoryState).toBe('OPEN');
  });
  it('Abidjan et ses communes restent ouvertes', () => {
    for (const c of IVORIAN_COMMUNES_AND_CITIES.filter(c => c.category !== 'interior'))
      expect(cityPresetToTerritoryNode(c).territoryState).toBe('OPEN');
  });
  it('un pays étranger reste verrouillé', () => {
    const n = cityPresetToTerritoryNode({ id: 'dakar', name: 'Dakar', country: 'Sénégal', flag: '', lat: 14.7, lng: -17.4, zoom: 12, category: 'interior' } as any);
    expect(n.territoryState).toBe('LOCKED');
  });
});
