import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = `${fs.readFileSync('server.ts', 'utf8')}\n${fs.readFileSync('server/copilot/copilotQueryRoute.ts', 'utf8')}`;
describe('Raphaël plus rapide', () => {
  it('ne relit plus tout l\'historique des incidents', () => {
    expect(s).toContain('where("createdAt", ">=", cutoffIso).limit(300)');
    expect(s).toContain('activeIncidents.slice(0, 15)');
  });
});
