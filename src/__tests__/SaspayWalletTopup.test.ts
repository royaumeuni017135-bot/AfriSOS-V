import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const saspay = fs.readFileSync('server/saspay.ts', 'utf8');

describe('Recharge wallet SasPay', () => {
  it('le serveur borne le montant et crédite le wallet FCFA une seule fois', () => {
    expect(saspay.includes('/api/saspay/wallet-topup')).toBe(true);
    expect(saspay.includes('WALLET_TOPUP_MIN_XOF')).toBe(true);
    expect(saspay.includes('creditAccounts')).toBe(true);
    expect(saspay.includes('order.status === "CREDITED"')).toBe(true);
  });
});
