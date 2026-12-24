import { describe, it, expect } from 'vitest';
import fs from 'fs';
const b = fs.readFileSync('src/components/LegalConsentBanner.tsx', 'utf8');
const l = fs.readFileSync('src/components/Views/LegalTextView.tsx', 'utf8');
const f = fs.readFileSync('src/components/profile/FlagWaveBanner.tsx', 'utf8');
const p = fs.readFileSync('src/components/Views/ProfileView.tsx', 'utf8');
describe('Bande légale réduite après « Consulter »', () => {
  it('se réduit en fine barre en bas, et la page légale a de la marge', () => {
    expect(b).toContain('setCompact(true); onOpenLegal();');
    expect(b).toContain('legal-banner-compact');
    expect(l).toContain('pb-40');
  });
});
describe('Drapeau qui ondule', () => {
  it('bandes fixes orange / blanc / vert, ondulation sans rotation', () => {
    expect(f).toContain('#F77F00');
    expect(f).toContain('background = FLAG_BANNER_BACKGROUND');
    expect(f).toContain('feDisplacementMap');
    expect(f).toContain('values="14;30;14"');
    expect(f).not.toContain('rotate');
    expect(p).toContain('<FlagWaveBanner testId="equipped-banner" background={equippedBanner}');
  });
});
