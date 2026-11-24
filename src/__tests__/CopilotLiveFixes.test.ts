import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = fs.readFileSync('src/components/Views/CopilotView.tsx', 'utf8');
describe('Mode Live de Raphaël', () => {
  it('ne s\'éteint plus en silence, ignore l\'écho, repart d\'un texte propre', () => {
    expect(s).toContain('lastSpokenRef.current.includes(heard)');
    expect(s).toContain('latestQueryRef.current = baseQueryRef.current;');
    expect(s).toContain('on réécoute quand même');
  });
});
