import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('SOS : aucun lien Google Maps dans les messages envoyés aux proches', () => {
  it('server.ts (SMS SOS) ne contient plus de lien Google Maps', () => {
    expect(read('server.ts')).not.toMatch(/maps\.google\.com|google\.com\/maps/);
  });
  it('SOSModal (SMS, WhatsApp, message structuré) ne contient plus de lien Google Maps', () => {
    expect(read('src/components/SOSModal.tsx')).not.toMatch(/maps\.google\.com|google\.com\/maps/);
  });
  it('le SMS serveur utilise le lien de suivi AfriSOS /s/<shareId>', () => {
    const src = read('server.ts');
    expect(src).toContain('buildSosSmsPositionText');
    expect(src).toContain('https://afrisos.online/s/${shareId}');
  });
});

describe('On reste sur la carte AfriSOS', () => {
  it('aucun lien Google Maps dans le code de l\'application', () => {
    for (const f of ['src/components/Views/SharedPositionView.tsx', 'src/components/founder/PartnerApplicationsCenter.tsx']) {
      expect(read(f)).not.toMatch(/maps\.google\.com|google\.com\/maps/);
    }
  });
});
