// Rayon d'alerte des forfaits Pro : les incidents citoyens graves ne sont montrés que
// s'ils sont à moins de `radiusKm` d'un agent en service ou d'une alerte de la flotte.
export interface GeoPoint { lat: number; lng: number }

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function withinRadiusOfAny<T extends { location?: GeoPoint | null }>(
  items: T[],
  centers: GeoPoint[],
  radiusKm: number
): T[] {
  if (!(radiusKm > 0) || centers.length === 0) return [];
  return items.filter((it) => {
    const loc = it.location;
    if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return false;
    return centers.some((c) => distanceKm(c, loc) <= radiusKm);
  });
}
