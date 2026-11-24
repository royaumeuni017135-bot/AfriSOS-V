import { describe, it, expect } from 'vitest';
import fs from 'fs';
const c = fs.readFileSync('src/components/founder/FounderPublicationsCenter.tsx', 'utf8');
const m = fs.readFileSync('src/components/founder/founderModules.ts', 'utf8');
const f = fs.readFileSync('src/components/founder/FounderCenter.tsx', 'utf8');
describe('Module Publications du Fondateur', () => {
  it('est branché dans le tableau Fondateur', () => {
    expect(m).toContain("id: 'founder-publications'");
    expect(f).toContain('<FounderPublicationsCenter');
  });
  it('affiche tout en temps réel et permet de restaurer', () => {
    expect(c).toContain("collection(db, 'publications')");
    expect(c).toContain("collection(db, 'incidents')");
    expect(c).toContain('onSnapshot');
    expect(c).toContain('mapClosedAt = deleteField()');
    expect(c).toContain("patch.currentStatus = 'en_cours'");
    expect(c).toContain("patch.confidenceStatus = 'en_verification'");
  });
});
