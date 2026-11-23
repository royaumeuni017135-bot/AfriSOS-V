import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { DEFAULT_PRIVACY_CONTENT, DEFAULT_TERMS_CONTENT, DEFAULT_COINS_CONTENT } from '../services/legalDocumentsService';
const rules = fs.readFileSync('firestore.rules', 'utf8');
const banner = fs.readFileSync('src/components/LegalConsentBanner.tsx', 'utf8');
describe('Textes légaux', () => {
  it('couvrent les points essentiels et utilisent « jetons »', () => {
    for (const w of ['Raphaël', 'Cloudflare', '30 jours', 'ARTCI', '{{EMAIL}}', 'Mobile Money']) {
      expect(DEFAULT_PRIVACY_CONTENT.content + DEFAULT_TERMS_CONTENT.content + DEFAULT_COINS_CONTENT.content).toContain(w);
    }
    expect(DEFAULT_COINS_CONTENT.content).not.toMatch(/Pièces|pièces/);
    expect(DEFAULT_COINS_CONTENT.content).not.toContain('cartes bancaires');
    expect(DEFAULT_PRIVACY_CONTENT.content.match(/^# /gm)!.length).toBeGreaterThanOrEqual(10);
  });
});
describe('Bandeau de consentement', () => {
  it('est étroit avec deux boutons', () => {
    expect(banner).toContain('w-[min(92vw,300px)]');
    expect(banner).toContain('Consulter');
    expect(banner).toContain("J'accepte");
  });
});
describe('Règles Firestore : bio', () => {
  it('refuse les titres réservés aux citoyens, à la création et à la modification', () => {
    expect(rules).toContain('function isBioAllowed(data)');
    expect(rules).toContain('&& isBioAllowed(request.resource.data)');
    expect(rules).toContain("hasAny(['bio']) || isBioAllowed(request.resource.data)");
  });
});
