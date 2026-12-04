import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';

// Erreur React #310 : aucun hook ne doit être appelé après « if (!isOpen) return null ».
describe('hooks avant le return anticipé', () => {
  for (const f of ['src/components/SubscriptionPlansModal.tsx', 'src/components/SecurityPackModal.tsx', 'src/components/OffersPage.tsx', 'src/components/MonetizationDrawer.tsx']) {
    it(`${f} : pas de hook après le return anticipé`, () => {
      const s = fs.readFileSync(f, 'utf8');
      const i = s.indexOf('if (!isOpen) return null;');
      expect(i).toBeGreaterThan(0);
      const rest = s.slice(i);
      expect(rest).not.toMatch(/\buse(State|Effect|Callback|Memo|Ref)\s*[<(]/);
    });
  }
});
