import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

describe('Plafond de solde de jetons : secret côté serveur', () => {
  it('la valeur du plafond n\'apparaît que dans server/wallet/balanceCap.ts', () => {
    const files = [...walk('src'), ...walk('server'), 'server.ts'].filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('__tests__'));
    const holders = files.filter((f) => readFileSync(f, 'utf8').includes('10_000_000_000') && !f.endsWith('wheelFortune.ts'));
    expect(holders).toEqual([join('server', 'wallet', 'balanceCap.ts')]);
  });
  it('les crédits de jetons passent par capBalance', () => {
    expect(readFileSync('server/saspay.ts', 'utf8')).toContain('capBalance(');
    expect(readFileSync('server/wallet/rechargeCodes.ts', 'utf8')).toContain('capBalance(');
    const s = readFileSync('server.ts', 'utf8') + readFileSync('server/wheel/wheelRoutes.ts', 'utf8');
    expect(s).toContain('capBalance(bal - charge + won)');
    expect(s).toContain('exceedsBalanceCap(before + amount)');
    expect(s).toContain('Opération refusée par le serveur.');
  });
});
