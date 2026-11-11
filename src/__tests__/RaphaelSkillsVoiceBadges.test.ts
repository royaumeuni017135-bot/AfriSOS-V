import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('Raphaël utilise les compétences débloquées', () => {
  const server = read('server.ts');
  it('les outils liés aux compétences ne sont ajoutés que si la compétence est débloquée', () => {
    expect(server).toContain('SKILL_TOOL_DEFS');
    expect(server).toMatch(/if \(!hasCitizenSkill\(def\.skillId\)\) continue;/);
  });
  it('les outils d’action ne sont pas ouverts automatiquement', () => {
    const block = server.slice(server.indexOf('SKILL_TOOL_DEFS'), server.indexOf('unlockedSkillToolNames.push'));
    for (const n of ['triggerNearestSentinelAlert', 'startWalkSession', 'saveRideRecord', 'startSchoolTrip', 'buildIncidentReport']) {
      expect(block).not.toContain(n);
    }
  });
});

describe('Voix de Raphaël', () => {
  const v = read('src/components/Views/CopilotView.tsx');
  it('classe les voix et offre styles + volume', () => {
    expect(v).toContain('frenchVoiceScore');
    expect(v).toContain('VOICE_PRESETS');
    expect(v).toContain('utterance.volume');
  });
});

describe('Badges : détail au clic', () => {
  const p = read('src/components/Views/ProfileView.tsx');
  it('ouvre une fenêtre centrée au clic', () => {
    expect(p).toContain('setBadgeDetail');
    expect(p).toContain('aria-label={`Détails du badge');
  });
});

describe('Publication photo accueil via la file', () => {
  it('utilise photosToUpload', () => {
    expect(read('src/components/Views/HomeView.tsx')).toContain('photosToUpload');
  });
});
