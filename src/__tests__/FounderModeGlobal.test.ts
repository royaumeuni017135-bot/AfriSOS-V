import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import {
  activateFounderMode,
  deactivateFounderMode,
  founderModeExpiresAt,
  isFounderModeActive,
  FOUNDER_MODE_DURATION_MS,
} from '../utils/founderMode';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const g = globalThis as { __AFRISOS_FOUNDER_MODE_TEST__?: boolean };

describe('Mode Fondateur global : désactivé par défaut, 12 h, retour automatique', () => {
  let saved: boolean | undefined;
  beforeEach(() => { saved = g.__AFRISOS_FOUNDER_MODE_TEST__; g.__AFRISOS_FOUNDER_MODE_TEST__ = false; localStorage.clear(); });
  afterEach(() => { g.__AFRISOS_FOUNDER_MODE_TEST__ = saved; localStorage.clear(); });

  it('par défaut : mode utilisateur (même pour le Fondateur)', () => {
    expect(isFounderModeActive()).toBe(false);
    expect(founderModeExpiresAt()).toBe(0);
  });

  it('activation : actif pendant 12 h exactement', () => {
    const t0 = 1_000_000;
    const until = activateFounderMode(t0);
    expect(until).toBe(t0 + FOUNDER_MODE_DURATION_MS);
    expect(FOUNDER_MODE_DURATION_MS).toBe(12 * 60 * 60 * 1000);
    expect(isFounderModeActive(t0 + 1)).toBe(true);
    expect(isFounderModeActive(t0 + FOUNDER_MODE_DURATION_MS - 1)).toBe(true);
  });

  it('après 12 h : retour automatique en mode utilisateur', () => {
    const t0 = 1_000_000;
    activateFounderMode(t0);
    expect(isFounderModeActive(t0 + FOUNDER_MODE_DURATION_MS + 1)).toBe(false);
    expect(founderModeExpiresAt(t0 + FOUNDER_MODE_DURATION_MS + 1)).toBe(0);
  });

  it('désactivation immédiate', () => {
    activateFounderMode();
    expect(isFounderModeActive()).toBe(true);
    deactivateFounderMode();
    expect(isFounderModeActive()).toBe(false);
  });

  it('valeur stockée illisible : traité comme désactivé', () => {
    localStorage.setItem('afrisos_founder_mode_until_v1', 'abc');
    expect(isFounderModeActive()).toBe(false);
  });
});

describe('Mode Fondateur global : branchement dans l\'application', () => {
  it('l\'interrupteur est tout en bas des Paramètres et se cache pour les non-Fondateurs', () => {
    const s = read('src/components/Views/SettingsView.tsx');
    expect(s).toContain('<FounderModeSwitch />');
    const sw = read('src/components/founder/FounderModeSwitch.tsx');
    expect(sw).toContain('if (!isRealFounder) return null;');
    expect(sw).toContain('verifyFounderPasscode');
    expect(sw).toContain('activateFounderMode()');
  });

  it('le mode désactivé retire les privilèges d\'affichage Fondateur partout', () => {
    for (const f of [
      'src/context/ModuleRegistryContext.tsx',
      'src/App.tsx',
      'src/components/Navigation/Header.tsx',
      'src/components/Navigation/BottomNav.tsx',
      'src/components/Navigation/TopTabBar.tsx',
      'src/components/Views/HomeView.tsx',
      'src/components/Views/PublicationsView.tsx',
      'src/components/Views/MapView.tsx',
      'src/components/Views/BoutiqueView.tsx',
      'src/components/shared/FeedCard.tsx',
    ]) {
      expect(read(f), f).toContain('useFounderModeActive');
    }
    expect(read('src/utils/founderSandbox.ts')).toContain('if (!isFounderModeActive()) return false;');
  });

  it('menu latéral : Sécurité ouverte, les autres groupes repliés par défaut', () => {
    const d = read('src/components/Navigation/LeftDrawer.tsx');
    expect(d).toContain('{ security: true, discovery: false, mySpace: false, app: false }');
    for (const k of ['security', 'discovery', 'mySpace', 'app']) expect(d).toContain(`data-testid="drawer-fold-${k}"`);
  });

  it('Personnes disparues est dans le groupe Sécurité', () => {
    const d = read('src/components/Navigation/LeftDrawer.tsx');
    const sec = d.indexOf('SÉCURITÉ & VIGILANCE');
    const disc = d.indexOf('DÉCOUVERTES & SERVICES', sec);
    const mp = d.indexOf('onOpenMissingPersons();');
    expect(mp).toBeGreaterThan(sec);
    expect(mp).toBeLessThan(disc);
  });
});
