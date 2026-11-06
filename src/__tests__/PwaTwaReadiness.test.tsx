import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { LegalTextView } from '../components/Views/LegalTextView';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import { handleAssetLinksJson } from '../../server';

describe('PWABuilder & Android TWA Readiness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. public/manifest.json contient lang="fr", dir="ltr", display_override, prefer_related_applications=false, shortcuts et screenshots 1080x1920 sans casser les icônes', () => {
    const manifestPath = path.join(process.cwd(), 'public', 'manifest.json');
    const raw = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(raw);

    expect(manifest.lang).toBe('fr');
    expect(manifest.dir).toBe('ltr');
    expect(manifest.id).toBe('/');
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toEqual(['standalone', 'minimal-ui']);
    expect(manifest.prefer_related_applications).toBe(false);

    // Icônes préservées
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
    expect(manifest.icons.some((i: any) => i.src === '/icons/icon-192.png')).toBe(true);
    expect(manifest.icons.some((i: any) => i.src === '/icons/icon-512.png')).toBe(true);
    expect(manifest.icons.some((i: any) => i.src === '/icons/icon-maskable-192.png')).toBe(true);
    expect(manifest.icons.some((i: any) => i.src === '/icons/icon-maskable-512.png')).toBe(true);

    // Shortcuts (Signaler, Carte, Mon profil) avec URL réelles
    expect(Array.isArray(manifest.shortcuts)).toBe(true);
    expect(manifest.shortcuts.length).toBe(3);
    const shortcutNames = manifest.shortcuts.map((s: any) => s.name);
    expect(shortcutNames).toEqual(['Signaler', 'Carte', 'Mon profil']);
    expect(manifest.shortcuts[0].url).toBe('/?tab=report');
    expect(manifest.shortcuts[1].url).toBe('/?tab=map');
    expect(manifest.shortcuts[2].url).toBe('/?tab=profile');

    // Screenshots 1080x1920 dans /public/screenshots/
    expect(Array.isArray(manifest.screenshots)).toBe(true);
    expect(manifest.screenshots.length).toBeGreaterThanOrEqual(1);
    for (const shot of manifest.screenshots) {
      expect(shot.sizes).toBe('1080x1920');
      expect(shot.src.startsWith('/screenshots/')).toBe(true);
    }

    // Emplacement documenté dans /public/screenshots/README.md
    const readmePath = path.join(process.cwd(), 'public', 'screenshots', 'README.md');
    expect(fs.existsSync(readmePath)).toBe(true);
  });

  it('2. GET /.well-known/assetlinks.json sert le squelette TWA valide avec Content-Type application/json et sans cache long', () => {
    const assetLinksPath = path.join(process.cwd(), 'public', '.well-known', 'assetlinks.json');
    expect(fs.existsSync(assetLinksPath)).toBe(true);

    const headers: Record<string, string> = {};
    let statusCode = 0;
    let body = '';

    const req: any = { method: 'GET', path: '/.well-known/assetlinks.json' };
    const res: any = {
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
      status: (code: number) => {
        statusCode = code;
        return res;
      },
      send: (payload: string) => {
        body = payload;
        return res;
      }
    };

    handleAssetLinksJson(req, res);

    expect(statusCode).toBe(200);
    expect(headers['content-type']).toContain('application/json');
    expect(headers['cache-control']).toContain('no-cache');
    expect(headers['cache-control']).toContain('no-store');

    const parsed = JSON.parse(body);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0].relation).toEqual(['delegate_permission/common.handle_all_urls']);
    expect(parsed[0].target.namespace).toBe('android_app');
    expect(parsed[0].target.package_name).toBe('com.afrisos.app');
    expect(Array.isArray(parsed[0].target.sha256_cert_fingerprints)).toBe(true);
    expect(parsed[0].target.sha256_cert_fingerprints).toEqual([]);
  });

  it('3. Pages publiques /privacy et /terms accessibles sans authentification avec le texte légal complet', () => {
    const onBack = vi.fn();
    const onTabChange = vi.fn();

    // Rendu de /privacy (initialTab="privacy")
    const { rerender } = render(
      <LegalTextView initialTab="privacy" onBack={onBack} onTabChange={onTabChange} />
    );

    expect(screen.getByText(/Politique de Confidentialité — AfriSOS/i)).toBeDefined();
    expect(screen.getByText(/La protection de vos données personnelles est notre priorité absolue/i)).toBeDefined();

    // Bascule sur l'onglet Conditions d'Utilisation
    fireEvent.click(screen.getByRole('button', { name: /Conditions d'Utilisation/i }));
    expect(onTabChange).toHaveBeenCalledWith('terms');
    expect(screen.getByText(/Conditions Générales d'Utilisation — AfriSOS/i)).toBeDefined();

    // Rendu direct de /terms (initialTab="terms")
    rerender(<LegalTextView initialTab="terms" onBack={onBack} onTabChange={onTabChange} />);
    expect(screen.getByText(/Conditions Générales d'Utilisation — AfriSOS/i)).toBeDefined();
  });

  it('4. Service Worker & Page hors ligne : public/offline.html ("Pas de connexion") existe et est pré-caché dans public/sw.js sans casser push-handlers.js', () => {
    const offlineHtmlPath = path.join(process.cwd(), 'public', 'offline.html');
    expect(fs.existsSync(offlineHtmlPath)).toBe(true);
    const offlineContent = fs.readFileSync(offlineHtmlPath, 'utf-8');
    expect(offlineContent).toContain('Pas de connexion');
    expect(offlineContent).toContain('lang="fr"');

    const swPath = path.join(process.cwd(), 'public', 'sw.js');
    const swContent = fs.readFileSync(swPath, 'utf-8');
    // Conserve les notifications push et le mécanisme de mise à jour
    expect(swContent).toContain("importScripts('/push-handlers.js')");
    expect(swContent).toContain("OFFLINE_FALLBACK_URL = '/offline.html'");
    expect(swContent).toContain('skipWaiting');
    expect(swContent).toContain('clients.claim()');
  });
});
