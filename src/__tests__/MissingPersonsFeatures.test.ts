import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { filterAndSortMissing, computeMissingStats, buildSimulatedMissing, DEFAULT_MISSING_FILTERS } from '../utils/missingPersonsFilters';

const items = buildSimulatedMissing();

describe('Filtres personnes disparues', () => {
  it('trie du plus récent au plus ancien par défaut', () => {
    const r = filterAndSortMissing(items, DEFAULT_MISSING_FILTERS);
    expect(r.map((i) => i.id)).toEqual(['sim-1', 'sim-2', 'sim-3']);
  });
  it('trie du plus ancien au plus récent', () => {
    const r = filterAndSortMissing(items, { ...DEFAULT_MISSING_FILTERS, sort: 'OLDEST' });
    expect(r[0].id).toBe('sim-3');
  });
  it('filtre par catégorie', () => {
    const r = filterAndSortMissing(items, { ...DEFAULT_MISSING_FILTERS, category: 'ENFANT_MINEUR' });
    expect(r).toHaveLength(1);
  });
  it('cherche dans la description sans tenir compte des accents', () => {
    const r = filterAndSortMissing(items, { ...DEFAULT_MISSING_FILTERS, query: 'DESORIENTE' });
    expect(r.map((i) => i.id)).toEqual(['sim-2']);
  });
  it('ne cherche JAMAIS dans le nom', () => {
    const r = filterAndSortMissing(items, { ...DEFAULT_MISSING_FILTERS, query: 'Exemple Enfant' });
    expect(r).toHaveLength(0);
  });
  it('compte les statuts', () => {
    const s = computeMissingStats([{ status: 'PENDING' }, { status: 'APPROVED' }, { status: 'FOUND' }, {}]);
    expect(s).toMatchObject({ total: 4, pending: 1, approved: 1, found: 1 });
  });
});

describe('Câblage de la page', () => {
  const view = readFileSync('src/components/Views/MissingPersonsView.tsx', 'utf8');
  it('le mode test est réservé au fondateur et ne touche pas au serveur', () => {
    expect(view).toContain('FounderSandboxService.isFounder');
    expect(view).toContain("startsWith('sim-')");
  });
  it('affiche avertissement anti-arnaque, détail et bouton « Je l\'ai vu(e) »', () => {
    expect(view).toContain('<ScamWarning />');
    expect(view).toContain('Fiche détaillée');
    expect(view).toContain('Je l&apos;ai vu(e)');
  });
  it('les notifications aux familles sont désactivées par défaut côté serveur', () => {
    const srv = readFileSync('server/missing/missingPersons.ts', 'utf8');
    expect(srv).toContain('familyNotifsEnabled: false');
  });
});
