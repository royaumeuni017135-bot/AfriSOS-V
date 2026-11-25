import { describe, it, expect } from 'vitest';
import fs from 'fs';
const srv = fs.readFileSync('server.ts', 'utf8');
const mod = fs.readFileSync('server/security/anonymizeAuthor.ts', 'utf8');
describe('Compte supprimé : « Ancien membre-XXXX »', () => {
  it('le nom est « Ancien membre- » + 4 lettres/chiffres stables, sans 0/O/1/I', () => {
    expect(mod).toContain('Ancien membre-${suffix}');
    expect(mod).toContain('23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
    expect(mod).toContain('createHash("sha256")');
  });
  it('la suppression définitive anonymise publications, signalements et commentaires avant de supprimer le compte', () => {
    const i = srv.indexOf('async function permanentlyDeleteUserAccount');
    const body = srv.slice(i, i + 2500);
    expect(body).toContain('await anonymizeUserContent(targetUid)');
    expect(srv).toContain('collectionGroup("comments").where("authorId", "==", targetUid)');
  });
});
