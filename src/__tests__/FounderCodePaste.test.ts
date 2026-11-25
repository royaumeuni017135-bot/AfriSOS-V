import { describe, it, expect } from 'vitest';
import fs from 'fs';
const gate = fs.readFileSync('src/components/founder/FounderRiddleGate.tsx', 'utf8');
const srv = fs.readFileSync('server.ts', 'utf8');
describe('Code d\'entrée Fondateur : coller facilement', () => {
  it('propose un bouton « Coller le code » qui retire les espaces', () => {
    expect(gate).toContain('📋 Coller le code');
    expect(gate).toContain('navigator.clipboard.readText()');
    expect(gate).toContain(".replace(/\\s+/g, '')");
  });
  it('l\'e-mail contient le code sans espace sur sa propre ligne', () => {
    expect(srv).toContain('Code à copier (sans espace');
  });
});
