import { describe, it, expect } from 'vitest';
import {
  quoteCustomSmsPack,
  scaleSmsTotal,
  smsTotalForPack,
  customSmsDailyLimit,
  DEFAULT_SECURITY_PACKS,
  PACK_DEFAULT_DAILY_LIMITS
} from '../config/securityPacks';

describe('Prix du SMS et packs sur mesure', () => {
  it('applique 15 F, 12 F puis 10 F selon le montant', () => {
    expect(quoteCustomSmsPack(100, 15, 7)).toMatchObject({ unitXof: 15, priceXof: 1500, fullPriceXof: 1500 });
    expect(quoteCustomSmsPack(400, 15, 7).priceXof).toBe(4800);
    expect(quoteCustomSmsPack(700, 15, 7).priceXof).toBe(7000);
  });

  it('la durée plus longue augmente le prix, la durée plus courte ne descend pas sous la base', () => {
    expect(quoteCustomSmsPack(100, 15, 1).priceXof).toBe(1500);
    expect(quoteCustomSmsPack(100, 15, 30).priceXof).toBe(1725);
    expect(quoteCustomSmsPack(100, 15, 90).priceXof).toBe(1950);
    expect(quoteCustomSmsPack(100, 15, 365).priceXof).toBe(2250);
  });

  it('recalcule les totaux quand le prix du SMS baisse', () => {
    expect(scaleSmsTotal(60, 15)).toBe(60);
    expect(scaleSmsTotal(60, 10)).toBe(90);
    expect(smsTotalForPack('sec_yearly', 9000, 15)).toBe(560);
  });

  it('garde les limites par jour 5 / 8 / 10 / 12 sur les packs par défaut', () => {
    for (const [id, limit] of Object.entries(PACK_DEFAULT_DAILY_LIMITS)) {
      expect(DEFAULT_SECURITY_PACKS.find((p) => p.id === id)?.dailySosSmsLimit).toBe(limit);
    }
  });

  it('limite par jour du pack sur mesure entre 5 et 50', () => {
    expect(customSmsDailyLimit(10, 30)).toBeGreaterThanOrEqual(5);
    expect(customSmsDailyLimit(10000, 1)).toBe(50);
  });
});
