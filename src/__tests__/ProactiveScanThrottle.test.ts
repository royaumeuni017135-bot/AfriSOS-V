import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { shouldScanRaphaelMemory, MEMORY_SCAN_REPEAT_MS } from '../../server/workers/memoryScanThrottle';

const H = 3600 * 1000;

describe('Alertes proactives : pas de relecture inutile, jamais de retard', () => {
  it('premier passage : on lit', () => {
    expect(shouldScanRaphaelMemory(['a'], null, 1000)).toBe(true);
  });
  it('un NOUVEL incident critique déclenche tout de suite un passage complet', () => {
    const last = { ids: new Set(['a']), at: 1000 };
    expect(shouldScanRaphaelMemory(['a', 'b'], last, 1000 + 60 * 1000)).toBe(true);
    expect(shouldScanRaphaelMemory(['b'], last, 1000 + 15 * 60 * 1000)).toBe(true);
  });
  it('mêmes incidents, passage récent : pas de relecture', () => {
    const last = { ids: new Set(['a', 'b']), at: 0 };
    expect(shouldScanRaphaelMemory(['a'], last, 15 * 60 * 1000)).toBe(false);
    expect(shouldScanRaphaelMemory(['a', 'b'], last, 2 * H)).toBe(false);
  });
  it('au bout de 3 h (fin de l\'anti-flood) on relit, comme avant', () => {
    const last = { ids: new Set(['a']), at: 0 };
    expect(MEMORY_SCAN_REPEAT_MS).toBe(3 * H);
    expect(shouldScanRaphaelMemory(['a'], last, 3 * H)).toBe(true);
  });
  it('l\'état n\'est mémorisé qu\'après un passage complet, et la fréquence de 15 min n\'est pas changée', () => {
    const w = readFileSync('server/workers/proactiveAlertWorker.ts', 'utf8');
    expect(w.indexOf('lastMemoryScan = {')).toBeGreaterThan(w.indexOf('for (const memDoc of memorySnap.docs)'));
    expect(readFileSync('server.ts', 'utf8')).toMatch(/cron\.schedule\("\*\/15 \* \* \* \*", \(\) => \{\s*evaluateProactiveAlerts/);
  });
});
