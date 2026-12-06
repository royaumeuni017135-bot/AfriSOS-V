/**
 * Pass Trajet : suivi d'un trajet prolongé (jusqu'à 72 h) + alerte aux proches si tu n'arrives pas à l'heure.
 * Prix NETS en FCFA (les frais de paiement de +5 % sont ajoutés au moment de payer). Une seule source pour le serveur et l'écran.
 */
export interface TripPassOption {
  id: 'TRIP_PASS_1D' | 'TRIP_PASS_7D';
  days: number;
  label: string;
  netXof: number;
}

export const TRIP_PASS_OPTIONS: TripPassOption[] = [
  { id: 'TRIP_PASS_1D', days: 1, label: 'Pass Trajet 1 jour', netXof: 500 },
  { id: 'TRIP_PASS_7D', days: 7, label: 'Pass Trajet 7 jours', netXof: 2000 }
];

export function findTripPassOption(id: unknown): TripPassOption | null {
  return TRIP_PASS_OPTIONS.find((o) => o.id === id) || null;
}

/** Calcule la nouvelle date de fin : on prolonge si un Pass est déjà en cours. */
export function computeTripPassExpiry(nowMs: number, days: number, currentExpiresAtIso?: string | null): string {
  const cur = Date.parse(String(currentExpiresAtIso || ''));
  const base = Number.isFinite(cur) && cur > nowMs ? cur : nowMs;
  return new Date(base + days * 24 * 3600_000).toISOString();
}

/** Même calcul pour tous les droits datés (Pass Trajet, Pack Aînés). */
export const computeEntitlementExpiry = computeTripPassExpiry;
