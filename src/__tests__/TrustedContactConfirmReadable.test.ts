import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

describe('Page de confirmation « contact de confiance » : lisible en thème clair + bouton retour', () => {
  const s = fs.readFileSync('src/components/SOSModal.tsx', 'utf8');
  const page = s.slice(s.indexOf('data-testid="trusted-contact-confirm-page"'));

  it('chaque texte pâle (emerald-300, red-300, amber-300) a une version foncée en thème clair', () => {
    const lines = page.split('\n').filter((l) => /text-(emerald|red|amber)-300/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(/light:text-(emerald|red|amber)-(800|900)/.test(l)).toBe(true);
  });
  it('les boutons J\'accepte / Je refuse / Me retirer restent lisibles en thème clair', () => {
    expect(page.includes('light:text-red-800')).toBe(true);
    expect(page.includes('light:bg-white')).toBe(true);
  });
  it('un bouton « Retour à AfriSOS » est toujours affiché', () => {
    expect(page.includes('data-testid="confirm-contact-back-btn"')).toBe(true);
    expect(page.includes("window.location.assign('/')")).toBe(true);
  });
});
