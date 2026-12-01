import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

describe('Polices non bloquantes (vitesse de la page)', () => {
  it("index.css ne charge plus Google Fonts par @import (il bloquait l'affichage)", () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).not.toMatch(/@import\s+url\(['"]?https?:\/\/fonts\.googleapis\.com/);
    expect(css.trimStart().startsWith('@import "tailwindcss";')).toBe(true);
  });
  it("les mêmes polices restent chargées après l'affichage par deferredStyles", () => {
    const js = readFileSync('src/utils/deferredStyles.ts', 'utf8');
    for (const f of ['Barlow+Condensed', 'Caveat', 'Dancing+Script', 'Inter', 'Marck+Script', 'Playfair+Display', 'Plus+Jakarta+Sans', 'Roboto']) {
      expect(js).toContain(`family=${f}`);
    }
    expect(js).toMatch(/display=swap/);
    expect(readFileSync('src/main.tsx', 'utf8')).toMatch(/loadDeferredStyles\(\)/);
  });
});
