import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { missingSinceLabel, daysSince } from '../utils/missingPosterCanvas';

const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/missing/missingPersons.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/community/referral.ts'), 'utf-8');
const view = readFileSync(resolve(__dirname, '../components/Views/MissingPersonsView.tsx'), 'utf-8');

describe('Personnes disparues : 6 idées', () => {
  it('compteur de jours', () => {
    const now = new Date('2026-11-20T12:00:00Z');
    expect(daysSince('2026-11-17', now)).toBe(3);
    expect(missingSinceLabel('2026-11-19', now)).toBe('Disparu(e) depuis 1 jour');
    expect(missingSinceLabel('pas-une-date', now)).toBe('');
  });
  it('le guide et les alertes restent désactivés par défaut, le mur est activé sauf désactivation explicite', () => {
    expect(server).toContain('guideEnabled: d.guideEnabled === true');
    expect(server).toContain('alertsEnabled: d.alertsEnabled === true');
    expect(server).toContain('wallEnabled: d.wallEnabled !== false');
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

describe('Accueil : petites simplifications', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf-8');
  it("l'ancienneté est masquée pour les publications officielles sans date de fin", () => {
    const feed = read('../components/shared/FeedCard.tsx');
    expect(feed).toContain('!(pub.isOfficial && !pub.validUntil)');
  });
  it("le slogan change dans l'en-tête seulement", () => {
    expect(read('../components/Navigation/Header.tsx')).toContain('Alertes de ton quartier');
    expect(read('../components/Navigation/LeftDrawer.tsx')).toContain('Le SOS à portée de main');
  });
  it('le bouton SOS flottant est un peu plus petit mais garde son contenu', () => {
    const home = read('../components/Views/HomeView.tsx');
    const i = home.indexOf('floating-sos-button');
    const seg = home.slice(i, home.indexOf('</button>', i));
    expect(seg).toContain('w-12 h-12');
    expect(seg).toContain('ShieldAlert');
    expect(seg).toContain('SOS');
  });
});
