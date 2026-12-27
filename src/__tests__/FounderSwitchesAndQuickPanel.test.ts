import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { FOUNDER_SWITCHES, validateSwitchChange, configValue, moduleValue } from '../../server/founderSwitches';

describe('Fondateur : « Mes interrupteurs » (règles)', () => {
  it('liste seulement les interrupteurs importants, chacun avec un nom lisible', () => {
    const keys = FOUNDER_SWITCHES.map((s) => s.key);
    expect(keys).toEqual(['smsServerEnabled', 'phoneLoginEnabled', 'googleLoginEnabled', 'emailLoginEnabled', 'signupEnabled', 'topupEnabled', 'saspay', 'maintenanceMode']);
  });
  it('un champ absent a le même défaut que l\'application', () => {
    const d = (k: string) => FOUNDER_SWITCHES.find((s) => s.key === k)!;
    expect(configValue(d('smsServerEnabled'), {})).toBe(false);
    expect(configValue(d('googleLoginEnabled'), {})).toBe(true);
    expect(configValue(d('signupEnabled'), null)).toBe(true);
    expect(configValue(d('phoneLoginEnabled'), { phoneLoginEnabled: true })).toBe(true);
  });
  it('un module est activé seulement s\'il est ACTIVE et visible', () => {
    expect(moduleValue(null)).toBe(false);
    expect(moduleValue({ status: 'HIDDEN', isCitizenVisible: false })).toBe(false);
    expect(moduleValue({ status: 'ACTIVE', isCitizenVisible: false })).toBe(false);
    expect(moduleValue({ status: 'ACTIVE', isCitizenVisible: true })).toBe(true);
  });
  it('refuse un interrupteur inconnu ou une valeur qui n\'est pas vrai/faux', () => {
    expect(validateSwitchChange('nimportequoi', true, {}).ok).toBe(false);
    expect(validateSwitchChange('smsServerEnabled', 'oui', {}).ok).toBe(false);
    expect(validateSwitchChange(undefined, true, {}).ok).toBe(false);
    expect(validateSwitchChange('smsServerEnabled', true, {}).ok).toBe(true);
  });
  it('ne coupe jamais la dernière méthode de connexion', () => {
    const only = { googleLoginEnabled: true, emailLoginEnabled: false, phoneLoginEnabled: false, appleLoginEnabled: false };
    expect(validateSwitchChange('googleLoginEnabled', false, only).ok).toBe(false);
    expect(validateSwitchChange('googleLoginEnabled', false, { ...only, emailLoginEnabled: true }).ok).toBe(true);
    expect(validateSwitchChange('googleLoginEnabled', false, { googleLoginEnabled: true, emailLoginEnabled: false, phoneLoginEnabled: false }).ok).toBe(true); // Apple encore actif (champ absent)
  });
});

describe('Fondateur : branchements', () => {
  const srv = fs.readFileSync('server/founder/founderSettings.ts', 'utf8');
  it('les 3 routes sont réservées au Fondateur', () => {
    for (const r of ['app.get("/api/founder/switches"', 'app.post("/api/founder/switches"', 'app.get("/api/founder/quick-status"']) {
      const i = srv.indexOf(r);
      expect(i).toBeGreaterThan(0);
      expect(srv.slice(i, i + 220).includes('verifyFounderAuth(req)')).toBe(true);
    }
  });
  it('le bouton « Mes interrupteurs » est dans l\'en-tête fondateur et « Tableau rapide » dans le menu latéral', () => {
    expect(fs.readFileSync('src/components/founder/FounderHeader.tsx', 'utf8').includes('data-testid="founder-switches-btn"')).toBe(true);
    const d = fs.readFileSync('src/components/Navigation/LeftDrawer.tsx', 'utf8');
    expect(d.includes('data-testid="drawer-quick-panel"')).toBe(true);
    expect(d.includes('showPublicPages')).toBe(true);
  });
  it('le tableau rapide n\'affiche aucun secret (pas de clé ni de mot de passe)', () => {
    const q = fs.readFileSync('src/components/founder/QuickPanelModal.tsx', 'utf8');
    expect(/SECRET|API_KEY|password|mot de passe/i.test(q)).toBe(false);
    const i = srv.indexOf('app.get("/api/founder/quick-status"');
    const body = srv.slice(i, i + 3200);
    expect(body.includes('startsWith("sk_test_")')).toBe(true);
    expect(/json\(\{[^}]*SASPAY_SECRET_KEY/.test(body)).toBe(false);
  });
});
