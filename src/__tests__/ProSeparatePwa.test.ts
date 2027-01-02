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
    expect(read('src/components/pro/ProLoginScreen.tsx')).toContain('authError');
    expect(p).toContain('<ProLoginScreen');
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
  it('icône Pro propre (image fournie, fond noir) et page de connexion copie du pop-up', () => {
    const m = JSON.parse(read('public/pro-manifest.json'));
    expect(m.background_color).toBe('#000000');
    expect(m.icons.map((i: any) => i.src)).toContain('/icons/pro-icon-maskable-512.png');
    for (const f of ['pro-icon-192', 'pro-icon-512', 'pro-icon-maskable-192', 'pro-icon-maskable-512', 'pro-apple-touch-icon']) expect(fs.existsSync(`public/icons/${f}.png`)).toBe(true);
    const l = read('src/components/pro/ProLoginScreen.tsx');
    expect(l).toContain('signInOrSignUpWithEmail');
    expect(l).toContain('sendPasswordReset');
    expect(l).toContain('Compte AfriSOS Requis');
    expect(read('server.ts')).toContain('/icons/pro-apple-touch-icon.png');
  });
  it('l’Espace Pro propose Entreprise ou Prestataire / Partenaire', () => {
    const a = read('src/ProApp.tsx');
    expect(a).toContain('data-testid="pro-space-chooser"');
    expect(a).toContain("PartnerSpaceView reserveRight onBack={() => setSpace(null)}");
    expect(a).toContain("onBack={() => setSpace(null)} onOpenPlans");
    expect(a).toContain("'prestataire'");
    expect(a).toContain('<InfoBubble variant="icon"');
    expect(a).toContain('pro-space-help-');
    expect(a).toContain('data-testid="pro-offers-footer"');
    expect(read('src/components/Views/ProDashboardView.tsx')).toContain('<ProOffersTab');
  });
  it('marque Afri/SOS rouge/PRO doré, fond blanc-or / noir-or, et ouverture directe depuis l’app', () => {
    const b = read('src/components/pro/ProBrand.tsx');
    expect(b).toContain('text-[#E11D2E]">SOS');
    expect(b).toContain('proanim-gold');
    expect(b).toContain('dark:from-black');
    expect(b).toContain('prefers-reduced-motion');
    expect(read('src/ProApp.tsx')).toContain('<ProBrandHeader />');
    expect(read('src/components/pro/ProLoginScreen.tsx')).toContain('<ProBrandHeader compact />');
    const app = read('src/App.tsx');
    expect(app.match(/window\.location\.assign\('\/espace-pro'\)/g)?.length).toBe(2);
  });
  it('les pages Pro défilent (le #root de l’app est bloqué) et la langue est un petit menu en haut à droite', () => {
    const b = read('src/components/pro/ProBrand.tsx');
    expect(b).toContain('h-[100dvh] overflow-y-auto');
    const l = read('src/components/pro/ProLanguageToggle.tsx');
    expect(l).toContain('data-testid="pro-language-button"');
    expect(l).toContain("aria-haspopup=\"listbox\"");
    expect(l).toContain('fixed right-2');
    expect(l).toContain('w-10 h-10');
    expect(read('src/ProApp.tsx')).not.toContain('explique la différence');
    expect(read('src/ProApp.tsx')).toContain('<FounderModeSwitch />');
  });
  it('l’adresse et les fichiers Fondateur ne changent pas', () => {
    expect(read('server/routes/seoAndHostRoutes.ts')).toContain('"/The_Throne_Of_Sylvester_Founder"');
    expect(read('public/founder-manifest.json')).toContain('/The_Throne_Of_Sylvester_Founder');
    expect(read('src/App.tsx')).toContain("'/founder-manifest.json'");
  });
});

describe('Devis sur mesure et alertes de danger de l’Espace Pro', () => {
  const fleet = read('server/pro/fleetRoutes.ts');
  it('la demande de devis exige connexion, propriétaire/administrateur et limite par jour', () => {
    const i = fleet.indexOf('"/api/pro/quote-request"');
    expect(i).toBeGreaterThan(0);
    const block = fleet.slice(i, i + 3500);
    expect(block).toContain('proGate');
    expect(block).toContain('managerUids');
    expect(block).toContain('proRateLimit');
  });
  it('la liste et le statut des devis sont réservés au Fondateur', () => {
    for (const r of ['"/api/pro/admin/quote-requests"', '"/api/pro/admin/quote-status"']) {
      const i = fleet.indexOf(r);
      expect(i).toBeGreaterThan(0);
      expect(fleet.slice(i, i + 400)).toContain('verifyFounderAuth');
    }
  });
  it('les alertes de danger sont branchées dans l’Espace Pro', () => {
    expect(read('src/ProApp.tsx')).toContain('<ProDangerAlerts incidents={liveIncidents} />');
    expect(read('src/components/founder/BusinessCenter.tsx')).toContain('<QuoteRequestsPanel />');
  });
});

describe('Espace prestataire : le tableau de bord vit dans l’Espace Pro', () => {
  it('le bouton de l’application normale ouvre l’Espace Pro, espace prestataire', () => {
    const v = read('src/components/Views/ServicesView.tsx');
    expect(v).toContain("window.location.assign('/espace-pro?space=prestataire')");
    expect(v).not.toContain('PartnerSpaceView');
  });
  it('l’Espace Pro lit le lien ?space= et le retire de l’adresse', () => {
    const a = read('src/ProApp.tsx');
    expect(a).toContain("get('space')");
    expect(a).toContain("searchParams.delete('space')");
  });
});
