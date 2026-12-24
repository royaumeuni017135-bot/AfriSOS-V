import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = fs.readFileSync('src/components/Views/CopilotView.tsx', 'utf8');
const m = fs.readFileSync('src/config/defaultModules.ts', 'utf8');
describe('Raphaël : couper à la voix', () => {
  it('est éteint par défaut et gouverné par un interrupteur Fondateur', () => {
    expect(m).toMatch(/id: 'copilot_live_bargein'[\s\S]*?status: 'INACTIVE'/);
    expect(s).toContain("getModule('copilot_live_bargein')?.status === 'ACTIVE'");
  });
  it('précautions : écho mesuré, seuil relatif, durée minimale, micro libéré', () => {
    expect(s).toContain('echoCancellation: true');
    expect(s).toContain('baseline * 2.5');
    expect(s).toContain('loud >= 6');
    expect(s).toContain('stopBargeInMonitor();\n    if (!isSpeechSynthesisSupported) return;');
  });
});
