import { 
  GeographicPoint, 
  Incident, 
  TripDecisionAnalysis, 
  TripDecisionState, 
  RouteSituationImpact, 
  WatchZone, 
  RouteAlternative,
  IncidentType
} from '../types';
import { calculateDistanceMeters, correlateIncidentsIntoSituations } from './IntelligenceService';
import { RoutingService } from './RoutingService';

export class TripDecisionService {
  /**
   * Calculates minimum perpendicular distance from a point to a line segment.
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

    let t = ((pLng - aLng) * dx + (pLat - aLat) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t)); // Clamp to segment

    const closestLat = aLat + t * dy;
    const closestLng = aLng + t * dx;

    return calculateDistanceMeters(pLat, pLng, closestLat, closestLng);
  }

  /**
   * Calculates minimum distance in meters from a point to a full polyline path.
   */
  static getDistancePointToPolylineMeters(
    pLat: number, 
    pLng: number, 
    polyline: [number, number][]
  ): number {
    if (!polyline || polyline.length === 0) return 999999;
    if (polyline.length === 1) {
      return calculateDistanceMeters(pLat, pLng, polyline[0][0], polyline[0][1]);
    }

    let minDistance = Infinity;
    for (let i = 0; i < polyline.length - 1; i++) {
      const segDist = this.getDistancePointToSegmentMeters(
        pLat, pLng,
        polyline[i][0], polyline[i][1],
        polyline[i + 1][0], polyline[i + 1][1]
      );
      if (segDist < minDistance) {
        minDistance = segDist;
      }
    }
    return minDistance;
  }

