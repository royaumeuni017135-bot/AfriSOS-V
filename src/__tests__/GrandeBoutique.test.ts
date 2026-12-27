import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { STYLE_CATALOG, VOICES_ON_SALE } from '../shared/styleShop';
import { WHEEL_PRIZES } from '../shared/wheelFortune';
const read = (p: string) => readFileSync(p, 'utf8');

describe('Voix de Raphaël retirées de la vente', () => {
  it('interrupteur éteint ; catalogue serveur et achat les refusent ; achetées déjà restent', () => {
    expect(VOICES_ON_SALE).toBe(false);
    expect(STYLE_CATALOG.some((i) => i.kind === 'voice')).toBe(true); // données gardées pour plus tard
    const s = read('server.ts') + read('server/style/styleShop.ts') + read('server/wheel/wheelRoutes.ts');
    expect(s).toMatch(/VOICES_ON_SALE \|\| i\.kind !== 'voice' \|\| owned\.includes\(i\.id\)/);
    expect(s).toMatch(/item\.kind === 'voice' && !VOICES_ON_SALE/);
    // La Roue ne tire que dans des listes d'articles précises : aucune voix dedans.
    expect(s).toMatch(/\(prizeDrawn\.itemIds \|\| \[\]\)\.includes\(i\.id\) && !owned\.has\(i\.id\)/);
    const wheelIds = WHEEL_PRIZES.flatMap((p) => p.itemIds || []);
    expect(wheelIds.length).toBeGreaterThan(0);
    wheelIds.forEach((id) => expect(STYLE_CATALOG.find((i) => i.id === id)?.kind).not.toBe('voice'));
  });
  it('l\'onglet Voix n\'apparaît que si la personne en possède', () => {
    expect(read('src/components/profile/StyleShopModal.tsx')).toMatch(/k\.id !== 'voice' \|\| items\.some/);
  });
});

describe('Grande boutique', () => {
  it('module caché par défaut', () => {
    const src = read('src/config/defaultModules.ts');
    const i = src.indexOf("id: 'main_shop'");
    expect(i).toBeGreaterThan(0);
    const blk = src.slice(i, i + 900);
    expect(blk).toMatch(/status: 'HIDDEN'/);
    expect(blk).toMatch(/isCitizenVisible: false/);
  });
  it('aucune copie de catalogue : réutilise les 3 sous-boutiques, un seul solde', () => {
    const h = read('src/components/profile/GrandeBoutiqueModal.tsx');
    expect(h).toMatch(/<AvatarShopModal[\s\S]{0,80}embedded/);
    expect(h).toMatch(/<StyleShopModal[^>]*embedded/);
    expect(h).toMatch(/<RaphaelSkillShopModal[\s\S]{0,80}embedded/);
    expect(h).toMatch(/subscribeToTokenWallet/);
    expect(h).not.toMatch(/fetch\(/); // pas de route d'achat propre : tout passe par les sous-boutiques
  });
  it('chaque sous-boutique garde son interrupteur', () => {
    const h = read('src/components/profile/GrandeBoutiqueModal.tsx');
    expect(h).toMatch(/if \(showAvatars\)/);
    expect(h).toMatch(/if \(showStyle\)/);
    expect(h).toMatch(/showRaphael/);
    const p = read('src/components/Views/ProfileView.tsx');
    expect(p).toMatch(/showAvatars=\{showAvatarShop\}/);
    expect(p).toMatch(/showStyle=\{showStyleShopShortcut\}/);
    expect(p).toMatch(/checkVisible\('main_shop'\)/);
  });
  it('les sous-boutiques gardent leur mode plein écran par défaut', () => {
    for (const f of ['src/components/profile/StyleShopModal.tsx', 'src/components/Avatars/AvatarShopModal.tsx', 'src/components/Copilot/RaphaelSkillShopModal.tsx']) {
      expect(read(f)).toMatch(/embedded = false/);
    }
  });
  it('achat de style : déjà possédé refusé, transaction, un seul portefeuille', () => {
    const s = read('server.ts') + read('server/style/styleShop.ts');
    expect(s).toMatch(/if \(inv\.exists\) return \{ code: "OWNED" as const \}/);
  });
});
