import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8')
  + readFileSync(resolve(__dirname, '../../server/storage/storageRoutes.ts'), 'utf-8');

describe('Adresse des fichiers publics sans UID', () => {
  it('les dossiers publics n\'ont ni UID ni nom d\'origine dans la clé', () => {
    expect(server).toContain('const objectKey = isPrivateFolder');
    expect(server).toContain('`${folder}/${Date.now()}-${uniqueId}${publicFileExt}`');
  });
  it('les dossiers privés gardent {uid} (contrôles de propriété)', () => {
    expect(server).toContain('`${folder}/${uid}/${Date.now()}-${uniqueId}-${sanitizedFileName}`');
  });
});
