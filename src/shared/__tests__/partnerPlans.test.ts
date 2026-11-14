import { describe, it, expect } from 'vitest';
import { DEFAULT_PARTNER_PLANS, computePartnerCommission, normalizePartnerPlansConfig, resolveEffectivePlanId } from '../partnerPlans';

describe('partnerPlans', () => {
  const config = normalizePartnerPlansConfig(DEFAULT_PARTNER_PLANS);

  it('propose 3 offres avec une commission décroissante', () => {
    expect(config.plans.BASIC.commissionRate).toBeGreaterThan(config.plans.PRO.commissionRate);
    expect(config.plans.PRO.commissionRate).toBeGreaterThan(config.plans.PREMIUM.commissionRate);
    expect(config.plans.BASIC.priceXof).toBe(0);
  });

  it('un abonnement expiré retombe sur Essentiel', () => {
    const future = new Date(Date.now() + 100000).toISOString();
    const past = new Date(Date.now() - 100000).toISOString();
    expect(resolveEffectivePlanId({ planId: 'PRO', planExpiresAt: future }, config)).toBe('PRO');
    expect(resolveEffectivePlanId({ planId: 'PRO', planExpiresAt: past }, config)).toBe('BASIC');
  });

  it('calcule la commission', () => {
    expect(computePartnerCommission(10000, 10)).toEqual({ commission: 1000, partnerNet: 9000 });
  });

  it('borne les valeurs saisies par le Fondateur', () => {
    const c = normalizePartnerPlansConfig({ plans: { BASIC: { priceXof: 999 }, PRO: { commissionRate: 999 } } });
    expect(c.plans.BASIC.priceXof).toBe(0);
    expect(c.plans.PRO.commissionRate).toBe(50);
  });
});
