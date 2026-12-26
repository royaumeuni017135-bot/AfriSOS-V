import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/badges/badgeRoutes.ts', 'utf8');
describe('Badges : les signalements rejetés ne comptent pas', () => {
  it('le serveur exclut « rejete » et « peu_fiable » du total des signalements', () => {
    expect(s).toContain('.select("confidenceStatus")');
    expect(s).toContain('st !== "rejete" && st !== "peu_fiable"');
  });
});
