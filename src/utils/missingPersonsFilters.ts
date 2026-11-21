/**
 * Filtres et tri de la liste « Personnes disparues » (côté appli, sans réseau).
 * La recherche ne porte JAMAIS sur le nom (protection de la vie privée) :
 * uniquement sur la description, la commune et le quartier.
 */
export interface FilterableMissing {
  id: string;
  category: string;
  city: string;
  district: string;
  description: string;
  lastSeenDate: string;
  createdAt?: string | null;
  status?: string;
}

export type MissingSort = 'RECENT' | 'OLDEST';

export interface MissingFilters {
  category: string; // '' = toutes
  query: string;
  sort: MissingSort;
}

export const DEFAULT_MISSING_FILTERS: MissingFilters = { category: '', query: '', sort: 'RECENT' };

const norm = (s: string) =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const time = (s?: string | null) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

export function filterAndSortMissing<T extends FilterableMissing>(items: T[], f: MissingFilters): T[] {
  const q = norm(f.query);
  const out = items.filter((i) => {
    if (f.category && i.category !== f.category) return false;
    if (q) {
      const hay = norm(`${i.description} ${i.city} ${i.district}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  out.sort((a, b) => {
    const d = time(b.lastSeenDate) - time(a.lastSeenDate);
    return f.sort === 'RECENT' ? d : -d;
  });
  return out;
}

export interface MissingStats {
  total: number;
  pending: number;
  approved: number;
  found: number;
  rejected: number;
  archived: number;
}

export function computeMissingStats(items: Array<{ status?: string }>): MissingStats {
  const s: MissingStats = { total: items.length, pending: 0, approved: 0, found: 0, rejected: 0, archived: 0 };
  for (const i of items) {
    if (i.status === 'PENDING') s.pending++;
    else if (i.status === 'APPROVED') s.approved++;
    else if (i.status === 'FOUND') s.found++;
    else if (i.status === 'REJECTED') s.rejected++;
    else if (i.status === 'ARCHIVED') s.archived++;
  }
  return s;
}

/** Fiches d'exemple pour le mode test Fondateur (aucune écriture, jamais envoyées au serveur). */
export function buildSimulatedMissing(): Array<FilterableMissing & Record<string, any>> {
  const day = 86400000;
  const iso = (d: number) => new Date(Date.now() - d * day).toISOString().slice(0, 10);
  const base = {
    gender: 'UNKNOWN', photoKeys: [], status: 'APPROVED', createdAt: null, updatedAt: null, policeReportFiled: true
  };
  return [
    { ...base, id: 'sim-1', firstNameOrUnknown: 'Exemple Enfant', approxAge: '9 ans', category: 'ENFANT_MINEUR',
      description: 'FICHE DE TEST. Chemise bleue, vu(e) près du marché.', city: 'Abidjan', district: 'Cocody', lastSeenDate: iso(2) },
    { ...base, id: 'sim-2', firstNameOrUnknown: 'Exemple Aîné', approxAge: '78 ans', category: 'PERSONNE_AGEE_VULNERABLE',
      description: 'FICHE DE TEST. Désorienté(e), porte un boubou beige.', city: 'Abidjan', district: 'Yopougon', lastSeenDate: iso(12), policeReportFiled: false },
    { ...base, id: 'sim-3', firstNameOrUnknown: 'Non identifié(e)', approxAge: 'adulte', category: 'VICTIME_NON_IDENTIFIEE',
      description: 'FICHE DE TEST. Personne non identifiée prise en charge.', city: 'Bouaké', district: 'Centre', lastSeenDate: iso(40) }
  ];
}
