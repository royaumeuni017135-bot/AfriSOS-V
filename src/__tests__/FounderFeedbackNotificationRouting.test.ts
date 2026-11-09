import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Clic sur une notification « retour utilisateur » (bug / suggestion) : le Fondateur doit arriver
 * dans son module Fondateur, section retours, même si l'app démarre à froid (compte pas encore chargé).
 */
describe('Notification retour Fondateur : routage fiable', () => {
  const src = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  it('le routage lit des références à jour, pas la valeur figée du premier rendu', () => {
    const start = src.indexOf('const routeToFounderFeedback');
    expect(start).toBeGreaterThan(-1);
    const body = src.slice(start, start + 900);
    expect(body).toContain('isSuperFounderRef.current');
    expect(body).toContain('isAuthLoadingRef.current');
    expect(body).toContain('pendingFounderFeedbackRef.current = { fbId }');
    expect(body).not.toContain('isSuperFounder)');
  });

  it("l'intention en attente est rejouée quand le compte a fini de charger", () => {
    const idx = src.indexOf('const pending = pendingFounderFeedbackRef.current;');
    expect(idx).toBeGreaterThan(-1);
    const block = src.slice(idx, idx + 400);
    expect(block).toContain('if (!pending || loading) return;');
    expect(block).toContain('routeToFounderFeedback(pending.fbId)');
  });

  it("le lien de notification (URL) et le message du service worker utilisent ce même routage", () => {
    expect(src).toContain('routeToFounderFeedback(fbId);');
    expect(src).toContain('routeToFounderFeedback(fbId || null);');
    // Plus aucune ancienne branche qui renvoie à l'accueil selon une valeur figée
    const oldPattern = /founder_feedback'[\s\S]{0,300}if \(isSuperFounder\) \{/;
    expect(oldPattern.test(src)).toBe(false);
  });
});
