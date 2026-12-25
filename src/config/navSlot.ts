// « Page favorite » de la barre du bas : un seul emplacement libre (celui de Sentinelle).
// « Offres » et « Espace Pro » ne sont pas proposés : pages à part entière / fenêtre et ne peut pas garder l'en-tête de l'application.
// Accueil, Carte, Signaler (au centre) et Notifications ne changent jamais.
export type NavSlotId =
  | 'sentinel' | 'profile' | 'missing_persons' | 'lost_found' | 'services' | 'explore'
  | 'publications' | 'family' | 'trip_protection';

export interface NavSlotOption {
  id: NavSlotId;
  label: string;
  /** Module du registre qui doit être ouvert à la personne (sinon l'option est cachée) */
  moduleId: string;
  /** Page ouverte par le bouton ('tab:...' = onglet principal, sinon vue secondaire) */
  target: string;
}

export const DEFAULT_NAV_SLOT: NavSlotId = 'missing_persons';

export const NAV_SLOT_OPTIONS: NavSlotOption[] = [
  { id: 'sentinel', label: 'Sentinelles', moduleId: 'sentinel', target: 'tab:sentinel' },
  { id: 'profile', label: 'Profil', moduleId: 'profile', target: 'tab:profile' },
  { id: 'missing_persons', label: 'Personnes disparues', moduleId: 'missing_persons', target: 'missing-persons' },
  { id: 'lost_found', label: 'Objets perdus', moduleId: 'lost_found', target: 'lost-found' },
  { id: 'services', label: 'Services', moduleId: 'services', target: 'services' },
  { id: 'explore', label: 'Explorer', moduleId: 'explore', target: 'explore' },
  { id: 'publications', label: 'Publications', moduleId: 'publications', target: 'publications' },
  { id: 'family', label: 'Famille', moduleId: 'family', target: 'family' },
  { id: 'trip_protection', label: 'Trajet protégé', moduleId: 'trip_protection', target: 'trip-protection' },
];

export function normalizeNavSlot(raw: unknown): NavSlotId {
  // « sentinel » n'est plus proposé : un ancien choix retombe sur la page par défaut
  return NAV_SLOT_OPTIONS.some(o => o.id === raw && o.id !== 'sentinel') ? (raw as NavSlotId) : DEFAULT_NAV_SLOT;
}
