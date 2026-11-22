import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { cityPresetToTerritoryNode } from '../utils/territoryAdapters';
import { IVORIAN_COMMUNES_AND_CITIES } from '../data/locations';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Seule Abidjan est ouverte par défaut', () => {
  it("les villes de l'intérieur restent verrouillées (le Fondateur peut les ouvrir)", () => {
    const interior = IVORIAN_COMMUNES_AND_CITIES.filter(c => c.category === 'interior');
    expect(interior.length).toBeGreaterThan(5);
    for (const c of interior) expect(cityPresetToTerritoryNode(c).territoryState).toBe('LOCKED');
  });
  it('Abidjan et ses communes sont ouvertes', () => {
    for (const c of IVORIAN_COMMUNES_AND_CITIES.filter(c => c.category !== 'interior'))
      expect(cityPresetToTerritoryNode(c).territoryState).toBe('OPEN');
  });
});

describe('Villes pas encore déployées : grisées avec un message gentil', () => {
  it('le sélecteur de ville grise les villes fermées et affiche un message au toucher', () => {
    const s = read('src/components/modals/ZoneSelectorModal.tsx');
    expect(s).toMatch(/opacity-50 grayscale/);
    expect(s).toMatch(/AfriSOS n'est pas encore déployé à/);
    expect(s).toMatch(/isSupremeFounder\(\)\) return false/);
  });
  it('la carte utilise un gris doux et non plus un rouge agressif', () => {
    const s = read('src/components/Views/MapView.tsx');
    const i = s.indexOf('// TERRITOIRE VERROUILLÉ (LOCKED)');
    const body = s.slice(i, i + 1800);
    expect(body).toMatch(/#9CA3AF/);
    expect(body).not.toMatch(/#DC2626/);
    expect(body).toMatch(/BIENTÔT/);
  });
  it('la fiche de la ville dit « AfriSOS arrive bientôt » aux citoyens', () => {
    expect(read('src/components/Views/MapView.tsx')).toMatch(/AfriSOS arrive bientôt à/);
  });
});
