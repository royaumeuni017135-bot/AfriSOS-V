import { describe, it, expect } from 'vitest';
import fs from 'fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Connexion Google sous le domaine afrisos.online', () => {
  const server = read('server.ts') + read('server/middleware/security.ts');
  const fb = read('src/config/firebase.ts');
  it('le domaine de connexion est afrisos.online sur le site officiel seulement', () => {
    expect(fb).toContain('afrisos\\.online');
    expect(fb).toContain('window.location.hostname');
    expect(fb).toContain("resolveConfigValue('VITE_FIREBASE_AUTH_DOMAIN', 'authDomain')");
  });
  it('le serveur relaie /__/auth/ et /__/firebase/init.json vers une adresse Firebase fixe, avant helmet', () => {
    expect(server).toContain('const FIREBASE_AUTH_UPSTREAM = "https://afri-3e790.firebaseapp.com"');
    expect(server).toContain('firebase\\/init\\.json');
    expect(server.indexOf('FIREBASE_AUTH_UPSTREAM')).toBeLessThan(server.indexOf('helmet('));
  });
});
