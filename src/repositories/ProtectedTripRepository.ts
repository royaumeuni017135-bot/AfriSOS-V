import { ProtectedTrip, ProtectedTripStatus, RouteImpact } from '../types';

const ACTIVE_TRIP_KEY = 'afrisos_protected_trip_active_v1';
const HISTORY_TRIP_KEY = 'afrisos_protected_trip_history_v1';

export class ProtectedTripRepository {
  /**
   * Retrieves the current active protected trip if any.
   */
  static getActiveTrip(): ProtectedTrip | null {
    try {
      const raw = localStorage.getItem(ACTIVE_TRIP_KEY);
      if (!raw) return null;
      const parsed: ProtectedTrip = JSON.parse(raw);
      if (parsed && parsed.status !== 'ARRIVED' && parsed.status !== 'CANCELLED') {
        return parsed;
      }
      return null;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error reading active trip:', e);
      return null;
    }
  }

  /**
   * Saves or updates the active protected trip in local storage.
   */
  static saveActiveTrip(trip: ProtectedTrip): void {
    try {
      const updated = {
        ...trip,
        updatedAt: new Date().toISOString(),
        offlineSyncedAt: new Date().toISOString()
      };
      localStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('[ProtectedTripRepository] Error saving active trip:', e);
    }
  }

  /**
   * Clears the active protected trip (e.g., when completed or cancelled)
   * and optionally moves it to trip history.
   */
  static finishActiveTrip(status: 'ARRIVED' | 'CANCELLED'): void {
    const active = this.getActiveTrip();
    if (active) {
      const finishedTrip: ProtectedTrip = {
        ...active,
        status,
        endedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.addToHistory(finishedTrip);
    }
    try {
      localStorage.removeItem(ACTIVE_TRIP_KEY);
    } catch (e) {
      console.error('[ProtectedTripRepository] Error clearing active trip:', e);
    }
  }

  /**
   * Updates impacts on active trip.
   */
  static updateActiveTripImpacts(impacts: RouteImpact[], newStatus?: ProtectedTripStatus): ProtectedTrip | null {
    const active = this.getActiveTrip();
    if (!active) return null;

    const statusToSet = newStatus || (
      impacts.some(i => i.level === 'critique') ? 'ALERT' :
      impacts.some(i => i.level === 'important' || i.level === 'attention') ? 'WARNING' :
      'PROTECTED'
    );

    const updated: ProtectedTrip = {
      ...active,
      activeImpacts: impacts,
      status: statusToSet,
      updatedAt: new Date().toISOString()
    };

    this.saveActiveTrip(updated);
    return updated;
  }

  /**
   * Gets full trip history.
   */
  static getTripHistory(): ProtectedTrip[] {
    try {
      const raw = localStorage.getItem(HISTORY_TRIP_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as ProtectedTrip[];
    } catch (e) {
      console.error('[ProtectedTripRepository] Error reading trip history:', e);
      return [];
    }
  }

  /**
   * Adds a completed or cancelled trip to history.
   */
  static addToHistory(trip: ProtectedTrip): ProtectedTrip[] {
    try {
      const history = this.getTripHistory();
      const filtered = history.filter(t => t.id !== trip.id);
      const newHistory = [trip, ...filtered].slice(0, 30); // Keep last 30 trips
      localStorage.setItem(HISTORY_TRIP_KEY, JSON.stringify(newHistory));
      return newHistory;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error adding trip to history:', e);
      return [];
    }
  }
}
