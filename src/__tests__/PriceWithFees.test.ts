import { describe, it, expect } from 'vitest';
import { priceWithFees } from '../config/securityPacks';

describe('priceWithFees (+5 %, arrondi à la centaine supérieure)', () => {
  it('3000 devient 3200, 1000 devient 1100, 10000 devient 10500', () => {
    expect(priceWithFees(3000)).toBe(3200);
    expect(priceWithFees(1000)).toBe(1100);
    expect(priceWithFees(10000)).toBe(10500);
  });
  it('un prix nul ou invalide reste à 0', () => {
    expect(priceWithFees(0)).toBe(0);
    expect(priceWithFees(NaN)).toBe(0);
  });
});
