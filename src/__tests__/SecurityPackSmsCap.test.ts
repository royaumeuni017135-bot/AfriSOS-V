import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { evaluateSecurityPackPurchaseTx, computeEffectiveSecurityLimits } from '../config/securityPacks';

const basePack = { id: 'p', label: 'Pack', priceXof: 550, durationDays: 7, dailySosSmsLimit: 3, maxAutoContacts: 5, active: true };
const buy = (pack: any, existing: any = null) =>
  evaluateSecurityPackPurchaseTx({
    uid: 'u1', packId: 'p', expectedPriceXof: pack.priceXof, idempotencyKey: 'k' + Math.random(),
    existingIdempotencyData: null, packData: pack, currentXofBalance: 100000, existingEntitlement: existing, now: new Date('2026-11-19T10:00:00Z')
  } as any) as any;

describe('Plafond total de SMS par pack', () => {
  it('un pack sans plafond garde l\'ancien comportement (aucun champ ajouté)', () => {
    const r = buy(basePack);
    expect(r.writes.entitlement.smsCapTotal).toBeUndefined();
  });
  it('un pack avec plafond crée le total et un compteur à 0', () => {
    const r = buy({ ...basePack, totalSmsCap: 15 });
    expect(r.writes.entitlement.smsCapTotal).toBe(15);
    expect(r.writes.entitlement.smsUsed).toBe(0);
  });
  it('un second achat cumule le total et garde les SMS déjà utilisés', () => {
    const first = buy({ ...basePack, totalSmsCap: 15 }).writes.entitlement;
    const used = { ...first, smsUsed: 6 };
    const r = buy({ ...basePack, totalSmsCap: 15 }, used);
    expect(r.writes.entitlement.smsCapTotal).toBe(30);
    expect(r.writes.entitlement.smsUsed).toBe(6);
  });
  it('acheter un pack sans plafond ne retire pas le plafond existant', () => {
    const first = { ...buy({ ...basePack, totalSmsCap: 15 }).writes.entitlement, smsUsed: 4 };
    const r = buy(basePack, first);
    expect(r.writes.entitlement.smsCapTotal).toBe(15);
    expect(r.writes.entitlement.smsUsed).toBe(4);
  });
  it('les limites effectives exposent le plafond et l\'usage', () => {
    const ent = { ...buy({ ...basePack, totalSmsCap: 15 }).writes.entitlement, smsUsed: 5 };
    const eff = computeEffectiveSecurityLimits({ entitlement: ent, now: new Date('2026-11-19T11:00:00Z') });
    expect(eff.activeEntitlement?.smsCapTotal).toBe(15);
    expect(eff.activeEntitlement?.smsUsed).toBe(5);
  });
});

describe('Serveur : le plafond est réservé avant l\'envoi et rendu en cas d\'échec', () => {
  const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/sos/sosSmsAlertRoutes.ts'), 'utf-8');
  it('réserve dans la transaction et limite les envois', () => {
    expect(server).toContain('packSmsAllowed = Math.min(contacts.length, packRemaining)');
    expect(server).toContain('allowedContactsForSms.slice(0, packSmsAllowed)');
  });
  it('rend les SMS non envoyés au pack et prévient quand le plafond est atteint', () => {
    expect(server).toContain('FieldValue.increment(-(packSmsAllowed - smsSentCount))');
    expect(server).toContain('packSmsCapReached');
  });
  it('le Fondateur peut régler totalSmsCap (0 à 100000)', () => {
    const packModule = readFileSync(resolve(__dirname, '../../server/security/securityPack.ts'), 'utf-8');
    expect(server + packModule).toContain('totalSmsCap doit être un entier compris entre 0 et 100000');
  });
});
