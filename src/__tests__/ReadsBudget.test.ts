import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

describe('Budget de lectures Firebase', () => {
  it("le rangement des incidents expirés tourne une fois par heure (plus toutes les 30 min)", () => {
    const s = readFileSync('server.ts', 'utf8');
    expect(s).toMatch(/cron\.schedule\("17 \* \* \* \*", \(\) => \{\s*runIncidentExpirationCron\(\);/);
    expect(s).not.toMatch(/cron\.schedule\("\*\/30 \* \* \* \*", \(\) => \{\s*runIncidentExpirationCron/);
  });
});
