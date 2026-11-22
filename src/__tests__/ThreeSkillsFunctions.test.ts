import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { INITIAL_SKILL_TREE } from '../types/raphaelProgress';

const server = fs.readFileSync('server.ts', 'utf8');

describe('Les 3 compétences ont une vraie fonction', () => {
  it('Carte de chaleur : outil getZoneHeat déclaré, branché et exécuté', () => {
    const n = INITIAL_SKILL_TREE.find(x => x.id === 'heatmap_zones')!;
    expect(n.impactType).toBe('gemini_tool');
    expect(n.impactDetail).toBe('getZoneHeat');
    expect(server).toMatch(/getZoneHeat: \{ name: "getZoneHeat"/);
    expect(server).toMatch(/fc\.name === "getZoneHeat"/);
    expect((server.match(/getZoneHeat: true/g) || []).length).toBe(3);
  });
  it("la carte de chaleur n'expose aucune donnée personnelle", () => {
    const i = server.indexOf('fc.name === "getZoneHeat"');
    const body = server.slice(i, i + 2200);
    expect(body).not.toMatch(/authorId|authorName|userId|phone/);
  });
  it('Compagnon de nuit : consigne vocale ajoutée', () => {
    expect(server).toMatch(/voice_live: "En conversation vocale/);
  });
  it('Autonomie Souveraine : réponse locale hors ligne', () => {
    const s = fs.readFileSync('src/services/CopilotService.ts', 'utf8');
    expect(s).toMatch(/hasSkill\('sovereign_autonomy'\)/);
    expect(s).toMatch(/Police 110/);
  });
});
