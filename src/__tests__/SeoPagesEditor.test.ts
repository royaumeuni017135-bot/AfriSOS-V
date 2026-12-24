import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { PUBLIC_PAGES, SAFETY_NOTICE } from '../../server/seoPages';
import { textToHtml, htmlToText, sanitizeOverride, applyOverrides } from '../../server/seoPagesEdit';

const plain = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

describe('Éditeur des pages publiques', () => {
  it('le texte d\'origine passe dans l\'éditeur et revient sans rien perdre (liens, gras, encadré)', () => {
    for (const p of PUBLIC_PAGES) {
      const back = textToHtml(htmlToText(p.body, SAFETY_NOTICE), SAFETY_NOTICE);
      expect(plain(back)).toBe(plain(p.body));
      expect((back.match(/<a /g) || []).length).toBe((p.body.match(/<a /g) || []).length);
      expect((back.match(/<strong>/g) || []).length).toBe((p.body.match(/<strong>/g) || []).length);
    }
  });
  it('aucune balise, script ou lien dangereux ne passe', () => {
    const evil = textToHtml('<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n[ok](/faq) **<b>g</b>**', SAFETY_NOTICE);
    expect(evil.includes('<script')).toBe(false);
    expect(/href="javascript/.test(evil)).toBe(false);
    expect(evil.includes('<b>')).toBe(false);
    expect(evil.includes('href="/faq"')).toBe(true);
    expect(textToHtml('[a](/x" onclick="y)', SAFETY_NOTICE).includes('onclick="')).toBe(false);
  });
  it('champs obligatoires et longueurs contrôlés', () => {
    expect(sanitizeOverride({ title: '', description: 'd', heading: 'h', bodyText: 'x'.repeat(30) }).ok).toBe(false);
    expect(sanitizeOverride({ title: 't', description: 'd', heading: 'h', bodyText: 'court' }).ok).toBe(false);
    expect(sanitizeOverride({ title: 't', description: 'd', heading: 'h', bodyText: 'x'.repeat(30) }).ok).toBe(true);
  });
  it('seule la page modifiée change', () => {
    const out = applyOverrides(PUBLIC_PAGES, { faq: { title: 'T', description: 'D', heading: 'H', bodyText: 'Bonjour tout le monde, voici un texte.' } }, SAFETY_NOTICE);
    expect(out.find(p => p.path === '/faq')!.heading).toBe('H');
    expect(out.find(p => p.path === '/a-propos')!.heading).toBe(PUBLIC_PAGES[0].heading);
  });
  it('routes réservées au fondateur (vérifiées côté serveur) et écran branché au menu', () => {
    const srv = fs.readFileSync('server/founder/founderSettings.ts', 'utf8');
    const i = srv.indexOf('app.get("/api/founder/seo-pages"');
    const j = srv.indexOf('app.post("/api/founder/seo-pages"');
    expect(i).toBeGreaterThan(0);
    expect(srv.slice(i, i + 300)).toMatch(/verifyFounderAuth/);
    expect(srv.slice(j, j + 300)).toMatch(/verifyFounderAuth/);
    const drawer = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(drawer).toMatch(/public-page-edit-/);
    expect(drawer).toMatch(/PublicPagesEditorModal/);
  });
});
