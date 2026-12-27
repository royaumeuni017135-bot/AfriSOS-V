import { describe, it, expect } from 'vitest';
import fs from 'fs';
const r = (p: string) => fs.readFileSync(p, 'utf8');
describe('Roue : mode fondateur (test)', () => {
  const server = r('server.ts') + r('server/wheel/wheelRoutes.ts');
  it('le lot forcé exige env + fondateur suprême + code serveur', () => {
    const i = server.indexOf('MODE FONDATEUR (test)');
    const bloc = server.slice(i, i + 900);
    expect(bloc).toContain('testTokensGate');
    expect(bloc).toContain('checkTestCode');
  });
  it('un tour forcé ne fausse pas les statistiques', () => {
    expect(server).toContain('if (!forcedPrize) tx.set(statsRef');
  });
  it('le bouton n\'apparaît que pour le fondateur suprême', () => {
    expect(r('src/components/profile/WheelModal.tsx')).toContain('isSupremeFounder(authUser)');
  });
});
describe('Mon trajet → carte', () => {
  it('trajet en cours : la carte s\'ouvre, avec un bouton Arrêter', () => {
    expect(r('src/App.tsx')).toContain("changeTab('map')");
    expect(r('src/components/Views/MapView.tsx')).toContain('map-stop-trip');
  });
});
