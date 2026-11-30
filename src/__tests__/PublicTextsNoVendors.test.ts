import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Textes publics : pas de « bêta » ni de noms de prestataires techniques', () => {
  it('le wallet n\'affiche plus « Info bêta » ni « FIRESTORE LIVE »', () => {
    const w = read('src/components/Views/WalletView.tsx');
    expect(w.includes('Info bêta')).toBe(false);
    expect(w.includes('FIRESTORE LIVE')).toBe(false);
    expect(w.includes('isBetaInfoOpen')).toBe(false);
  });
  it('la politique de confidentialité par défaut ne nomme aucun prestataire', () => {
    const l = read('src/services/legalDocumentsService.ts');
    for (const word of ['Cloudflare', 'Firebase', 'Gemini', 'Render', 'Resend', 'DiceBear', 'OpenStreetMap', 'Google Fonts']) {
      expect(l.includes(word)).toBe(false);
    }
  });
  it('les pages publiques SEO ne disent pas « bêta » et gardent « ne remplace jamais les secours »', () => {
    const s = read('server/seoPages.ts');
    expect(/b[êe]ta/i.test(s)).toBe(false);
    expect(s.includes('ne remplace jamais les secours')).toBe(true);
  });
  it('le cadeau de protection s\'ouvre en pop-up centré', () => {
    const g = read('src/components/Wallet/ProtectionGiftCard.tsx');
    expect(g.includes('data-testid="gift-popup"')).toBe(true);
    expect(g.includes('fixed inset-0')).toBe(true);
  });
  it('la boutique du wallet ouvre la même Grande boutique que le profil', () => {
    const w = read('src/components/Views/WalletView.tsx');
    expect(w.includes('GrandeBoutiqueModal')).toBe(true);
    expect(w.includes('wallet-open-main-shop')).toBe(true);
  });
});
