import { describe, it, expect } from 'vitest';
import fs from 'fs';
const inbox = fs.readFileSync('src/components/Views/InboxView.tsx', 'utf8');
const repo = fs.readFileSync('src/repositories/ProtectedTripRepository.ts', 'utf8');
describe('Lieux surveillés : aucun lieu par défaut', () => {
  it('la liste ne crée plus Domicile (Cocody) / Bureau (Plateau)', () => {
    expect(inbox).not.toContain("id: 'fav_home'");
    expect(inbox).not.toContain("id: 'fav_work'");
    expect(inbox).toContain('return ProtectedTripRepository.getFavoritePlaces();');
  });
  it('aucun quartier pré-choisi : il faut choisir un quartier ou le GPS', () => {
    expect(inbox).toContain("useState<string>('');");
    expect(inbox).toContain('Choisis un quartier ou utilise ta position GPS.');
    expect(inbox).toContain('Choisis un quartier…');
  });
  it('les anciens lieux par défaut sont nettoyés (local + serveur)', () => {
    expect(repo).toContain('isLegacyDefaultPlace');
    expect(repo).toContain('legacyRemoteIds');
  });
});
