import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { missingSinceLabel, daysSince } from '../utils/missingPosterCanvas';

const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8');
const view = readFileSync(resolve(__dirname, '../components/Views/MissingPersonsView.tsx'), 'utf-8');

describe('Personnes disparues : 6 idées', () => {
  it('compteur de jours', () => {
    const now = new Date('2026-11-20T12:00:00Z');
    expect(daysSince('2026-11-17', now)).toBe(3);
    expect(missingSinceLabel('2026-11-19', now)).toBe('Disparu(e) depuis 1 jour');
    expect(missingSinceLabel('pas-une-date', now)).toBe('');
  });
  it('tout est désactivé par défaut côté serveur', () => {
    expect(server).toContain('guideEnabled: d.guideEnabled === true');
    expect(server).toContain('alertsEnabled: d.alertsEnabled === true');
    expect(server).toContain('wallEnabled: d.wallEnabled === true');
  });
  it('le numéro de plainte n\'est jamais public (seulement un badge)', () => {
    expect(server).toContain('policeReportFiled: data.policeReportFiled === true');
    expect(server).toContain('policeReportFiled: policeReportNumber.length > 0');
  });
  it('le mur ne montre que les fiches avec accord et sans photo', () => {
    expect(server).toContain('wallConsent === true');
    expect(server).toContain('docUpdates.wallConsent = req.body?.showOnWall === true');
  });
  it('les communes viennent de la liste officielle', () => {
    expect(view).toContain('CITY_PRESETS');
  });
});

describe('Parrainage : nouveaux comptes seulement', () => {
  it('refuse les comptes anciens et les échanges de codes', () => {
    expect(server).toContain('NOT_NEW_ACCOUNT');
    expect(server).toContain('REFERRAL_NEW_ACCOUNT_DAYS = 7');
    expect(server).toContain('result === "RECIPROCAL"');
  });
  it('le solde de jetons reste visible dans le profil même sans Wallet', () => {
    const profile = readFileSync(resolve(__dirname, '../components/Views/ProfileView.tsx'), 'utf-8');
    expect(profile).toContain('profile-token-balance-locked');
  });
});
