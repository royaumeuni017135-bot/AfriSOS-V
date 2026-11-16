/**
 * Proximité client ↔ prestataire : priorité aux prestataires proches, jamais à ceux qui sont trop loin.
 * Si la position de l'un des deux est inconnue, on ne bloque rien (comportement d'avant).
 */
export const DEFAULT_COORDS = { lat: 5.30966, lng: -4.01266 };
export const DEFAULT_RADIUS_KM = 15;
export const MOBILE_RADIUS_KM = 30;

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const num = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Position du prestataire connue ? (la position par défaut d'Abidjan ne compte pas comme une vraie position) */
export function partnerPoint(loc: any): { lat: number; lng: number } | null {
  const lat = num(loc?.lat);
  const lng = num(loc?.lng);
  if (lat === null || lng === null) return null;
  if (lat === DEFAULT_COORDS.lat && lng === DEFAULT_COORDS.lng) return null;
  return { lat, lng };
}

/** Position du client connue ? Seulement s'il a réellement partagé sa position. */
export function requestPoint(loc: any): { lat: number; lng: number } | null {
  if (loc?.locationAvailable !== true) return null;
  const lat = num(loc?.lat);
  const lng = num(loc?.lng);
  return lat === null || lng === null ? null : { lat, lng };
}

export function partnerRadiusKm(loc: any): number {
  const r = Number(loc?.radiusKm);
  if (Number.isFinite(r) && r > 0) return r;
  return loc?.locationType === 'MOBILE' ? MOBILE_RADIUS_KM : DEFAULT_RADIUS_KM;
}

export interface Proximity {
  /** Distance en km, ou null si une des deux positions est inconnue. */
  distanceKm: number | null;
  /** Faux seulement si on SAIT que le client est hors de la zone du prestataire. */
  inRange: boolean;
}

export function proximity(partnerLoc: any, requestLoc: any): Proximity {
  const p = partnerPoint(partnerLoc);
  const r = requestPoint(requestLoc);
  if (!p || !r) return { distanceKm: null, inRange: true };
  const d = Math.round(distanceKm(p, r) * 10) / 10;
  return { distanceKm: d, inRange: d <= partnerRadiusKm(partnerLoc) };
}
