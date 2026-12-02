import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { parseAppLink } from '../utils/openAppLink';

describe('Fondateur : ouvrir un lien AfriSOS collé à la main', () => {
  it('accepte une invitation « contact proche » en lien complet, sans https ou en chemin', () => {
    const t = 'abcDEF123456_-xyz';
    expect(parseAppLink(`https://afrisos.online/c/${t}`)).toEqual({ ok: true, target: `/c/${t}` });
    expect(parseAppLink(`afrisos.online/c/${t}`)).toEqual({ ok: true, target: `/c/${t}` });
    expect(parseAppLink(`  /c/${t}  `)).toEqual({ ok: true, target: `/c/${t}` });
    expect(parseAppLink(`https://afrisos-test.onrender.com/c/${t}`)).toEqual({ ok: true, target: `/c/${t}` });
  });
  it('refuse un lien vide, un autre site, ou un chemin non prévu', () => {
    expect(parseAppLink('')).toEqual({ ok: false, reason: 'EMPTY' });
    expect(parseAppLink('https://exemple.com/c/abcdefgh1234')).toEqual({ ok: false, reason: 'NOT_AFRISOS' });
    expect(parseAppLink('https://afrisos.online/api/health')).toEqual({ ok: false, reason: 'NOT_SUPPORTED' });
    expect(parseAppLink('javascript:alert(1)')).toEqual({ ok: false, reason: 'NOT_AFRISOS' });
    expect(parseAppLink('https://afrisos.online/c/court')).toEqual({ ok: false, reason: 'NOT_SUPPORTED' });
  });
  it('le menu latéral Fondateur a le bouton « Ouvrir un lien »', () => {
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(d.includes('data-testid="drawer-open-link"')).toBe(true);
    expect(d.includes('data-testid="open-link-input"')).toBe(true);
    expect(d.includes('{openLinkModal}')).toBe(true);
  });
});
