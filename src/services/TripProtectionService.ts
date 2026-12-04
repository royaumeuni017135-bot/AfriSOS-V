import { 
  ProtectedTrip, 
  GeographicPoint, 
  Incident, 
  RouteImpact, 
  ProtectedTripStatus,
  TripDecisionAnalysis 
} from '../types';
import { calculateDistanceMeters } from './IntelligenceService';
import { TripDecisionService } from './TripDecisionService';
import { ProtectedTripRepository } from '../repositories/ProtectedTripRepository';
import { NotificationService } from './NotificationService';

export class TripProtectionService {
  /**
   * Calculates perpendicular distance from a point to a segment.
   */
  static getDistancePointToSegmentMeters(
    pLat: number, pLng: number,
    aLat: number, aLng: number,
    bLat: number, bLng: number
  ): number {
    return TripDecisionService.getDistancePointToSegmentMeters(pLat, pLng, aLat, aLng, bLat, bLng);
  }

  /**
   * Evaluates route impacts for backward compatibility.
   */
  static evaluateRouteImpacts(
    origin: GeographicPoint, 
    destination: GeographicPoint, 
    incidents: Incident[]
  ): RouteImpact[] {
    const impacts: RouteImpact[] = [];
    const activeIncidents = incidents.filter(i => {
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

      if (distKm <= 2.5) {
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

    return impacts.sort((a, b) => {
      const rank = { critique: 4, important: 3, attention: 2, info: 1 };
      return rank[b.level] - rank[a.level];
    });
  }

  /**
   * Starts an active protected trip session with full B6 decision intelligence.
   */
  static async startProtectedTrip(
    origin: GeographicPoint,
    destination: GeographicPoint,
    incidents: Incident[],
    corridorRadiusKm: number = 1.5,
    followedAlternativeId: string | null = null
  ): Promise<ProtectedTrip> {
    const analysis = await TripDecisionService.analyzeTrip(origin, destination, incidents, corridorRadiusKm);
    const followed = followedAlternativeId ? analysis.alternatives.find(a => a.id === followedAlternativeId) || null : null;
    
    const impacts = this.evaluateRouteImpacts(origin, destination, incidents);

    const initialStatus: ProtectedTripStatus = 
      analysis.state === 'CRITIQUE' ? 'ALERT' :
      analysis.state === 'FORTEMENT_PERTURBE' || analysis.state === 'PERTURBE' ? 'WARNING' : 'PROTECTED';

    const trip: ProtectedTrip = {
      id: `trip_${Date.now()}`,
      origin,
      destination,
      status: initialStatus,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      distanceKm: followed ? followed.distanceKm : analysis.distanceKm,
      estimatedMinutes: followed ? followed.estimatedMinutes : analysis.estimatedMinutes,
      activeImpacts: impacts,
      corridorRadiusKm,
      routeIndex: followed ? followed.routeIndex : analysis.routeIndex,
      confidenceScore: analysis.confidenceScore,
      decisionState: followed ? followed.state : analysis.state,
      followedAlternativeId: followed ? followed.id : null,
      followedAlternativeName: followed ? followed.name : null,
      analysis,
      alternativeRoute: analysis.alternatives.length > 0 ? {
        id: analysis.alternatives[0].id,
        name: analysis.alternatives[0].name,
        distanceKm: analysis.alternatives[0].distanceKm,
        estimatedMinutes: analysis.alternatives[0].estimatedMinutes,
        delayDifferenceMinutes: analysis.alternatives[0].delayDifferenceMinutes,
        waypoints: analysis.alternatives[0].waypoints,
        description: analysis.alternatives[0].description
      } : null,
      mode: 'NORMAL',
      waypoints: [origin, destination]
    };

    ProtectedTripRepository.saveActiveTrip(trip);

    // Send intelligent notification using B5 Alerts
    if (analysis.situationsOnRoute.length > 0 || analysis.situationsInCorridor.length > 0) {
      const top = analysis.situationsOnRoute[0] || analysis.situationsInCorridor[0];
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `🚨 ANALYSE TRAJET : ${top.title}`,
        message: `${top.distanceFormatted}. Indice AfriSOS: ${analysis.routeIndex}/100. Restez prudent.`,
        severity: top.level === 'critique' ? 'critique' : 'eleve'
      });
    } else {
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `🟢 TRAJET EN COURS`,
        message: `AfriSOS surveille votre itinéraire (${origin.name} → ${destination.name}). Indice: ${analysis.routeIndex}/100.`,
        severity: 'faible'
      });
    }

    return trip;
  }

  /**
   * Re-evaluates an active ongoing trip when incidents change or as position moves.
   */
  static async syncActiveTripWithIncidents(incidents: Incident[]): Promise<ProtectedTrip | null> {
    const active = ProtectedTripRepository.getActiveTrip();
    if (!active) return null;

    const analysis = await TripDecisionService.analyzeTrip(
      active.origin, 
      active.destination, 
      incidents, 
      active.corridorRadiusKm || 1.5
    );

    const impacts = this.evaluateRouteImpacts(active.origin, active.destination, incidents);

    // Si la personne suit une alternative, c'est elle qui est évaluée (pas l'itinéraire initial).
    const followed = active.followedAlternativeId ? analysis.alternatives.find(a => a.id === active.followedAlternativeId) || null : null;
    const effState = followed ? followed.state : analysis.state;
    const newStatus: ProtectedTripStatus = 
      effState === 'CRITIQUE' ? 'ALERT' :
      effState === 'FORTEMENT_PERTURBE' || effState === 'PERTURBE' ? 'WARNING' : 'PROTECTED';

    // Detect new critical impact on the active route
    const previousIds = active.activeImpacts.map(i => i.incidentId);
    const newCriticals = analysis.situationsOnRoute.filter(s => 
      s.incidentId && !previousIds.includes(s.incidentId) && (s.severity === 'critique' || s.severity === 'eleve')
    );

    if (newCriticals.length > 0) {
      const top = newCriticals[0];
      NotificationService.dispatchNotification({
        type: 'alert',
        title: `⚠️ NOUVELLE ALERTE SUR VOTRE TRAJET : ${top.title}`,
        message: `Événement détecté à ${top.distanceFormatted}. Indice réévalué à ${analysis.routeIndex}/100.`,
        severity: top.level === 'critique' ? 'critique' : 'eleve'
      });
    }

    const updated: ProtectedTrip = {
      ...active,
      activeImpacts: impacts,
      routeIndex: followed ? followed.routeIndex : analysis.routeIndex,
      confidenceScore: analysis.confidenceScore,
      decisionState: followed ? followed.state : analysis.state,
      analysis,
      status: newStatus,
      updatedAt: new Date().toISOString()
    };

    ProtectedTripRepository.saveActiveTrip(updated);
    return updated;
  }
}
