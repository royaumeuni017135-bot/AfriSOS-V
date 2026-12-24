import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(__dirname, '../components/founder/LegalTextsManager.tsx'), 'utf8');

describe('Textes légaux : retour à une version précédente', () => {
  it('propose le bouton « Revenir à la version précédente » à côté de la version en ligne', () => {
    expect(src).toContain('const previousVersion = versions.find((v) => v.version < currentDoc.version)');
    expect(src).toContain('Revenir à la version précédente');
  });
  it('propose un bouton « Revenir à cette version » sur chaque ancienne version de l\'historique', () => {
    expect(src).toContain('Revenir à cette version');
    expect(src).toContain('ver.version !== currentDoc.version');
  });
  it('republie l\'ancien texte comme NOUVELLE version, sans rien effacer, après confirmation', () => {
    const i = src.indexOf('const handleRestoreVersion');
    const body = src.slice(i, i + 2200);
    expect(body).toContain('window.confirm');
    expect(body).toContain('publishLegalDocument(activeTab, ver.title, ver.content');
  });
});
