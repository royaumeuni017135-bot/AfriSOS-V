import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Vitesse : chargement à la demande', () => {
  it('Réglages, Communications, Expiré et Annonce sont chargés à la demande, pas au démarrage', () => {
    const app = read('src/App.tsx');
    for (const v of ['SettingsView', 'CommunicationsView', 'ExpiredView', 'AnnouncementDetailView']) {
      expect(app.includes(`const ${v} = lazyView(`)).toBe(true);
      expect(app.includes(`import { ${v} } from`)).toBe(false);
    }
  });
  it('le SOS et l\'accueil restent chargés tout de suite', () => {
    const app = read('src/App.tsx');
    expect(app.includes("import { SOSModal, TrustedContactConfirmPublicView } from './components/SOSModal';")).toBe(true);
    expect(app.includes("import { HomeView } from './components/Views/HomeView';")).toBe(true);
  });
  it('l\'événement Communications est dans un petit fichier partagé (le menu ne tire plus tout l\'écran)', () => {
    expect(read('src/components/Navigation/LeftDrawer.tsx').includes("../../utils/communicationsEvents")).toBe(true);
    expect(read('src/components/Navigation/LeftDrawer.tsx').includes("../Views/CommunicationsView")).toBe(false);
    expect(read('src/components/Views/CommunicationsView.tsx').includes('export { COMMUNICATIONS_SEEN_EVENT }')).toBe(true);
  });
  it('le logo est servi en WebP léger avec repli PNG', () => {
    const logo = read('src/components/branding/AfriSOSLogo.tsx');
    expect(logo.includes('afrisos-symbol-dark-384.webp')).toBe(true);
    expect(logo.includes('afrisos-symbol-dark-384.png')).toBe(true);
    expect(fs.statSync('public/branding/afrisos-symbol-dark-384.webp').size < 40000).toBe(true);
  });
  it('les images et logos ont un cache de 7 jours', () => {
    expect(read('server.ts').includes("max-age=604800")).toBe(true);
  });
});
