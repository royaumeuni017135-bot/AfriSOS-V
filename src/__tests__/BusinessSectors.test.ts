import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanSectorLabel, displaySector, ALL_PRO_SECTORS, ALL_VEHICLE_TYPES, BASE_PRO_SECTORS, getSectorVocab, sectorChoices, isNewProSector, SECTOR_VOCAB, NEW_PRO_SECTORS } from '../shared/businessSectors';

const read = (p: string) => readFileSync(p, 'utf8');

describe('secteurs entreprise', () => {
  it('les 6 secteurs d\'origine restent valides', () => {
    for (const s of BASE_PRO_SECTORS) expect(ALL_PRO_SECTORS).toContain(s);
    for (const t of ['Taxi', 'VTC', 'Moto', 'Voiture', 'Camion', 'Livraison', 'Autre']) expect(ALL_VEHICLE_TYPES).toContain(t);
  });
  it('vocabulaire transport inchangé', () => {
    const v = getSectorVocab('Transport');
    expect(v.fleetTitle).toBe('Véhicules de la flotte');
    expect(v.addUnit).toBe('Ajouter un véhicule');
    expect(v.assignLabel).toBe('Chauffeur :');
    expect(getSectorVocab(undefined)).toBe(v);
    expect(getSectorVocab('inconnu')).toBe(v);
  });
  it('chaque nouveau secteur a un vocabulaire et un type par défaut valide', () => {
    for (const s of NEW_PRO_SECTORS) {
      const v = SECTOR_VOCAB[s];
      expect(v).toBeTruthy();
      expect(v.typeOptions.map((o) => o.value)).toContain(v.defaultType);
      for (const o of v.typeOptions) expect(ALL_VEHICLE_TYPES).toContain(o.value);
    }
  });
  it('nouveaux secteurs cachés sans le module', () => {
    const closed = sectorChoices(false).map((o) => o.value);
    for (const s of NEW_PRO_SECTORS) expect(closed).not.toContain(s);
    const open = sectorChoices(true).map((o) => o.value);
    for (const s of NEW_PRO_SECTORS) expect(open).toContain(s);
    expect(sectorChoices(false, 'Sante').map((o) => o.value)).toContain('Sante');
    expect(isNewProSector('Sante')).toBe(true);
    expect(isNewProSector('Taxi')).toBe(false);
  });
  it('serveur : module vérifié à la création et à la modification', () => {
    expect(read('server.ts')).toMatch(/isNewProSector\(sector\)[\s\S]{0,200}"business_sectors"/);
    expect(read('server/pro/fleetRoutes.ts')).toMatch(/isNewProSector\(sector\)[\s\S]{0,200}"business_sectors"/);
  });
  it('module caché par défaut', () => {
    const s = read('src/config/defaultModules.ts');
    expect(s).toMatch(/id: 'business_sectors',[\s\S]{0,700}status: 'HIDDEN'/);
  });
  it('simulateur Fondateur : secteurs (mode test) et proches (faux cercle, rien envoyé)', () => {
    const d = read('src/components/Views/ProDashboardView.tsx');
    expect(d).toMatch(/isTestMode && simState !== null[\s\S]{0,300}Simuler un secteur/);
    const f = read('src/components/Family/FamilyTripShare.tsx');
    expect(f).toMatch(/isSuperFounder && !isGuest/);
    expect(f).toMatch(/rien n'est envoyé pour de vrai/);
  });
  it('chaque secteur a son thème, Autre englobe tous les métiers', () => {
    for (const k of Object.keys(SECTOR_VOCAB)) {
      expect(SECTOR_VOCAB[k].emoji.length > 0).toBe(true);
      expect(/^#[0-9A-Fa-f]{6}$/.test(SECTOR_VOCAB[k].accent)).toBe(true);
    }
    expect(SECTOR_VOCAB.Autre.label).toContain('tous secteurs');
  });
  it('page pro : accueil rangé (outils dans les onglets) + choix du secteur en cartes', () => {
    const d = read('src/components/Views/ProDashboardView.tsx');
    expect(d).not.toMatch(/Plus d'outils/);
    expect(d).toMatch(/activeTab === 'reglages'[\s\S]{0,200}ProSubscriptionCard/);
    expect(d).toMatch(/limitsLabel/);
    expect(d).toMatch(/sectorVocab\.tagline/);
    expect(read('src/components/pro/ProModals.tsx')).toMatch(/role="radiogroup"[\s\S]{0,200}sectorCards/);
  });
  it('serveur : type d\'unité de secteur refusé pour un autre secteur', () => {
    expect(read('server.ts')).toMatch(/isNewVehicleType\(type\) && !isNewProSector\(access\.biz\.sector\)/);
  });
  it('nom de secteur écrit par l\'utilisateur (Autre)', () => {
    const ok = cleanSectorLabel('  Pharmacie  de   quartier ');
    expect(ok.ok && (ok as any).value).toBe('Pharmacie de quartier');
    expect(cleanSectorLabel('').ok && (cleanSectorLabel('') as any).value === null).toBe(true);
    expect(cleanSectorLabel('Appelle 07 01 02 03 04').ok).toBe(false);
    expect(cleanSectorLabel('moi@mail.com').ok).toBe(false);
    expect(cleanSectorLabel('visite www.site.ci').ok).toBe(false);
    expect(cleanSectorLabel('a').ok).toBe(false);
    expect(displaySector('Autre', 'Pharmacie')).toBe('Pharmacie');
    expect(displaySector('Transport', null)).toBe('Transport');
    expect(displaySector('Sante', null)).toContain('Santé');
    expect(read('server.ts')).toMatch(/cleanSectorLabel\(sector === "Autre"/);
    expect(read('server/pro/fleetRoutes.ts')).toMatch(/cleanSectorLabel\(sector === "Autre"/);
  });
  it('notifications d\'équipe : module caché, routes branchées, SOS prévient les responsables', () => {
    expect(read('src/config/defaultModules.ts')).toMatch(/id: 'pro_team_notifications',[\s\S]{0,700}status: 'HIDDEN'/);
    expect(read('server.ts')).toMatch(/registerProTeamNotifyRoutes\(app/);
    expect(read('server.ts')).toMatch(/onlyRoles: \["OWNER", "ADMIN", "FIELD_ORGANIZER"\]/);
    expect(read('server/pro/fleetRoutes.ts')).toMatch(/deps\.notifyTeam\(req, db, businessId/);
  });
  it('cadeau de protection : module caché, routes branchées, codes fermés aux clients', () => {
    expect(read('src/config/defaultModules.ts')).toMatch(/id: 'protection_gifts',[\s\S]{0,800}status: 'HIDDEN'/);
    expect(read('server.ts')).toMatch(/registerProtectionGiftRoutes\(app/);
    expect(read('firestore.rules')).toMatch(/match \/giftCodes\/\{docId\} \{ allow read, write: if false; \}/);
    expect(read('src/components/Views/WalletView.tsx')).toMatch(/<ProtectionGiftCard \/>/);
    expect(read('src/components/founder/FamilyCenter.tsx')).toMatch(/<FounderFamilyGiftPanel \/>/);
  });
});
