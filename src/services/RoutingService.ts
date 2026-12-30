import { GeographicPoint, RouteAlternative, TripDecisionState } from '../types';
import { calculateDistanceMeters } from './IntelligenceService';

export interface RouteGeometryResult {
  status: 'REAL_ROUTING' | 'CORRIDOR_FALLBACK' | 'UNAVAILABLE';
  distanceKm: number;
  estimatedMinutes: number;
  geometry: [number, number][]; // [lat, lng] array
  alternatives: {
    id: string;
    name: string;
    distanceKm: number;
    estimatedMinutes: number;
    geometry: [number, number][];
    waypoints: GeographicPoint[];
    description: string;
  }[];
  isLiveRoadNetwork: boolean;
  notes?: string;
}

const routeCache = new Map<string, { at: number; value: RouteGeometryResult }>();

export class RoutingService {
  /**
   * Attempts to calculate real road routing using OpenStreetMap OSRM public API.
   * If unavailable, returns direct corridor geometry with explicit CORRIDOR_FALLBACK status.
   */
  static async calculateRoute(
    origin: GeographicPoint,
    destination: GeographicPoint
  ): Promise<RouteGeometryResult> {
    const directDistanceMeters = calculateDistanceMeters(origin.lat, origin.lng, destination.lat, destination.lng);
    const directKm = Math.round((directDistanceMeters / 1000) * 10) / 10;

    // Check if network is online
    if (!navigator.onLine) {
      return this.generateCorridorFallback(origin, destination, directKm, 'Mode hors-ligne : corridor direct actif');
    }

    // Mémoire des itinéraires récents (5 min) : moins d'appels au service public gratuit OSRM.
    const cacheOn = !((import.meta as any).env?.MODE === 'test');
    const cacheKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}>${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
    if (cacheOn) {
      const hit = routeCache.get(cacheKey);
      if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.value;
    }

    try {
      // Deux services gratuits, essayés l'un après l'autre (réseau mobile lent : 9 s chacun).
      const coordsPath = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=true`;
      const urls = [
        `https://router.project-osrm.org/route/v1/driving/${coordsPath}`,
        `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coordsPath}`,
      ];
      let response: Response | null = null;
      for (const url of urls) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 9000);
        try {
          const r = await fetch(url, { signal: controller.signal });
          if (r.ok) { response = r; break; }
        } catch { /* on essaie le service suivant */ } finally { clearTimeout(timeoutId); }
      }

      if (!response) {
        return this.generateCorridorFallback(origin, destination, directKm, 'Service de routage externe temporairement injoignable');
      }

      const data = await response.json();
      if (!data.routes || data.routes.length === 0) {
        return this.generateCorridorFallback(origin, destination, directKm, "Aucun itinéraire routier trouvé par le moteur de carte");
      }

      const primary = data.routes[0];
      // OSRM returns GeoJSON coordinates as [lng, lat]
      const primaryCoordinates: [number, number][] = primary.geometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]]);
      const roadDistKm = Math.round((primary.distance / 1000) * 10) / 10;
      const roadMins = Math.round(primary.duration / 60) || Math.round(roadDistKm * 2.2) + 4;

      const alternativesList: RouteGeometryResult['alternatives'] = [];

      // If OSRM returned secondary routes
      if (data.routes.length > 1) {
        for (let i = 1; i < data.routes.length; i++) {
          const alt = data.routes[i];
          const altCoords: [number, number][] = alt.geometry.coordinates.map((coord: [number, number]) => [coord[1], coord[0]]);
          const altDistKm = Math.round((alt.distance / 1000) * 10) / 10;
          const altMins = Math.round(alt.duration / 60) || Math.round(altDistKm * 2.2) + 5;
          alternativesList.push({
            id: `alt_osrm_${i}`,
            name: `Itinéraire ${String.fromCharCode(65 + i)} (Axe Alternatif)`,
            distanceKm: altDistKm,
            estimatedMinutes: altMins,
            geometry: altCoords,
            waypoints: [origin, destination],
            description: `Axe secondaire identifié via le réseau routier OpenStreetMap (+${Math.max(0, altMins - roadMins)} min).`
          });
        }
      }

      const realResult: RouteGeometryResult = {
        status: 'REAL_ROUTING',
        distanceKm: roadDistKm,
        estimatedMinutes: roadMins,
        geometry: primaryCoordinates,
        alternatives: alternativesList,
        isLiveRoadNetwork: true,
        notes: 'Itinéraire calculé via réseau routier réel'
      };
      if (cacheOn) {
        if (routeCache.size > 40) routeCache.clear();
        routeCache.set(cacheKey, { at: Date.now(), value: realResult });
      }
      return realResult;
    } catch (e) {
      console.warn('[RoutingService] OSRM query failed or timed out, using corridor fallback:', e);
      return this.generateCorridorFallback(origin, destination, directKm, "Calcul d'itinéraire indisponible pour le moment (mode corridor actif)");
    }
  }

  /**
   * Generates a realistic straight corridor line segment between origin and destination with intermediate sample points.
   */
  private static generateCorridorFallback(
    origin: GeographicPoint,
    destination: GeographicPoint,
    directKm: number,
    reason: string
  ): RouteGeometryResult {
    // 5-point interpolated corridor line
    const points: [number, number][] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      const lat = origin.lat + (destination.lat - origin.lat) * ratio;
      const lng = origin.lng + (destination.lng - origin.lng) * ratio;
      points.push([lat, lng]);
    }

    const roadEstimatedKm = Math.max(1.0, Math.round((directKm * 1.25) * 10) / 10);
    const estimatedMinutes = Math.round(roadEstimatedKm * 2.3) + 4;

    return {
      status: 'CORRIDOR_FALLBACK',
      distanceKm: roadEstimatedKm,
      estimatedMinutes,
      geometry: points,
      alternatives: [],
      isLiveRoadNetwork: false,
      notes: reason
    };
  }
}
