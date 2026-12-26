import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { INITIAL_SKILL_TREE } from '../types/raphaelProgress';

const server = fs.readFileSync('server.ts', 'utf8');
const copilotRoute = fs.readFileSync('server/copilot/copilotQueryRoute.ts', 'utf8');
const engineRoutes = fs.readFileSync('server/engine/adminEngineRoutes.ts', 'utf8');
const source = `${server}\n${copilotRoute}\n${engineRoutes}`;

describe('Les 3 compétences ont une vraie fonction', () => {
  it('Carte de chaleur : outil getZoneHeat déclaré, branché et exécuté', () => {
    const n = INITIAL_SKILL_TREE.find(x => x.id === 'heatmap_zones')!;
    expect(n.impactType).toBe('gemini_tool');
    expect(n.impactDetail).toBe('getZoneHeat');
    expect(source).toMatch(/getZoneHeat: \{ name: "getZoneHeat"/);
    expect(source).toMatch(/fc\.name === "getZoneHeat"/);
    expect((source.match(/getZoneHeat: true/g) || []).length).toBe(3);
  });
  it("la carte de chaleur n'expose aucune donnée personnelle", () => {
    const i = source.indexOf('fc.name === "getZoneHeat"');
    const body = source.slice(i, i + 2200);
    expect(body).not.toMatch(/authorId|authorName|userId|phone/);
  });
  it('Compagnon de nuit : consigne vocale ajoutée', () => {
    expect(source).toMatch(/voice_live: "En conversation vocale/);
  });
  it('Autonomie Souveraine : réponse locale hors ligne', () => {
    const s = fs.readFileSync('src/services/CopilotService.ts', 'utf8');
    expect(s).toMatch(/hasSkill\('sovereign_autonomy'\)/);
    expect(s).toMatch(/Police 110/);
  });
});
