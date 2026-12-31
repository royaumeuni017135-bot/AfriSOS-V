import { describe, it, expect } from 'vitest';
import fs from 'fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Espace Pro séparé (PWA installable), sur le modèle de l’adresse Fondateur', () => {
  it('le manifeste a sa propre portée /espace-pro et réutilise les icônes AfriSOS', () => {
    const m = JSON.parse(read('public/pro-manifest.json'));
    expect(m.name).toBe('AfriSOS Pro');
    expect(m.id).toBe('/espace-pro');
    expect(m.start_url).toBe('/espace-pro');
    expect(m.scope).toBe('/espace-pro');
    expect(m.display).toBe('standalone');
    for (const i of m.icons) expect(fs.existsSync('public' + i.src)).toBe(true);
  });
  it('le service worker est limité à /espace-pro et ne met aucune donnée en cache', () => {
    const sw = read('public/pro-sw.js');
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    expect(sw).toContain("startsWith('/espace-pro')");
    expect(sw).not.toContain('importScripts');
    const srv = read('server.ts');
    expect(srv).toContain('app.get("/pro-sw.js"');
    expect(srv).toContain('res.setHeader("Service-Worker-Allowed", "/espace-pro")');
    expect(srv).toContain('app.get("/pro-manifest.json"');
  });
  it('l’adresse est connue du serveur (pas de 404) et du client', () => {
    expect(read('server/seoPages.ts')).toContain('"/espace-pro"');
    expect(read('src/main.tsx')).toContain('/^\\/espace-pro(\\/|$)/i');
  });
  it('l’entrée Pro est légère : ni fil, ni carte, ni App complète', () => {
    const p = read('src/ProApp.tsx');
    expect(p).toContain('ProDashboardView');
    expect(p).toContain('standalone');
    expect(p).toContain('ModuleStatusGuard moduleId="pro_dashboard"');
    expect(p).not.toContain("from './App");
    expect(p).not.toContain('MapView');
    expect(p).not.toContain('HomeView');
    expect(p).toContain('noindex');
  });
  it('le serveur donne tout de suite à /espace-pro son nom et son manifeste, et la page respecte maintenance, erreurs de connexion et offres', () => {
    const srv = read('server.ts');
    expect(srv).toContain("=== '/espace-pro'");
    expect(srv).toContain('href="/pro-manifest.json"');
    const p = read('src/ProApp.tsx');
    expect(p).toContain('isMaintenanceActive(systemConfig');
    expect(p).toContain('authError');
    expect(p).toContain('<MonetizationDrawer');
  });
  it('un bouton d’accès existe dans l’espace Pro de l’appli, caché dans l’Espace Pro séparé', () => {
    const d = read('src/components/Views/ProDashboardView.tsx');
    expect(d).toContain('data-testid="pro-open-standalone"');
    expect(d).toContain('{!standalone && (');
  });
  it('menu latéral / barre du bas et carte en direct dans l’Espace Pro séparé', () => {
    const d = read('src/components/Views/ProDashboardView.tsx');
    expect(d).toContain('data-testid={standalone ? \'pro-native-layout\' : undefined}');
    expect(d).toContain('md:grid-cols-[200px_minmax(0,1fr)]');
    expect(d).toContain('liveIncidents={standalone ? incidents : undefined}');
    const m = read('src/components/pro/ProMapTab.tsx');
    expect(m).toContain('data-testid="pro-live-incidents"');
    expect(m).toContain("incendie: { emoji: '🔥'");
    const a = read('src/ProApp.tsx');
    expect(a).toContain('IncidentRepository.subscribe(load)');
    expect(a).toContain('incidents={liveIncidents}');
  });
  it('l’Espace Pro propose Entreprise ou Prestataire / Partenaire', () => {
    const a = read('src/ProApp.tsx');
    expect(a).toContain('data-testid="pro-space-chooser"');
    expect(a).toContain("PartnerSpaceView onBack={() => setSpace(null)}");
    expect(a).toContain("onBack={() => setSpace(null)} onOpenPlans");
    expect(a).toContain("'prestataire'");
  });
  it('l’adresse et les fichiers Fondateur ne changent pas', () => {
    expect(read('server/routes/seoAndHostRoutes.ts')).toContain('"/The_Throne_Of_Sylvester_Founder"');
    expect(read('public/founder-manifest.json')).toContain('/The_Throne_Of_Sylvester_Founder');
    expect(read('src/App.tsx')).toContain("'/founder-manifest.json'");
  });
});