  /**
   * Performs full AfriSOS Trajet & Décision B6 Analysis.
   */
  static async analyzeTrip(
    origin: GeographicPoint,
    destination: GeographicPoint,
    incidents: Incident[],
    corridorRadiusKm: number = 1.5
  ): Promise<TripDecisionAnalysis> {
    // 1. Calculate road route via real routing or corridor fallback
    const routingResult = await RoutingService.calculateRoute(origin, destination);
    const geometry = routingResult.geometry;

    // 2. Correlate raw incidents into structured situations using B4 engine
    const allSituations = correlateIncidentsIntoSituations(incidents);

    // 3. Filter active incidents & situations within corridor
    const corridorMeters = corridorRadiusKm * 1000;
    const situationsImpacts: RouteSituationImpact[] = [];
    const watchZonesMap = new Map<string, WatchZone>();

    // Process correlated situations
    for (const sit of allSituations) {
      const lat = sit.center.lat;
      const lng = sit.center.lng;
      const distMeters = this.getDistancePointToPolylineMeters(lat, lng, geometry);
      
      if (distMeters <= corridorMeters) {
        const isOnDirectRoute = distMeters <= 350; // within 350m is on direct path
        const distKm = Math.round((distMeters / 1000) * 10) / 10;
        const distFormatted = isOnDirectRoute 
          ? 'Directement sur votre itinéraire' 
          : `À environ ${distMeters < 1000 ? Math.round(distMeters) + ' m' : distKm + ' km'} du trajet`;

        let delayMin = 10;
        let level: 'info' | 'attention' | 'important' | 'critique' = 'info';

        if (sit.severity === 'critique') {
          delayMin = 25;
          level = 'critique';
        } else if (sit.severity === 'eleve') {
          delayMin = 15;
          level = 'important';
        } else if (sit.severity === 'modere') {
          delayMin = 10;
          level = 'attention';
        }

        const validStatus: 'UNKNOWN' | 'ACTIVE' | 'RESOLVED' | 'DETECTED' | 'CONFIRMING' = 
          (sit.status === 'ACTIVE' || sit.status === 'RESOLVED' || sit.status === 'DETECTED' || sit.status === 'CONFIRMING')
            ? sit.status
            : 'UNKNOWN';

        const impact: RouteSituationImpact = {
          id: sit.id,
          situationId: sit.id,
          type: sit.type,
          title: sit.title,
          locationName: `${sit.title} (${distFormatted})`,
          distanceMetersToRoute: Math.round(distMeters),
          distanceFormatted: distFormatted,
          severity: sit.severity,
          status: validStatus,
          confidenceScore: sit.confidenceScore,
          estimatedDelayMinutes: delayMin,
          level,
          recommendation: sit.recommendation || `Ralentissement ou vigilance recommandée à proximité.`,
          detectedAt: sit.firstSeenAt,
          lastUpdatedAt: sit.updatedAt,
          lat: lat,
          lng: lng,
          isOnDirectRoute
        };

        situationsImpacts.push(impact);

        // Add to watch zones
        const zoneName = sit.title.split('-')[0].trim() || `Zone ${sit.type}`;
        if (!watchZonesMap.has(zoneName)) {
          const distFromOrig = Math.round((calculateDistanceMeters(origin.lat, origin.lng, lat, lng) / 1000) * 10) / 10;
          watchZonesMap.set(zoneName, {
            name: zoneName,
            district: sit.center.district || origin.city,
            issue: `${sit.type.toUpperCase()} (${sit.severity})`,
            severity: sit.severity,
            distanceKmFromOrigin: distFromOrig
          });
        }
      }
    }

    // Also check any orphan raw incidents not yet grouped into multi-incident situations
    const groupedIncidentIds = new Set(allSituations.flatMap(s => s.incidentIds));
    const activeRawIncidents = incidents.filter(i => {
      const hoursAgo = (Date.now() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60);
      return hoursAgo < 6 && !groupedIncidentIds.has(i.id);
    });

    for (const inc of activeRawIncidents) {
      const distMeters = this.getDistancePointToPolylineMeters(inc.location.lat, inc.location.lng, geometry);
      if (distMeters <= corridorMeters) {
        const isOnDirectRoute = distMeters <= 350;
        const distKm = Math.round((distMeters / 1000) * 10) / 10;
        const distFormatted = isOnDirectRoute 
          ? 'Directement sur votre itinéraire' 
          : `À environ ${distMeters < 1000 ? Math.round(distMeters) + ' m' : distKm + ' km'} du trajet`;

        let delayMin = inc.severity === 'critique' ? 20 : (inc.severity === 'eleve' ? 12 : 6);
        let level: 'info' | 'attention' | 'important' | 'critique' = 
          inc.severity === 'critique' ? 'critique' : (inc.severity === 'eleve' ? 'important' : 'attention');

        situationsImpacts.push({
          id: inc.id,
          incidentId: inc.id,
          type: inc.type,
          title: inc.title,
          locationName: `${inc.location.addressName || inc.location.district || inc.location.city} (${distFormatted})`,
          distanceMetersToRoute: Math.round(distMeters),
          distanceFormatted: distFormatted,
          severity: inc.severity,
          status: 'ACTIVE',
          confidenceScore: inc.confidenceStatus === 'confirme' ? 88 : (inc.confidenceStatus === 'en_verification' ? 62 : 40),
          estimatedDelayMinutes: delayMin,
          level,
          recommendation: inc.description || `Signalement communautaire dans le corridor.`,
          detectedAt: inc.createdAt,
          lastUpdatedAt: inc.updatedAt || inc.createdAt,
          lat: inc.location.lat,
          lng: inc.location.lng,
          isOnDirectRoute
        });
      }
    }

    // Separate direct route vs corridor
    const situationsOnRoute = situationsImpacts.filter(s => s.isOnDirectRoute);
    const situationsInCorridor = situationsImpacts.filter(s => !s.isOnDirectRoute);

    // 4. Data Sufficiency Assessment
    const totalZoneIncidents = incidents.filter(i => {
      const d = calculateDistanceMeters(origin.lat, origin.lng, i.location.lat, i.location.lng);
      return d < 25000; // within 25km of city
    });

    const hasInsufficientData = totalZoneIncidents.length === 0 && situationsImpacts.length === 0;

    // 5. Score Calculation (Indice AfriSOS du trajet 0 - 100) & Confiance
    let baseScore = 95; // Never claim 100% absolute safety
    let totalConfidence = 85;

    if (hasInsufficientData) {
      baseScore = 75; // Neutral indicator
      totalConfidence = 25; // Explicitly LOW confidence
    } else {
      // Calculate deductions based on actual impacts
      for (const impact of situationsImpacts) {
        let penalty = 5;
        if (impact.severity === 'critique') penalty = 35;
        else if (impact.severity === 'eleve') penalty = 20;
        else if (impact.severity === 'modere') penalty = 10;

        // Multiplier by proximity
        if (impact.isOnDirectRoute) penalty *= 1.25;
        
        // Multiplier by confidence of the report
        penalty *= (impact.confidenceScore / 100);

        baseScore -= penalty;
      }

      baseScore = Math.max(12, Math.min(95, Math.round(baseScore)));

      // Calculate confidence score from reports quality and source density
      if (situationsImpacts.length > 0) {
        const avgImpactConf = situationsImpacts.reduce((acc, i) => acc + i.confidenceScore, 0) / situationsImpacts.length;
        totalConfidence = Math.round(avgImpactConf);
      } else {
        totalConfidence = 80;
      }
    }

    // 6. Determine Trip Decision State
    let state: TripDecisionState = 'CALME';
    let stateLabel = 'CALME';
    let stateDescription = 'Aucune situation importante récemment signalée sur votre trajet.';
    let recommendation = 'Trajet actuellement relativement calme selon les informations AfriSOS disponibles. Restez attentif.';

    if (hasInsufficientData) {
      state = 'INFORMATION_INSUFFISANTE';
      stateLabel = 'INFORMATIONS INSUFFISANTES';
      stateDescription = "Nous n'avons actuellement pas assez de données récentes pour évaluer cette zone.";
      recommendation = "Les informations disponibles sont insuffisantes pour évaluer correctement ce trajet. Faites preuve de prudence habituelle.";
    } else if (situationsImpacts.some(s => s.severity === 'critique') || baseScore < 35) {
      state = 'CRITIQUE';
      stateLabel = 'CRITIQUE';
      stateDescription = 'Danger immédiat ou perturbation majeure détectée sur cet axe.';
      recommendation = 'Plusieurs situations importantes ou critiques sont détectées sur ce trajet. Envisagez une déviation si possible.';
    } else if (situationsImpacts.length >= 2 || baseScore < 60) {
      state = 'FORTEMENT_PERTURBE';
      stateLabel = 'FORTEMENT PERTURBÉ';
      stateDescription = `${situationsImpacts.length} situations actives détectées sur ou à proximité de votre itinéraire.`;
      recommendation = 'Prudence : plusieurs perturbations actives se trouvent à proximité de votre itinéraire.';
    } else if (situationsImpacts.length === 1 || baseScore < 85) {
      state = 'PERTURBE';
      stateLabel = 'PERTURBÉ';
      stateDescription = '1 situation active détectée à proximité de votre itinéraire.';
      recommendation = 'Prudence : une situation active se trouve à proximité de votre itinéraire.';
    }

    // 7. Alternatives Analysis
    const alternativesList: RouteAlternative[] = [];

    // Analyze OSRM alternatives or calculate secondary bypass
    if (routingResult.alternatives && routingResult.alternatives.length > 0) {
      for (const alt of routingResult.alternatives) {
        const altDist = alt.distanceKm;
        const altMins = alt.estimatedMinutes;
        
        // Evaluate impacts on alternative route
        const altImpacts = allSituations.filter(s => {
          const d = this.getDistancePointToPolylineMeters(s.center.lat, s.center.lng, alt.geometry);
          return d <= corridorMeters;
        });

        let altScore = 93;
        for (const imp of altImpacts) {
          altScore -= imp.severity === 'critique' ? 30 : (imp.severity === 'eleve' ? 18 : 8);
        }
        altScore = Math.max(15, Math.min(95, Math.round(altScore)));

        const altState: TripDecisionState = altImpacts.some(s => s.severity === 'critique') ? 'CRITIQUE' :
          altImpacts.length >= 2 ? 'FORTEMENT_PERTURBE' : (altImpacts.length === 1 ? 'PERTURBE' : 'CALME');

        alternativesList.push({
          id: alt.id,
          name: alt.name,
          distanceKm: altDist,
          estimatedMinutes: altMins,
          delayDifferenceMinutes: Math.max(0, altMins - routingResult.estimatedMinutes),
          routeIndex: altScore,
          confidenceScore: totalConfidence,
          state: altState,
          impactsCount: altImpacts.length,
          geometry: alt.geometry,
          waypoints: alt.waypoints,
          description: alt.description
        });
      }
    } else if (situationsImpacts.length > 0 && (state === 'CRITIQUE' || state === 'FORTEMENT_PERTURBE')) {
      // Calculate a geometric bypass alternative if primary has critical issues
      const midLat = (origin.lat + destination.lat) / 2 + 0.015;
      const midLng = (origin.lng + destination.lng) / 2 + 0.018;
      const altDistKm = Math.round((routingResult.distanceKm + 2.2) * 10) / 10;
      const altMins = Math.round(altDistKm * 2.2) + 5;

      const altGeometry: [number, number][] = [
        [origin.lat, origin.lng],
        [midLat, midLng],
        [destination.lat, destination.lng]
      ];

      alternativesList.push({
        id: 'alt_bypass_1',
        name: 'Itinéraire B (Voie de Contournement)',
        distanceKm: altDistKm,
        estimatedMinutes: altMins,
        delayDifferenceMinutes: Math.max(4, altMins - routingResult.estimatedMinutes),
        routeIndex: Math.min(92, baseScore + 25),
        confidenceScore: 78,
        state: 'CALME',
        impactsCount: 0,
        geometry: altGeometry,
        waypoints: [origin, destination],
        description: `Contourne le secteur perturbé (${situationsImpacts[0]?.title || 'incident principal'}).`
      });
    }

    // Peu de signalements dans la zone : « rien à signaler » ne veut pas dire « sûr ».
    const sparseData = !hasInsufficientData && state === 'CALME' && totalZoneIncidents.length < 5;
    if (sparseData) {
      totalConfidence = Math.min(totalConfidence, 45);
      stateDescription = `Peu de signalements récents dans cette zone (${totalZoneIncidents.length}) : l'absence d'alerte ne prouve pas que le trajet est sûr.`;
      recommendation = "L'indice est peu fiable faute de signalements. Reste vigilant et garde ta prudence habituelle.";
    }

    return {
      origin,
      destination,
      corridorRadiusKm,
      distanceKm: routingResult.distanceKm,
      estimatedMinutes: routingResult.estimatedMinutes,
      routeIndex: baseScore,
      confidenceScore: totalConfidence,
      state,
      stateLabel,
      stateDescription,
      recommendation,
      hasInsufficientData,
      situationsOnRoute,
      situationsInCorridor,
      watchZones: Array.from(watchZonesMap.values()),
      routingServiceStatus: routingResult.status,
      routeGeometry: geometry,
      alternatives: alternativesList,
      analyzedAt: new Date().toISOString()
    };
  }
}
