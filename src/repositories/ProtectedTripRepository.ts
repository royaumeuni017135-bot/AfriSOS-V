import { 
  ProtectedTrip, 
  ProtectedTripStatus, 
  RouteImpact, 
  SavedRoute, 
  FavoritePlace,
  TripDecisionAnalysis,
  GeographicPoint
} from '../types';
import { db, auth } from '../config/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  orderBy, 
  limit 
} from 'firebase/firestore';

import { UserRepository } from './UserRepository';

const ACTIVE_TRIP_KEY = 'afrisos_protected_trip_active_v1';
const HISTORY_TRIP_KEY = 'afrisos_protected_trip_history_v1';
const SAVED_ROUTES_KEY = 'afrisos_saved_routes_v1';
const FAVORITE_PLACES_KEY = 'afrisos_favorite_places_v1';
const ANALYTICS_COUNTER_KEY = 'afrisos_mobility_analytics_v1';

function getStoredItem(baseKey: string): string | null {
  try {
    const user = UserRepository.get();
    if (user && user.id && user.id !== 'guest_user_id') {
      const isolatedKey = `${baseKey}_${user.id}`;
      const isolatedData = localStorage.getItem(isolatedKey);
      if (isolatedData !== null) {
        return isolatedData;
      }
      // Migration douce
      const baseData = localStorage.getItem(baseKey);
      if (baseData !== null) {
        localStorage.setItem(isolatedKey, baseData);
        localStorage.removeItem(baseKey);
        return baseData;
      }
    }
  } catch {
    // ignore
  }
  try {
    return localStorage.getItem(baseKey);
  } catch {
    return null;
  }
}

function setStoredItem(baseKey: string, value: string): void {
  try {
    const user = UserRepository.get();
    if (user && user.id && user.id !== 'guest_user_id') {
      localStorage.setItem(`${baseKey}_${user.id}`, value);
      return;
    }
  } catch {
    // ignore
  }
  try {
    localStorage.setItem(baseKey, value);
  } catch {
    // ignore
  }
}

function removeStoredItem(baseKey: string): void {
  try {
    const user = UserRepository.get();
    if (user && user.id && user.id !== 'guest_user_id') {
      localStorage.removeItem(`${baseKey}_${user.id}`);
      return;
    }
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(baseKey);
  } catch {
    // ignore
  }
}

