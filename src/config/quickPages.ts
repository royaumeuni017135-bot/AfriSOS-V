// « Ajouter une page » aux Actions rapides de l'accueil : une page choisie remplace l'un des 4 raccourcis de départ.
export const QUICK_ORIGINAL_IDS = ['raphael_ia', 'family', 'trip_protection', 'services'] as const;
export type QuickOriginalId = (typeof QUICK_ORIGINAL_IDS)[number];

export interface QuickPageOption {
  id: string;
  label: string;
  subtitle: string;
  /** Module du registre qui doit être ouvert à la personne (sinon la page n'est pas proposée) */
  moduleId: string;
  /** Page ouverte ('tab:...' = onglet principal, 'offers' = fenêtre des offres, sinon vue secondaire) */
  target: string;
}

export const QUICK_PAGE_OPTIONS: QuickPageOption[] = [
  { id: 'missing_persons', label: 'Personnes disparues', subtitle: 'Avis de recherche modérés', moduleId: 'missing_persons', target: 'missing-persons' },
  { id: 'lost_found', label: 'Objets perdus', subtitle: 'Retrouver ou restituer un objet', moduleId: 'lost_found', target: 'lost-found' },
  { id: 'publications', label: 'Publications', subtitle: 'Fil des citoyens', moduleId: 'publications', target: 'publications' },
  { id: 'explore', label: 'Explorer', subtitle: 'Quartiers, fiches & consignes', moduleId: 'explore', target: 'explore' },
  { id: 'pro_dashboard', label: 'Espace Pro', subtitle: 'Équipe & flotte', moduleId: 'pro_dashboard', target: 'pro' },
  { id: 'monetization', label: 'Offres', subtitle: 'Packs & abonnements', moduleId: 'monetization', target: 'offers' },
  { id: 'sentinel', label: 'Sentinelles', subtitle: 'Réseau de vigilance', moduleId: 'sentinel', target: 'tab:sentinel' },
];

/** Ne garde que des remplacements valides : { raccourci de départ -> page choisie }, sans doublon. */
export function normalizeQuickReplace(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  const used = new Set<string>();
  for (const key of QUICK_ORIGINAL_IDS) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === 'string' && QUICK_PAGE_OPTIONS.some(p => p.id === v) && !used.has(v)) {
      out[key] = v;
      used.add(v);
    }
  }
  return out;
}
