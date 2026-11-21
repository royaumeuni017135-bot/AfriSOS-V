import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { parseEmergencyNumbers, DEFAULT_ABOUT_SETTINGS } from '../services/aboutPageService';

describe('Page « Qui est derrière AfriSOS » : éléments activables', () => {
  it('tout est éteint par défaut', () => {
    const d = DEFAULT_ABOUT_SETTINGS as Record<string, unknown>;
    for (const k of ['showEmergency', 'showShare', 'showReport', 'showVersion']) expect(d[k] ?? false).toBe(false);
  });
  it('numéros par défaut si vide', () => {
    expect(parseEmergencyNumbers('').length).toBe(3);
  });
  it('rejette les lignes dangereuses ou mal formées', () => {
    const r = parseEmergencyNumbers('Police : 110\nHack : javascript:alert(1)\nsans numéro\nAmbulance : +225 27 20 00 00');
    expect(r.map((x) => x.label)).toEqual(['Police', 'Ambulance']);
  });
  it('limite à 6 numéros', () => {
    const t = Array.from({ length: 9 }, (_, i) => `N${i} : 1${i}${i}`).join('\n');
    expect(parseEmergencyNumbers(t)).toHaveLength(6);
  });
  it('la page n\'affiche chaque bloc que si le réglage est activé', () => {
    const v = readFileSync('src/components/Views/AboutAfriSOSView.tsx', 'utf8');
    for (const k of ['showEmergency === true', 'showShare === true', 'showReport === true', 'showVersion === true']) expect(v).toContain(k);
  });
});
