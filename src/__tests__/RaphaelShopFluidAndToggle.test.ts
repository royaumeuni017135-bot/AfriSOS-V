import { describe, it, expect } from 'vitest';
import fs from 'fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Boutique fluide et œil des compétences', () => {
  it('la boutique n\'utilise plus de flou plein écran ni transition-all sur les cartes', () => {
    const s = read('src/components/Copilot/RaphaelSkillShopModal.tsx');
    expect(s).not.toMatch(/backdrop-blur/);
    expect(s).toMatch(/overscroll-contain/);
    expect(s).toMatch(/contentVisibility/);
  });
  it('l\'œil met à jour tout de suite et annule si l\'enregistrement échoue', () => {
    const s = read('src/components/founder/RaphaelDevCenter.tsx');
    const i = s.indexOf('const handleQuickToggleEnabled');
    const body = s.slice(i, i + 1600);
    expect(body).toMatch(/setSkills\(prev/);
    expect(body).not.toMatch(/loadSkills\(\)/);
    expect(s).toMatch(/fixed top-3/);
  });
  it('l\'enregistrement retire les champs undefined', () => {
    expect(read('src/services/RaphaelProgressService.ts')).toMatch(/JSON\.parse\(JSON\.stringify/);
  });
});
