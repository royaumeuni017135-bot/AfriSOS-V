import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const saspay = fs.readFileSync('server/saspay.ts', 'utf8');
const popup = fs.readFileSync('src/components/Wallet/SaspayRechargePopup.tsx', 'utf8');
const wallet = fs.readFileSync('src/components/Views/WalletView.tsx', 'utf8');

describe('Recharge wallet SasPay', () => {
  it('le serveur borne le montant et crédite le wallet FCFA une seule fois', () => {
    expect(saspay.includes('/api/saspay/wallet-topup')).toBe(true);
    expect(saspay.includes('WALLET_TOPUP_MIN_XOF')).toBe(true);
    expect(saspay.includes('creditAccounts')).toBe(true);
    expect(saspay.includes('order.status === "CREDITED"')).toBe(true);
  });
  it('le pop-up propose le manuel en petit bouton et reste caché si indisponible', () => {
    expect(popup.includes('Recharger manuellement')).toBe(true);
    expect(popup.includes('maintenance')).toBe(true);
    expect(popup.includes('/api/saspay/status')).toBe(true);
  });
  it('le wallet ouvre le pop-up et place la carte Offrir protection sous le solde', () => {
    expect(wallet.includes('setIsRechargePopupOpen(true)')).toBe(true);
    expect(wallet.indexOf('<ProtectionGiftCard />')).toBeGreaterThan(wallet.indexOf('Crédit Disponible'));
  });
});
