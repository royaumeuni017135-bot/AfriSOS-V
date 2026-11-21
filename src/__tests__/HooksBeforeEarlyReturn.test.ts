import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf-8');

describe('Erreur React #310 : aucun hook après un return conditionnel', () => {
  it('la boutique de compétences déclare tous ses hooks avant « if (!isOpen) return null »', () => {
    const src = read('../components/Copilot/RaphaelSkillShopModal.tsx');
    const ret = src.indexOf('if (!isOpen) return null;');
    expect(ret).toBeGreaterThan(0);
    const after = src.slice(ret);
    expect(after).not.toMatch(/\buse(State|Effect|Memo|Callback|Ref)\(/);
  });
  it('FeedCard écarte la carte vide avant de monter le composant qui contient les hooks', () => {
    const src = read('../components/shared/FeedCard.tsx');
    expect(src).toContain('<FeedCardBody {...props} />');
    expect(src).toContain('props.publication');
    const body = src.slice(src.indexOf('const FeedCardBody'), src.indexOf('const FeedCardComponent'));
    expect(body).not.toMatch(/if \(!hasCardText && !hasCardMedia\)/);
  });
});
