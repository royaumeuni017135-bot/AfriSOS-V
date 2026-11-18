import { auth } from '../config/firebase';

/**
 * Après une confirmation d'un signalement physique, envoie la position du téléphone au serveur,
 * qui calcule la distance (la position n'est pas conservée : seul « sur place : oui/non » l'est).
 * Aucun effet bloquant : si la position est refusée ou indisponible, la confirmation reste valable, sans XP.
 * Retourne true (sur place), false (trop loin / imprécis) ou null (inconnu).
 */
export async function reportVoteLocation(incidentId: string): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
    const pos = await new Promise<GeolocationPosition | null>((resolve) => {
      try {
        navigator.geolocation.getCurrentPosition(p => resolve(p), () => resolve(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
      } catch {
        resolve(null);
      }
    });
    if (!pos) return null;
    const token = await (auth?.currentUser as any)?.getIdToken?.();
    if (!token) return null;
    const res = await fetch('/api/gamification/vote-location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ incidentId, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return typeof data?.onSite === 'boolean' ? data.onSite : null;
  } catch {
    return null;
  }
}
