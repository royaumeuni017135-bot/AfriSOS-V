import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const src = readFileSync(resolve(__dirname, '../components/Copilot/RaphaelSkillShopModal.tsx'), 'utf-8');

describe('Boutique de Raphaël', () => {
  it('un clic sur un paquet de requêtes ouvre une confirmation, il ne débite pas', () => {
    expect(src).toContain('setPackToConfirm({ id: p.id');
    expect(src).not.toContain('onClick={() => handleBuyPack(p.id');
    expect(src).toContain('Annuler');
    expect(src).toContain('Confirmer');
  });
  it('le paquet n\'est acheté qu\'au clic sur « Confirmer »', () => {
    expect(src).toContain('await handleBuyPack(p.id, p.priceTokens, p.label)');
  });
  it('les compétences pas encore activées sont visibles en « Bientôt disponible »', () => {
    expect(src).not.toContain('if (!node.enabled) return false;');
    expect(src).toContain('Bientôt disponible.');
    expect(src).toContain('raphael-skill-detail');
  });
  it('tous les hooks restent avant le return conditionnel', () => {
    const after = src.slice(src.indexOf('if (!isOpen) return null;'));
    expect(after).not.toMatch(/\buse(State|Effect|Memo|Callback|Ref)\(/);
  });
});

describe('Prix de la boutique de Raphaël : en jetons partout', () => {
  const dev = readFileSync(resolve(__dirname, '../components/founder/RaphaelDevCenter.tsx'), 'utf-8');
  it('le tableau de bord Fondateur n\'affiche plus de prix en XOF', () => {
    expect(dev).not.toMatch(/\bXOF\b/);
  });
  it('la boutique affiche des jetons', () => {
    expect(src).toContain("const currency = 'jetons'");
  });
});
