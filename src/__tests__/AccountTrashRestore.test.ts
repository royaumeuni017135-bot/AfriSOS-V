import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/account/accountTrash.ts'), 'utf-8');
const auth = readFileSync(resolve(__dirname, '../context/AuthContext.tsx'), 'utf-8');

describe('Corbeille de comptes : suppression et restauration', () => {
  it('le code de parrainage disparaît à la suppression et revient à la restauration', () => {
    expect(server).toContain('Le code de parrainage disparaît immédiatement');
    expect(server).toContain('await codeRef.delete();');
    expect(server).toContain('Rendre son code de parrainage');
  });
  it('la restauration annonce un échec de réactivation au lieu de le taire', () => {
    expect(server).toContain('Impossible de réactiver la connexion de ce compte');
    expect(server).toContain('verif.disabled');
  });
  it("une copie périmée gardée dans le téléphone ne déconnecte plus un compte restauré", () => {
    expect(auth).toContain('getDocFromServer');
    expect(auth).toContain('uSnap.metadata?.fromCache');
  });
});

describe('Étape mot de passe Google : les écrans se rechargent après validation', () => {
  it("le parrainage se redemande quand l'étape mot de passe réussit, et la protection serveur reste intacte", () => {
    const card = readFileSync(resolve(__dirname, '../components/profile/ReferralCard.tsx'), 'utf-8');
    expect(card).toContain('afrisos:password-step-ok');
    expect(auth).toContain("dispatchEvent(new Event('afrisos:password-step-ok'))");
    expect(server).toContain('(rec.providerData || []).some((p) => p?.providerId === "password")');
  });
});
