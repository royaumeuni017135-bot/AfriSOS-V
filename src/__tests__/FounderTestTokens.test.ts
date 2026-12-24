import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Jetons de test Fondateur : verrous de sécurité', () => {
  const server = read('server.ts') + read('server/wheel/wheelRoutes.ts');
  const i = server.indexOf('JETONS DE TEST (Fondateur Suprême uniquement)');
  const block = server.slice(i, server.indexOf('app.get("/api/founder/wheel/stats"'));

  it('les routes sont fermées sans interrupteur et réservées au Fondateur Suprême', () => {
    expect(i).toBeGreaterThan(0);
    expect(block).toContain('FOUNDER_TEST_TOKENS_ENABLED !== "true"');
    expect(block).toContain('verifySupremeFounder(req)');
    expect(block).toContain('status(404)');
  });
  it('le code serveur est haché (scrypt), comparé en temps constant, avec blocage après 5 erreurs', () => {
    expect(block).toContain('crypto.scryptSync');
    expect(block).toContain('crypto.timingSafeEqual');
    expect(block).toContain('fails >= 5');
    expect(block).not.toMatch(/code\s*:\s*String\(req\.body/);
  });
  it('le crédit ne vise que le compte du Fondateur, plafonné, avec trace', () => {
    expect(block).toContain('.collection("users").doc(uid).collection("tokenWallet")');
    expect(block).not.toContain('req.body?.targetUid');
    expect(block).toContain('1_000_000_000');
    expect(block).toContain('founder_test_credit');
    expect(block).toContain('adminAuditLogs');
  });
  it('le bouton n\'apparaît que pour le Fondateur Suprême dans la Boutique', () => {
    expect(read('src/components/Views/BoutiqueView.tsx')).toContain('{isSupremeFounder(authUser) && <FounderTestTokens />}');
    expect(read('src/components/Views/BoutiqueView.tsx')).toContain('{isSupremeFounder(authUser) && <FounderCopyModules />}');
  });
});
