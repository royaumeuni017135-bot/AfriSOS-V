import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { PUBLIC_SEO_PAGES } from '../config/publicSeoPages';
import { PUBLIC_PAGES } from '../../server/seoPages';

describe('Fondateur : raccourcis vers les pages publiques', () => {
  it('la liste du menu = les pages réellement servies par le serveur', () => {
    expect(PUBLIC_SEO_PAGES.map(p => p.path).join(',')).toBe(PUBLIC_PAGES.map(p => p.path).join(','));
    expect(PUBLIC_SEO_PAGES.length).toBe(4);
  });
  it('le bouton est sous « Diagnostic PWA » et réservé au Fondateur', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(d.includes('const showPublicPages = showSectionAppSupport && effectiveIsSuperFounder;')).toBe(true);
    expect(d.indexOf('data-testid="drawer-public-pages"')).toBeGreaterThan(d.indexOf('Diagnostic PWA'));
    expect(d.includes('{showPublicPages && (')).toBe(true);
    expect(d.includes('PUBLIC_SEO_PAGES.map')).toBe(true);
    expect(d.includes("window.open(pg.path, '_blank', 'noopener')")).toBe(true);
  });
});
