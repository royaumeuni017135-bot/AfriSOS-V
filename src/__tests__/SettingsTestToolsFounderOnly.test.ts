import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Les boutons « Tester la notification » et « Tester l'apparence SOS » des Paramètres
 * sont réservés au SEUL Fondateur Suprême (UID / claim) : ni cofondateurs, ni utilisateurs normaux.
 */
describe('Paramètres : outils de test réservés au Fondateur seul', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/components/Views/SettingsView.tsx'), 'utf8');
  const decl = source.slice(source.indexOf('const canTestPush'), source.indexOf('const canTestPush') + 260);

  it('canTestPush repose uniquement sur la reconnaissance du Fondateur Suprême', () => {
    expect(decl).toContain('isSupremeFounder');
    expect(decl).toContain('hasSupremeFounderClaim');
    expect(decl).toContain('!isGuest');
  });

  it('canTestPush ne dépend plus des cofondateurs ni de la prop isSuperFounder', () => {
    expect(decl).not.toContain('PublicationService.isFounder');
    expect(decl).not.toContain('isSuperFounder');
  });

  it('les deux boutons de test sont bien derrière canTestPush', () => {
    const idx = source.indexOf('{canTestPush && (');
    expect(idx).toBeGreaterThan(-1);
    const block = source.slice(idx, idx + 1600);
    expect(block).toContain('Tester la notification');
    expect(block).toContain("Tester l'apparence SOS");
  });
});
