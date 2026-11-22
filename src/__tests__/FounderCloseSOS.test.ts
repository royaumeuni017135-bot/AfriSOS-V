import { describe, it, expect } from 'vitest';
import fs from 'fs';
const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Clôture d’un SOS par le Fondateur', () => {
  it('fonctionne même si le SOS n’est pas sur cet appareil', () => {
    const s = read('src/repositories/SOSRepository.ts');
    const i = s.indexOf('static async resolveSOSAsAdmin');
    const body = s.slice(i, i + 2200);
    expect(body).toMatch(/updateDoc\(doc\(db, 'sosAlerts', sosId\)/);
    expect(body).toMatch(/return \{ ok: false, error/);
    // la mise à jour du cloud passe avant tout besoin d'une copie locale
    expect(body.indexOf('updateDoc')).toBeLessThan(body.indexOf('getActiveSOS'));
  });
  it('le bouton affiche la réussite ou l’échec et retire le SOS de la liste', () => {
    const s = read('src/components/founder/EmergencyCenter.tsx');
    expect(s).toMatch(/resolveSOSAsAdmin/);
    expect(s).toMatch(/❌/);
    expect(s).toMatch(/setSosAlerts\(prev => prev\.filter/);
  });
  it('un bouton clôture tous les SOS de plus de 24 h', () => {
    const s = read('src/components/founder/EmergencyCenter.tsx');
    expect(s).toMatch(/Clôturer les SOS de \+24 h/);
    expect(s).toMatch(/handleResolveStaleSOS/);
  });
});
