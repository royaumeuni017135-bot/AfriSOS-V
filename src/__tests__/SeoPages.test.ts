import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import {
  PUBLIC_PAGES, isPrivatePath, isKnownSpaPath, isWwwHost, isNonProductionHost,
  buildRobotsTxt, buildSitemapXml, renderPublicPage
} from '../../server/seoPages';

const FOUNDER = '/The_Throne_Of_Sylvester_Founder';

describe('SEO : robots.txt et sitemap', () => {
  it('robots.txt autorise le site, interdit /api/ et /s/, donne le plan du site, sans chemin fondateur', () => {
    const r = buildRobotsTxt(false);
    expect(r.includes('Allow: /')).toBe(true);
    expect(r.includes('Disallow: /api/')).toBe(true);
    expect(r.includes('Disallow: /s/')).toBe(true);
    expect(r.includes('Sitemap: https://afrisos.online/sitemap.xml')).toBe(true);
    expect(r.includes('Throne')).toBe(false);
    expect(fs.readFileSync('public/robots.txt', 'utf8').includes('Throne')).toBe(false);
  });
  it('le site de test est entièrement interdit', () => {
    expect(isNonProductionHost('afrisos-test.onrender.com')).toBe(true);
    expect(isNonProductionHost('afrisos.online')).toBe(false);
    expect(buildRobotsTxt(true).includes('Disallow: /')).toBe(true);
  });
  it('sitemap : seulement les pages publiques, sans chemin fondateur ni /api ni /s', () => {
    const x = buildSitemapXml('2026-11-30');
    expect(x.includes('<loc>https://afrisos.online/</loc>')).toBe(true);
    for (const p of PUBLIC_PAGES) expect(x.includes(`<loc>https://afrisos.online${p.path}</loc>`)).toBe(true);
    expect(x.includes('Throne')).toBe(false);
    expect(x.includes('/api/')).toBe(false);
    expect(x.includes('/s/')).toBe(false);
  });
});

describe('SEO : pages publiques', () => {
  it('les 4 pages demandées existent avec titre, canonical, description et vrai texte', () => {
    const paths = PUBLIC_PAGES.map(p => p.path);
    expect(paths.includes('/a-propos')).toBe(true);
    expect(paths.includes('/comment-ca-marche')).toBe(true);
    expect(paths.includes('/faq')).toBe(true);
    expect(paths.includes('/politique-de-confidentialite')).toBe(true);
    for (const p of PUBLIC_PAGES) {
      const html = renderPublicPage(p);
      expect(html.includes(`<link rel="canonical" href="https://afrisos.online${p.path}">`)).toBe(true);
      expect(html.includes('lang="fr"')).toBe(true);
      expect(html.includes('bêta')).toBe(false);
      expect(html.includes('ne remplace jamais les secours')).toBe(true);
      expect(html.length > 1500).toBe(true);
      expect(html.includes('Throne')).toBe(false);
    }
  });
});

describe('SEO : adresses', () => {
  it('pages privées non indexables', () => {
    expect(isPrivatePath('/api/x', FOUNDER)).toBe(true);
    expect(isPrivatePath('/s/abc', FOUNDER)).toBe(true);
    expect(isPrivatePath(FOUNDER, FOUNDER)).toBe(true);
    expect(isPrivatePath('/faq', FOUNDER)).toBe(false);
    expect(isPrivatePath('/', FOUNDER)).toBe(false);
  });
  it('adresses de l\'application conservées, le reste en 404', () => {
    for (const ok of ['/', FOUNDER, '/s/abcdef', '/position-partagee/xyz', '/c/AbCdEfGh12', '/verify-pass/u1', '/auth/action', '/privacy', '/terms', '/conditions', '/cgu', '/confidentialite', '/pwa-diagnostic']) {
      expect(isKnownSpaPath(ok, FOUNDER)).toBe(true);
    }
    for (const bad of ['/n-importe-quoi', '/wp-admin', '/c/court', '/admin']) {
      expect(isKnownSpaPath(bad, FOUNDER)).toBe(false);
    }
  });
  it('www est redirigé', () => {
    expect(isWwwHost('www.afrisos.online')).toBe(true);
    expect(isWwwHost('afrisos.online')).toBe(false);
  });
});

describe('SEO : index.html et server.ts', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/routes/seoAndHostRoutes.ts', 'utf8');
  it('index.html a canonical, Open Graph, Twitter, JSON-LD et lang fr', () => {
    expect(html.includes('<html lang="fr"')).toBe(true);
    expect(html.includes('rel="canonical" href="https://afrisos.online/"')).toBe(true);
    expect(html.includes('og:title')).toBe(true);
    expect(html.includes('twitter:card')).toBe(true);
    expect(html.includes('"@type":"Organization"')).toBe(true);
    expect(html.includes('"@type":"WebApplication"')).toBe(true);
    expect(html.includes('Throne')).toBe(false);
  });
  it('server.ts : en-tête noindex, redirection 301 www, 404 réel', () => {
    expect(srv.includes('X-Robots-Tag')).toBe(true);
    expect(srv.includes('res.redirect(301, `https://afrisos.online')).toBe(true);
    expect(srv.includes('res.status(404).type(')).toBe(true);
  });
});
