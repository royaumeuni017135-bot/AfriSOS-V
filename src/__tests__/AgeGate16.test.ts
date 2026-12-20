import { describe, it, expect } from 'vitest';
import fs from 'fs';
const gate = fs.readFileSync('src/components/AgeGate.tsx', 'utf8');
const app = fs.readFileSync('src/App.tsx', 'utf8');
const srv = fs.readFileSync('server/account/accountRoutes.ts', 'utf8');
const rules = fs.readFileSync('firestore.rules', 'utf8');
const modal = fs.readFileSync('src/components/AuthRequiredModal.tsx', 'utf8');
const legal = fs.readFileSync('src/services/legalDocumentsService.ts', 'utf8');
describe('Âge 16+', () => {
  it('écran monté, Fondateur exempté, échec de lecture = on laisse passer', () => {
    expect(app).toContain('<AgeGate');
    expect(app).toContain('isFounder={isSuperFounder}');
    expect(gate).toContain('!isFounder');
    expect(gate).toContain("if (alive) setStep('done')");
  });
  it('serveur : année seule, moins de 16 refusé, refus définitif', () => {
    expect(srv).toContain('/api/age/confirm');
    expect(srv).toContain('age < 16');
    expect(srv).toContain('prev.ageRefusedAt && !prev.ageConfirmedAt');
  });
  it('règles : champs d\'âge non modifiables par le citoyen', () => {
    expect((rules.match(/'birthYear', 'ageConfirmedAt', 'ageRefusedAt'/g) || []).length).toBe(2);
  });
  it('connexion : ligne discrète, aucun bouton grisé ajouté', () => {
    expect(modal).toContain('En continuant, tu acceptes les');
  });
  it('textes légaux : 16 ans et journal 12 mois', () => {
    expect(legal).toContain('16 ans et plus');
    expect(legal).toContain('Journal de sécurité');
  });
});
