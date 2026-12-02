import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Wallet : montants libres, conteneur Mon crédit fixe, plus de « bêta »', () => {
  it('Codes de recharge (Offrir) : champ libre 5 à 1000 jetons, comme le serveur', () => {
    const s = read('src/components/Wallet/RechargeCodesCard.tsx');
    const srv = read('server/wallet/rechargeCodes.ts');
    expect(s.includes('data-testid="recharge-custom-amount"')).toBe(true);
    expect(s.includes('RECHARGE_CUSTOM_MIN = 5')).toBe(true);
    expect(s.includes('RECHARGE_CUSTOM_MAX = 1000')).toBe(true);
    expect(srv.includes('RECHARGE_MIN_TOKENS = 5')).toBe(true);
    expect(srv.includes('RECHARGE_MAX_TOKENS = 1000')).toBe(true);
  });
  it('Cadeau de protection : champ libre 20 à 2000 jetons, comme le serveur', () => {
    const s = read('src/components/Wallet/ProtectionGiftCard.tsx');
    const srv = read('server/gifts/protectionGifts.ts');
    expect(s.includes('data-testid="gift-custom-amount"')).toBe(true);
    expect(s.includes('GIFT_CUSTOM_MIN = 20')).toBe(true);
    expect(s.includes('GIFT_CUSTOM_MAX = 2000')).toBe(true);
    expect(srv.includes('GIFT_MIN_TOKENS = 20')).toBe(true);
    expect(srv.includes('GIFT_MAX_TOKENS = 2000')).toBe(true);
  });
  it('« Mon crédit » reste fixe, large, avec bord flou au défilement', () => {
    const w = read('src/components/Views/WalletView.tsx');
    expect(w.includes('data-testid="wallet-hero-sticky" className="sticky z-30 w-full pt-[24px] pb-1 -mt-[24px] bg-[var(--bg)]')).toBe(true);
    expect(w.includes('data-testid="wallet-hero-card" className="w-[97%]')).toBe(true);
    expect(w.includes('data-testid="wallet-hero-fade"')).toBe(true);
  });
  it('plus de « BÊTA » dans le menu latéral (Chasseur d\'arnaques) ni dans les textes citoyens', () => {
    expect(read('src/components/Navigation/LeftDrawer.tsx').includes('BÊTA')).toBe(false);
    expect(read('src/components/Views/MapView.tsx').includes('bêta')).toBe(false);
    expect(read('index.html').includes('bêta')).toBe(false);
    expect(read('src/services/HomeStudioService.ts').includes('bêta')).toBe(false);
  });
});
