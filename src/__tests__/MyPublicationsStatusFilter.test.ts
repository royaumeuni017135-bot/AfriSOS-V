import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = fs.readFileSync('src/components/Views/MyPublicationsView.tsx', 'utf8');
describe('Mes publications : filtres de statut', () => {
  it('Toutes, En cours, Terminées, Expirées', () => {
    for (const l of ['Toutes', 'En cours', 'Terminées', 'Expirées']) expect(s).toContain(`'${l}'`);
    expect(s).toContain('statusOf(i) !== statusFilter');
  });
});
