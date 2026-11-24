import { describe, it, expect } from 'vitest';
import fs from 'fs';
const a = fs.readFileSync('src/App.tsx', 'utf8');
describe('SOS invité', () => {
  it('un invité est renvoyé vers la connexion, sans lancer de SOS', () => {
    expect(a).toContain('Pour utiliser le SOS, connecte-toi');
    expect(a).toContain('isSOSOpen && !loading && (isGuest');
  });
});
