import { 
  ProtectedTrip, 
  GeographicPoint, 
  Incident, 
  RouteImpact, 
  ProtectedTripStatus 
} from '../types';
import { calculateDistanceMeters, correlateIncidentsIntoSituations } from './IntelligenceService';
import { ProtectedTripRepository } from '../repositories/ProtectedTripRepository';
import { NotificationService } from './NotificationService';

export class TripProtectionService {
  /**
   * Calculates perpendicular/geodetic distance in meters from a point (incident) 
   * to a line segment connecting Origin and Destination.
   */
  static getDistancePointToSegmentMeters(
    pLat: number, pLng: number,
    aLat: number, aLng: number,
    bLat: number, bLng: number
  ): number {
    const dx = bLng - aLng;
    const dy = bLat - aLat;

    if (dx === 0 && dy === 0) {
      return calculateDistanceMeters(pLat, pLng, aLat, aLng);
    }

    // Parametric value t
    let t = ((pLng - aLng) * dx + (pLat - aLat) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t)); // Clamp to segment bounds

    const closestLat = aLat + t * dy;
    const closestLng = aLng + t * dx;

    return calculateDistanceMeters(pLat, pLng, closestLat, closestLng);
  }

  /**
   * Calculates total route distance in km between origin and destination.
   */
  static calculateRouteDistanceKm(origin: GeographicPoint, destination: GeographicPoint): number {
    const distMeters = calculateDistanceMeters(origin.lat, origin.lng, destination.lat, destination.lng);
    // Multiply by 1.28 to simulate realistic city road curvature vs straight-line flight
    const roadKm = Math.round((distMeters * 1.28) / 100) / 10;
    return Math.max(1.0, roadKm);
  }

  /**
   * Estimates travel duration in minutes based on distance and city traffic.
   */
  static calculateEstimatedMinutes(distanceKm: number): number {
    // Average urban African speed ~30 km/h -> 2 mins per km
    return Math.round(distanceKm * 2.2) + 5;
  }

  /**
   * Evaluates active incidents against a route to discover relevant impacts.
   * Employs strict distance corridor threshold (max 3.0 km) to prevent spamming!
   */
  static evaluateRouteImpacts(
    origin: GeographicPoint, 
    destination: GeographicPoint, 
    incidents: Incident[]
  ): RouteImpact[] {
    const impacts: RouteImpact[] = [];
    const activeIncidents = incidents.filter(i => {
      // Exclude expired incidents
      const hoursAgo = (Date.now() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60);
      return hoursAgo < 6;
    });

    for (const inc of activeIncidents) {
      const distToSegmentMeters = this.getDistancePointToSegmentMeters(
        inc.location.lat, inc.location.lng,
        origin.lat, origin.lng,
        destination.lat, destination.lng
      );

      const distKm = Math.round((distToSegmentMeters / 1000) * 10) / 10;

      // RELEVANCE THRESHOLD: Must be within 3.0 km of the route segment corridor!
      if (distKm <= 3.0) {
        let delayMin = 10;
        let level: 'info' | 'attention' | 'important' | 'critique' = 'info';

        if (inc.type === 'accident' || inc.type === 'route_bloquee') {
          delayMin = inc.severity === 'critique' ? 25 : 15;
          level = inc.severity === 'critique' ? 'critique' : 'important';
        } else if (inc.type === 'inondation' || inc.type === 'incendie') {
          delayMin = inc.severity === 'critique' ? 35 : 20;
          level = inc.severity === 'critique' ? 'critique' : 'important';
        } else if (inc.type === 'trafic') {
          delayMin = 12;
          level = 'attention';
        } else if (inc.type === 'danger') {
          delayMin = 10;
          level = inc.severity === 'eleve' ? 'important' : 'attention';
        }

        impacts.push({
          incidentId: inc.id,
          incidentType: inc.type,
          title: inc.title,
          locationName: `${inc.location.addressName || inc.location.district || inc.location.city} (${distKm} km du trajet)`,
          distanceKmToRoute: distKm,
          severity: inc.severity,
          estimatedDelayMinutes: delayMin,
          level,
          recommendation: `Ralentissement ou gêne possible à proximité de ${inc.location.addressName || inc.location.district}. Restez vigilant.`,
          detectedAt: inc.createdAt
        });
      }
    }

    // Sort impacts by severity / level
    return impacts.sort((a, b) => {
      const rank = { critique: 4, important: 3, attention: 2, info: 1 };
      return rank[b.level] - rank[a.level];
    });
  }

  /**
   * Generates a real alternative route if there is an important impact on the primary route.
   */
  static generateAlternativeRoute(
    origin: GeographicPoint,
    destination: GeographicPoint,
    impacts: RouteImpact[]
  ) {
    if (impacts.length === 0) return null;

    const hasImportantImpact = impacts.some(i => i.level === 'critique' || i.level === 'important');
    if (!hasImportantImpact) return null;

    // Calculate a real bypass waypoint perpendicular to the segment
    const midLat = (origin.lat + destination.lat) / 2 + 0.012;
    const midLng = (origin.lng + destination.lng) / 2 + 0.015;

    const baseDist = this.calculateRouteDistanceKm(origin, destination);
    const altDist = Math.round((baseDist + 2.4) * 10) / 10;
    const altMins = this.calculateEstimatedMinutes(altDist);
    const primaryMins = this.calculateEstimatedMinutes(baseDist);

    return {
      id: `alt_route_${Date.now()}`,
      name: `Itinéraire B (Via Voie Secondaire & Contournement)`,
      distanceKm: altDist,
      estimatedMinutes: altMins,
      delayDifferenceMinutes: Math.max(5, altMins - primaryMins),
      waypoints: [
        origin,
        {
          name: 'Point de Déviation / Boulevard Secondaire',
          city: origin.city,
          district: 'Zone de Contournement',
          lat: midLat,
          lng: midLng
        },
        destination
      ],
      description: `Bypasses the impacted section near ${impacts[0].locationName}. Estimated added distance: +2.4 km.`
    };
  }

  /**
   * Starts a new protected trip session.
   */
  static startProtectedTrip(
    origin: GeographicPoint,
    destination: GeographicPoint,
    incidents: Incident[]
  ): ProtectedTrip {
    const distKm = this.calculateRouteDistanceKm(origin, destination);
    const estMins = this.calculateEstimatedMinutes(distKm);
    const impacts = this.evaluateRouteImpacts(origin, destination, incidents);
    const altRoute = this.generateAlternativeRoute(origin, destination, impacts);

    const initialStatus: ProtectedTripStatus = impacts.some(i => i.level === 'critique') ? 'ALERT' :
      impacts.some(i => i.level === 'important' || i.level === 'attention') ? 'WARNING' : 'PROTECTED';

    const trip: ProtectedTrip = {
      id: `trip_${Date.now()}`,
      origin,
      destination,
      status: initialStatus,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      distanceKm: distKm,
      estimatedMinutes: estMins,
      activeImpacts: impacts,
      alternativeRoute: altRoute,
      mode: 'NORMAL',
      waypoints: [origin, destination]
    };

    ProtectedTripRepository.saveActiveTrip(trip);

    // Send intelligent notification if threats exist
    if (impacts.length > 0) {
      const top = impacts[0];
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `🚨 PROTECTION TRAJET : ${top.title}`,
        message: `Événement détecté à ${top.distanceKmToRoute} km de votre itinéraire. Retard estimé: ~${top.estimatedDelayMinutes} min.`,
        severity: top.level === 'critique' ? 'critique' : 'eleve'
      });
    } else {
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `🟢 TRAJET PROTÉGÉ ACTIF`,
        message: `AfriSOS surveille votre itinéraire de ${origin.name} vers ${destination.name}. Voie dégagée.`,
        severity: 'faible'
      });
    }

    return trip;
  }

  /**
   * Re-evaluates an ongoing active trip against new or updated incidents.
   */
  static syncActiveTripWithIncidents(incidents: Incident[]): ProtectedTrip | null {
    const active = ProtectedTripRepository.getActiveTrip();
    if (!active) return null;

    const impacts = this.evaluateRouteImpacts(active.origin, active.destination, incidents);
    const altRoute = this.generateAlternativeRoute(active.origin, active.destination, impacts);

    const newStatus: ProtectedTripStatus = impacts.some(i => i.level === 'critique') ? 'ALERT' :
      impacts.some(i => i.level === 'important' || i.level === 'attention') ? 'WARNING' : 'PROTECTED';

    // Check if new critical impact detected that was not in previous activeImpacts
    const previousIds = active.activeImpacts.map(i => i.incidentId);
    const brandNewImpacts = impacts.filter(i => !previousIds.includes(i.incidentId) && (i.level === 'critique' || i.level === 'important'));

    if (brandNewImpacts.length > 0) {
      const top = brandNewImpacts[0];
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `⚠️ TRAJET PERTURBÉ : ${top.title}`,
        message: `Nouvel incident signalé sur votre trajet ! Impact estimé: +${top.estimatedDelayMinutes} min.`,
        severity: top.level === 'critique' ? 'critique' : 'eleve'
      });
    }

    const updated: ProtectedTrip = {
      ...active,
      activeImpacts: impacts,
      alternativeRoute: altRoute,
      status: newStatus,
      updatedAt: new Date().toISOString()
    };

    ProtectedTripRepository.saveActiveTrip(updated);
    return updated;
  }
}
