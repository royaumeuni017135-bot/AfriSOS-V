import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SECURITY_PACKS,
  DEFAULT_SECURITY_SETTINGS,
  computeEffectiveSecurityLimits,
  evaluateSecurityPackPurchaseTx,
  getUtcDateString
} from '../config/securityPacks';

describe('Security Packs — Calcul des limites, Idempotence, Prix modifié (409) et Solde insuffisant', () => {
  const fixedNow = new Date('2026-11-01T12:00:00.000Z');

  it('1. Calcul des limites (offre gratuite par défaut ou via securitySettings/main)', () => {
    // Avec securitySettings/main
    const resSettings = computeEffectiveSecurityLimits({
      entitlement: null,
      settings: { freeDailySosSmsLimit: 2, freeMaxAutoContacts: 3 },
      now: fixedNow
    });
    expect(resSettings.activeEntitlement).toBeNull();
    expect(resSettings.effective).toEqual({
      plan: 'free',
      dailySosSmsLimit: 2,
      maxAutoContacts: 3
    });

    // Sans document securitySettings/main (fallback env ou 2 SOS / 3 contacts)
    const resFallback = computeEffectiveSecurityLimits({
      entitlement: null,
      settings: null,
      envDailyLimit: undefined,
      now: fixedNow
    });
    expect(resFallback.activeEntitlement).toBeNull();
    expect(resFallback.effective).toEqual({
      plan: 'free',
      dailySosSmsLimit: 2,
      maxAutoContacts: 3
    });
  });

  it('2. Calcul des limites avec Pack Sécurité actif', () => {
    const activeEntitlement = {
      packId: 'sec_monthly',
      label: 'Pack Sécurité Mensuel',
      dailySosSmsLimit: 6,
      maxAutoContacts: 5,
      startsAt: '2026-10-15T12:00:00.000Z',
      expiresAt: '2026-11-15T12:00:00.000Z',
      updatedAt: '2026-10-15T12:00:00.000Z'
    };

    const res = computeEffectiveSecurityLimits({
      entitlement: activeEntitlement,
      settings: DEFAULT_SECURITY_SETTINGS,
      now: fixedNow
    });

    expect(res.activeEntitlement).not.toBeNull();
    expect(res.activeEntitlement?.packId).toBe('sec_monthly');
    expect(res.effective).toEqual({
      plan: 'pack',
      dailySosSmsLimit: 6,
      maxAutoContacts: 5
    });
  });

  it('3. Calcul des limites avec Pack Sécurité expiré (retombe sur offre gratuite)', () => {
    const expiredEntitlement = {
      packId: 'sec_monthly',
      label: 'Pack Sécurité Mensuel',
      dailySosSmsLimit: 6,
      maxAutoContacts: 5,
      startsAt: '2026-09-01T12:00:00.000Z',
      expiresAt: '2026-10-01T12:00:00.000Z',
      updatedAt: '2026-09-01T12:00:00.000Z'
    };

    const res = computeEffectiveSecurityLimits({
      entitlement: expiredEntitlement,
      settings: { freeDailySosSmsLimit: 2, freeMaxAutoContacts: 3 },
      now: fixedNow
    });

    expect(res.activeEntitlement).toBeNull();
    expect(res.effective).toEqual({
      plan: 'free',
      dailySosSmsLimit: 2,
      maxAutoContacts: 3
    });
  });

  it('4. Refus du double débit (idempotence : même clé retourne la réponse précédente sans écriture)', () => {
    const monthlyPack = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_monthly')!;

    // Premier achat réussi
    const firstBuy = evaluateSecurityPackPurchaseTx({
      uid: 'user_123',
      packId: 'sec_monthly',
      expectedPriceXof: 1000,
      idempotencyKey: 'idem_key_abc123',
      existingIdempotencyData: null,
      packData: monthlyPack,
      currentXofBalance: 3500,
      existingEntitlement: null,
      now: fixedNow
    });

    expect(firstBuy.alreadyProcessed).toBe(false);
    expect(firstBuy.writes).toBeDefined();
    expect(firstBuy.writes?.newXofBalance).toBe(2500);
    expect(firstBuy.writes?.idempotencyDocId).toBe('secpack_buy_user_123_idem_key_abc123');

    // Second appel avec la même clé d'idempotence -> aucun second débit
    const secondBuy = evaluateSecurityPackPurchaseTx({
      uid: 'user_123',
      packId: 'sec_monthly',
      expectedPriceXof: 1000,
      idempotencyKey: 'idem_key_abc123',
      existingIdempotencyData: { response: firstBuy.response },
      packData: monthlyPack,
      currentXofBalance: 2500,
      existingEntitlement: firstBuy.writes?.entitlement,
      now: fixedNow
    });

    expect(secondBuy.alreadyProcessed).toBe(true);
    expect(secondBuy.writes).toBeUndefined();
    expect(secondBuy.response).toEqual(firstBuy.response);
    expect(secondBuy.response.newXofBalance).toBe(2500);
  });

  it('5. Refus de prix modifié (PRICE_CHANGED -> 409 sans aucune écriture)', () => {
    const quarterlyPack = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_quarterly')!;

    let caughtErr: any = null;
    try {
      evaluateSecurityPackPurchaseTx({
        uid: 'user_123',
        packId: 'sec_quarterly',
        expectedPriceXof: 2000, // Le serveur attend 2500 XOF
        idempotencyKey: 'idem_key_price_mismatch',
        existingIdempotencyData: null,
        packData: quarterlyPack,
        currentXofBalance: 10000,
        existingEntitlement: null,
        now: fixedNow
      });
    } catch (err) {
      caughtErr = err;
    }

    expect(caughtErr).not.toBeNull();
    expect(caughtErr.message).toBe('PRICE_CHANGED');
    expect(caughtErr.serverPriceXof).toBe(2500);
  });

  it('6. Refus si solde XOF insuffisant (INSUFFICIENT_XOF_BALANCE)', () => {
    const yearlyPack = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_yearly')!;

    expect(() =>
      evaluateSecurityPackPurchaseTx({
        uid: 'user_123',
        packId: 'sec_yearly',
        expectedPriceXof: 9000,
        idempotencyKey: 'idem_key_low_balance',
        existingIdempotencyData: null,
        packData: yearlyPack,
        currentXofBalance: 4500, // Solde < 9000 XOF
        existingEntitlement: null,
        now: fixedNow
      })
    ).toThrow('INSUFFICIENT_XOF_BALANCE');
  });

  it('7. Prolongation d un entitlement actif : cumule durationDays et conserve le maximum des limites', () => {
    const existingActive = {
      packId: 'sec_special',
      label: 'Pack Spécial',
      dailySosSmsLimit: 10,
      maxAutoContacts: 5,
      startsAt: '2026-10-20T12:00:00.000Z',
      expiresAt: '2026-11-10T12:00:00.000Z',
      updatedAt: '2026-10-20T12:00:00.000Z'
    };
    const monthlyPack = DEFAULT_SECURITY_PACKS.find(p => p.id === 'sec_monthly')!; // 30j, 6 SOS/j, 5 contacts

    const res = evaluateSecurityPackPurchaseTx({
      uid: 'user_123',
      packId: 'sec_monthly',
      expectedPriceXof: 1000,
      idempotencyKey: 'idem_key_extend_active',
      existingIdempotencyData: null,
      packData: monthlyPack,
      currentXofBalance: 5000,
      existingEntitlement: existingActive,
      now: fixedNow
    });

    expect(res.writes).toBeDefined();
    // 2026-11-10 + 30 jours = 2026-12-10
    expect(res.writes?.entitlement.expiresAt).toBe('2026-12-10T12:00:00.000Z');
    // Garde le maximum entre l'ancien (10) et le nouveau (6)
    expect(res.writes?.entitlement.dailySosSmsLimit).toBe(10);
    expect(res.writes?.entitlement.maxAutoContacts).toBe(5);
    expect(getUtcDateString(fixedNow)).toBe('2026-11-01');
  });
});


describe('Pack Essentiel (500 F, 7 jours)', () => {
  it('existe, reste inactif par défaut et coûte plus cher par jour que le mensuel', () => {
    const starter = DEFAULT_SECURITY_PACKS.find((p) => p.id === 'sec_starter')!;
    const monthly = DEFAULT_SECURITY_PACKS.find((p) => p.id === 'sec_monthly')!;
    expect(starter.priceXof).toBe(500);
    expect(starter.durationDays).toBe(7);
    expect(starter.active).toBe(false);
    expect(starter.dailySosSmsLimit).toBeLessThan(monthly.dailySosSmsLimit);
    expect(starter.priceXof / starter.durationDays).toBeGreaterThan(monthly.priceXof / monthly.durationDays);
  });
});
