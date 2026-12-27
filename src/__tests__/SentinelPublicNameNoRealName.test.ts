import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const svc = readFileSync(resolve(__dirname, '../services/SentinelService.ts'), 'utf-8');
const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/push/pushRoutes.ts'), 'utf-8') + readFileSync(resolve(__dirname, '../../server/account/accountTrash.ts'), 'utf-8');

describe('Profil Sentinelle public : pas de vrai nom', () => {
  it('le client publie le pseudo public à la place du nom', () => {
    expect(svc).toContain('userName: publicName');
    expect(svc).toContain("'Sentinelle'");
  });
  it('la route de nettoyage corrige aussi les anciens noms', () => {
    expect(server).toContain('nameNeedsFix');
    expect(server).toContain('userName: publicName');
  });
});

describe('Nettoyage automatique des partenaires', () => {
  const center = readFileSync(resolve(__dirname, '../components/founder/PartnerApplicationsCenter.tsx'), 'utf-8');
  it('se lance une fois et ne supprime aucun partenaire', () => {
    expect(center).toContain('afrisos_partner_contact_migration_v1');
    expect(center).toContain('/api/founder/migrate-partners-contact');
    expect(server).not.toMatch(/collection\("partners"\)\.doc\(partnerId\)\.delete\(/);
  });
});
