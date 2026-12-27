import { describe, it, expect } from 'vitest';
import fs from 'fs';
const srv = fs.readFileSync('server.ts', 'utf8') + fs.readFileSync('server/phone/phoneRoutes.ts', 'utf8');
const pv = fs.readFileSync('src/components/Views/ProfileView.tsx', 'utf8');
describe('Liaison téléphone : déliage sécurisé et numéro réservé', () => {
  it('un numéro déjà lié une fois est réservé à son premier compte', () => {
    expect(srv).toContain('function isPhoneReservedByOtherAccount');
    expect(srv).not.toContain('linkData?.status === "ACTIVE" && linkData?.userId && linkData.userId !==');
    expect(srv).toContain('status: "UNLINKED"');
  });
  it('le déliage exige un code SMS et le numéro', () => {
    expect(srv).toContain('/api/phone/link/unlink-request');
    expect(srv).toContain('purpose: "UNLINK"');
    expect(srv).toMatch(/Numéro et code reçu par SMS requis/);
  });
  it('le profil demande confirmation puis numéro + code', () => {
    expect(pv).toContain('Oui, délier');
    expect(pv).toContain('Envoyer le code par SMS');
    expect(pv).toContain('Confirmer le déliage');
  });
});
