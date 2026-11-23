import { describe, it, expect } from 'vitest';
import fs from 'fs';

const map = fs.readFileSync('src/components/Views/MapView.tsx', 'utf8');
const mods = fs.readFileSync('src/config/defaultModules.ts', 'utf8');

describe('Carte : fiches au-dessus, micro pilotable par le Fondateur', () => {
  it('toutes les fiches de la carte ont un z-index au-dessus du micro (470) et de la bande (460)', () => {
    for (const id of ['map-selected-incident-sheet', 'map-selected-alert-sheet', 'map-selected-sos-sheet', 'map-selected-publication-sheet']) {
      const i = map.indexOf(`id="${id}"`);
      expect(i).toBeGreaterThan(-1);
      expect(map.slice(i, i + 400)).toContain('z-[600]');
    }
    expect(map).toContain('sm:w-96 z-[600]');
  });
  it('le micro est masqué quand le module map_voice_report est désactivé', () => {
    expect(map).toMatch(/isModuleCitizenVisible\('map_voice_report'\) && \(/);
    expect(mods).toContain("id: 'map_voice_report'");
  });
});
