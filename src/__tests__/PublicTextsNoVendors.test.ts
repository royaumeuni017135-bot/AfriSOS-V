import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Textes publics : pas de « bêta » ni de noms de prestataires techniques', () => {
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
});
