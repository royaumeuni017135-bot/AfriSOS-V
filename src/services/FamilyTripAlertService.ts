import { auth } from '../config/firebase';

/**
 * Protection des proches pendant un trajet : prévient (départ, puis arrivée si choisi) les proches du Cercle familial
 * que la personne a cochés. Ne bloque jamais le trajet : en cas d'échec, le trajet continue normalement.
 */
const KEY = 'afrisos_family_trip_alert_v1';

export interface TripAlertChoice {
  circleId: string;
  recipientIds: string[];
  notifyArrival: boolean;
  /** Accord explicite : prévenir les proches si la personne s'arrête ou ne répond plus. */
  safetyWatch?: boolean;
}

export interface TripAlertResult {
  ok: boolean;
  notified?: number;
  skipped?: number;
  error?: string;
}

function newTripKey(): string {
  const rnd = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${rnd}`;
}

export class FamilyTripAlertService {
  static getActiveTripId(): string | null {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null')?.tripId || null; } catch { return null; }
  }

  static async start(choice: TripAlertChoice, originName: string, destinationName: string, etaMinutes?: number): Promise<TripAlertResult> {
    if (!choice.circleId || choice.recipientIds.length === 0) return { ok: false, error: 'Aucun proche choisi.' };
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return { ok: false, error: 'Connexion requise.' };
      const res = await fetch('/api/family/trip/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          circleId: choice.circleId,
          recipientIds: choice.recipientIds,
          notifyArrival: choice.notifyArrival,
          safetyWatch: choice.safetyWatch === true,
          originName,
          destinationName,
          etaMinutes: Number.isFinite(etaMinutes) ? Math.round(etaMinutes as number) : undefined,
          tripKey: newTripKey()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) return { ok: false, error: data?.error || 'Impossible de prévenir tes proches pour le moment.' };
      try { localStorage.setItem(KEY, JSON.stringify({ tripId: data.tripId })); } catch { /* ignore */ }
      return { ok: true, notified: data.notified, skipped: data.skipped };
    } catch {
      return { ok: false, error: 'Connexion impossible. Tes proches n\'ont pas été prévenus.' };
    }
  }

  /** Signal de vie (sans position) : « je bouge » ou « je ne bouge pas ». Silencieux en cas d'échec. */
  static async ping(moved: boolean): Promise<void> {
    const tripId = this.getActiveTripId();
    if (!tripId) return;
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/family/trip/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tripId, moved })
      });
    } catch { /* silencieux */ }
  }

  static async end(status: 'ARRIVED' | 'CANCELLED'): Promise<void> {
    const tripId = this.getActiveTripId();
    if (!tripId) return;
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/family/trip/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tripId, status })
      });
      // On oublie le trajet seulement si le serveur l'a bien reçu (sinon on pourra réessayer).
      if (res.ok) { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
    } catch { /* silencieux */ }
  }
}