export class ProtectedTripRepository {
  /**
   * Retrieves the current active protected trip if any.
   */
  static getActiveTrip(): ProtectedTrip | null {
    try {
      const raw = getStoredItem(ACTIVE_TRIP_KEY);
      if (!raw) return null;
      const parsed: ProtectedTrip = JSON.parse(raw);
      if (parsed && parsed.status !== 'ARRIVED' && parsed.status !== 'CANCELLED') {
        // Auto-expire trips started over 12 hours ago that were abandoned
        if (parsed.startedAt) {
          const startTime = new Date(parsed.startedAt).getTime();
          const twelveHoursMs = 12 * 60 * 60 * 1000;
          if (!isNaN(startTime) && (Date.now() - startTime > twelveHoursMs)) {
            this.finishActiveTrip('CANCELLED');
            return null;
          }
        }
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
      // Compté une seule fois par trajet (la sauvegarde se répète toutes les 15 s pendant le suivi)
      let isNewTrip = true;
      try {
        const raw = getStoredItem(ACTIVE_TRIP_KEY);
        if (raw) isNewTrip = JSON.parse(raw)?.id !== trip.id;
      } catch { /* trajet précédent illisible : on compte */ }
      const updated = {
        ...trip,
        updatedAt: new Date().toISOString(),
        offlineSyncedAt: new Date().toISOString()
      };
      setStoredItem(ACTIVE_TRIP_KEY, JSON.stringify(updated));
      if (isNewTrip) this.incrementMobilityAnalytics(trip);
    } catch (e) {
      console.error('[ProtectedTripRepository] Error saving active trip:', e);
    }
  }

  /**
   * Clears the active protected trip (e.g., when completed or cancelled)
   * and moves it to trip history.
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
      removeStoredItem(ACTIVE_TRIP_KEY);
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
   * Gets full trip history (local storage).
   */
  static getTripHistory(): ProtectedTrip[] {
    try {
      const raw = getStoredItem(HISTORY_TRIP_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw) as ProtectedTrip[];
      if (!Array.isArray(list)) return [];
      return list.filter(t => t && typeof t === 'object' && t.id);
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
      const newHistory = [trip, ...filtered].slice(0, 30);
      setStoredItem(HISTORY_TRIP_KEY, JSON.stringify(newHistory));
      return newHistory;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error adding trip to history:', e);
      return [];
    }
  }

  // ==========================================
  // SAVED ROUTES (FAVORIS DE TRAJET)
  // ==========================================

  static getSavedRoutes(): SavedRoute[] {
    try {
      const raw = getStoredItem(SAVED_ROUTES_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw) as SavedRoute[];
      if (!Array.isArray(list)) return [];
      return list.filter(r => r && typeof r === 'object' && r.id);
    } catch (e) {
      console.error('[ProtectedTripRepository] Error reading saved routes:', e);
      return [];
    }
  }

  static async saveRoute(route: SavedRoute, userId?: string): Promise<SavedRoute[]> {
    try {
      const routes = this.getSavedRoutes();
      const filtered = routes.filter(r => r.id !== route.id);
      const updated = [route, ...filtered];
      setStoredItem(SAVED_ROUTES_KEY, JSON.stringify(updated));

      // Sync with Firestore if authenticated
      if (userId && db) {
        try {
          const docRef = doc(db, `users/${userId}/savedRoutes/${route.id}`);
          await setDoc(docRef, route);
        } catch (err) {
          console.warn('[ProtectedTripRepository] Firestore savedRoute sync failed (offline or guest):', err);
        }
      }

      return updated;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error saving route:', e);
      return [];
    }
  }

  static async deleteSavedRoute(routeId: string, userId?: string): Promise<SavedRoute[]> {
    try {
      const routes = this.getSavedRoutes();
      const updated = routes.filter(r => r.id !== routeId);
      setStoredItem(SAVED_ROUTES_KEY, JSON.stringify(updated));

      if (userId && db) {
        try {
          const docRef = doc(db, `users/${userId}/savedRoutes/${routeId}`);
          await deleteDoc(docRef);
        } catch (err) {
          console.warn('[ProtectedTripRepository] Firestore savedRoute delete failed:', err);
        }
      }

      return updated;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error deleting saved route:', e);
      return [];
    }
  }

  // ==========================================
  // FAVORITE PLACES (LIEUX FAVORIS : MAISON, TRAVAIL, ÉCOLE, AUTRE)
  // ==========================================

  private static resolveEffectiveUserId(userId?: string): string | undefined {
    if (userId && userId !== 'guest_user_id') return userId;
    const authUid = auth?.currentUser?.uid;
    if (authUid) return authUid;
    try {
      const u = UserRepository.get();
      if (u?.id && u.id !== 'guest_user_id') return u.id;
    } catch {
      // ignore
    }
    return undefined;
  }

  private static normalizePlace(fav: any, fallbackUserId?: string): FavoritePlace {
    const fallbackName = fav.customName || fav.address || fav.label || 'Lieu surveillé';
    const resolvedLat = typeof fav.lat === 'number'
      ? fav.lat
      : (typeof fav.point?.lat === 'number' ? fav.point.lat : 5.3484);
    const resolvedLng = typeof fav.lng === 'number'
      ? fav.lng
      : (typeof fav.point?.lng === 'number' ? fav.point.lng : -4.0305);
    const resolvedCity = fav.city || fav.point?.city || 'Abidjan';
    const resolvedDistrict = fav.point?.district || fav.address?.split(',')?.[0]?.trim() || 'Centre';
    const resolvedRadiusKm = typeof fav.alertRadiusKm === 'number' && fav.alertRadiusKm > 0
      ? fav.alertRadiusKm
      : 2;

    const point: GeographicPoint = fav.point && fav.point.name ? {
      ...fav.point,
      lat: resolvedLat,
      lng: resolvedLng,
      city: fav.point.city || resolvedCity,
      district: fav.point.district || resolvedDistrict
    } : {
      name: fallbackName,
      lat: resolvedLat,
      lng: resolvedLng,
      city: resolvedCity,
      district: resolvedDistrict
    };

    const normalized: FavoritePlace = {
      ...fav,
      id: String(fav.id),
      userId: fav.userId || fallbackUserId,
      label: fav.label || 'Autre',
      customName: fav.customName || fallbackName,
      address: fav.address || `${resolvedDistrict}, ${resolvedCity}`,
      lat: resolvedLat,
      lng: resolvedLng,
      city: resolvedCity,
      alertRadiusKm: resolvedRadiusKm,
      active: fav.active !== false,
      point,
      createdAt: fav.createdAt || new Date().toISOString(),
      updatedAt: fav.updatedAt || new Date().toISOString()
    };

    return normalized;
  }

  /** Anciens lieux créés automatiquement par l'application (Domicile Cocody / Bureau Plateau) : plus jamais proposés ni surveillés. */
  private static isLegacyDefaultPlace(p: any): boolean {
    if (!p) return false;
    return (
      (p.id === 'fav_home' && p.label === 'Domicile (Cocody)') ||
      (p.id === 'fav_work' && p.label === 'Bureau (Plateau)')
    );
  }

  static getFavoritePlaces(): FavoritePlace[] {
    try {
      const raw = getStoredItem(FAVORITE_PLACES_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      const effectiveUid = this.resolveEffectiveUserId();
      return list
        .filter((f): f is FavoritePlace => Boolean(f && typeof f === 'object' && f.id) && !this.isLegacyDefaultPlace(f))
        .map(fav => this.normalizePlace(fav, effectiveUid));
    } catch (e) {
      console.error('[ProtectedTripRepository] Error reading favorite places:', e);
      return [];
    }
  }

  static async syncFavoritePlacesFromFirestore(userId?: string): Promise<FavoritePlace[]> {
    const effectiveUid = this.resolveEffectiveUserId(userId);
    const localPlaces = this.getFavoritePlaces();
    if (!effectiveUid || !db) return localPlaces;

    try {
      const colRef = collection(db, `users/${effectiveUid}/favoritePlaces`);
      const snap = await getDocs(colRef);
      const remotePlaces: FavoritePlace[] = [];
      const legacyRemoteIds: string[] = [];
      snap.forEach(docSnap => {
        const data = docSnap.data();
        if (this.isLegacyDefaultPlace({ ...data, id: data?.id || docSnap.id })) {
          legacyRemoteIds.push(docSnap.id);
          return;
        }
        if (data && (data.id || docSnap.id)) {
          remotePlaces.push(this.normalizePlace({ ...data, id: data.id || docSnap.id }, effectiveUid));
        }
      });

      // Nettoyage : suppression côté serveur des anciens lieux par défaut (sinon ils continuent d'envoyer des alertes)
      for (const legacyId of legacyRemoteIds) {
        try { await deleteDoc(doc(db, `users/${effectiveUid}/favoritePlaces/${legacyId}`)); } catch { /* ignore */ }
      }

      // Merge remote and local places (remote takes precedence on conflict, local unsynced places are pushed to Firestore)
      const mergedMap = new Map<string, FavoritePlace>();
      localPlaces.forEach(p => mergedMap.set(p.id, p));
      remotePlaces.forEach(p => mergedMap.set(p.id, p));

      const merged = Array.from(mergedMap.values());
      setStoredItem(FAVORITE_PLACES_KEY, JSON.stringify(merged));

      // Push any local-only places to Firestore so server geofencing can monitor them
      const remoteIds = new Set(remotePlaces.map(r => r.id));
      for (const localPlace of localPlaces) {
        if (!remoteIds.has(localPlace.id)) {
          try {
            const docRef = doc(db, `users/${effectiveUid}/favoritePlaces/${localPlace.id}`);
            const cleanDoc = JSON.parse(JSON.stringify(this.normalizePlace(localPlace, effectiveUid)));
            await setDoc(docRef, cleanDoc, { merge: true });
          } catch {
            // ignore offline error
          }
        }
      }

      return merged;
    } catch (err) {
      console.warn('[ProtectedTripRepository] Firestore favoritePlaces fetch failed:', err);
      return localPlaces;
    }
  }

  static async saveFavoritePlace(fav: FavoritePlace, userId?: string): Promise<FavoritePlace[]> {
    try {
      const effectiveUid = this.resolveEffectiveUserId(userId || fav.userId);
      const normalizedFav = this.normalizePlace(fav, effectiveUid);

      const favorites = this.getFavoritePlaces();
      const filtered = favorites.filter(f => f.id !== normalizedFav.id);
      const updated = [normalizedFav, ...filtered];
      setStoredItem(FAVORITE_PLACES_KEY, JSON.stringify(updated));

      if (effectiveUid && db) {
        try {
          const docRef = doc(db, `users/${effectiveUid}/favoritePlaces/${normalizedFav.id}`);
          const cleanDoc = JSON.parse(JSON.stringify(normalizedFav));
          await setDoc(docRef, cleanDoc, { merge: true });
        } catch (err) {
          console.warn('[ProtectedTripRepository] Firestore favoritePlace sync failed:', err);
        }
      }

      return updated;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error saving favorite place:', e);
      return [];
    }
  }

  static async deleteFavoritePlace(favId: string, userId?: string): Promise<FavoritePlace[]> {
    try {
      const effectiveUid = this.resolveEffectiveUserId(userId);
      const favorites = this.getFavoritePlaces();
      const updated = favorites.filter(f => f.id !== favId);
      setStoredItem(FAVORITE_PLACES_KEY, JSON.stringify(updated));

      if (effectiveUid && db) {
        try {
          const docRef = doc(db, `users/${effectiveUid}/favoritePlaces/${favId}`);
          await deleteDoc(docRef);
        } catch (err) {
          console.warn('[ProtectedTripRepository] Firestore favoritePlace delete failed:', err);
        }
      }

      return updated;
    } catch (e) {
      console.error('[ProtectedTripRepository] Error deleting favorite place:', e);
      return [];
    }
  }

  // ==========================================
  // FOUNDER MOBILITY METRICS (ANONYMIZED AGGREGATE)
  // ==========================================

  private static incrementMobilityAnalytics(trip: ProtectedTrip) {
    try {
      const raw = getStoredItem(ANALYTICS_COUNTER_KEY);
      let data = raw ? JSON.parse(raw) : {
        totalAnalyzed: 0,
        cityCounts: {} as Record<string, number>,
        disruptedCount: 0,
        calmCount: 0,
        criticalCount: 0,
        lastTripTime: new Date().toISOString()
      };

      data.totalAnalyzed += 1;
      const city = trip.origin.city || 'Non spécifié';
      data.cityCounts[city] = (data.cityCounts[city] || 0) + 1;

      if (trip.decisionState === 'CRITIQUE') data.criticalCount += 1;
      else if (trip.decisionState === 'PERTURBE' || trip.decisionState === 'FORTEMENT_PERTURBE') data.disruptedCount += 1;
      else data.calmCount += 1;

      data.lastTripTime = new Date().toISOString();
      setStoredItem(ANALYTICS_COUNTER_KEY, JSON.stringify(data));
    } catch (e) {
      // Non-blocking
    }
  }

  static getMobilityAnalytics() {
    try {
      const raw = getStoredItem(ANALYTICS_COUNTER_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }
}
