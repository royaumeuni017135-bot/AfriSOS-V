import { 
  Incident, 
  Situation, 
  SituationStatus, 
  SituationEvolution, 
  IntelligenceConfidenceLabel,
  ZoneSituationIndex 
} from '../types';
import { isIncidentExpired } from './IncidentExpirationService';

const CORRELATION_RADIUS_METERS = 450;
const CORRELATION_TIME_MS = 60 * 60 * 1000; // 60 mins

/**
 * Haversine formula to compute distance in meters between two lat/lng coordinates
 */
export function calculateDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000; // Earth radius in meters
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLng = (lng2 - lng1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Checks if two incident types are contextually compatible for clustering
 */
function areTypesCompatible(typeA: string, typeB: string): boolean {
  if (typeA === typeB) return true;
  const trafficGroup = ['accident', 'trafic', 'route_bloquee', 'danger'];
  if (trafficGroup.includes(typeA) && trafficGroup.includes(typeB)) return true;
  return false;
}

/**
 * Calculates normalized confidence score (0-100), label, and detailed factors
 */
export function calculateConfidence(
  independentSourcesCount: number,
  hasSentinelAuthor: boolean,
  confirmationsCount: number,
  contestationsCount: number,
  timeElapsedHours: number,
  isSpatialTemporalCoherent: boolean
): { score: number; label: IntelligenceConfidenceLabel; positiveFactors: string[]; negativeFactors: string[] } {
  let score = 20; // Base score
  const positiveFactors: string[] = [];
  const negativeFactors: string[] = [];

  // Independent sources contribution (max +45)
  const sourceBonus = Math.min(independentSourcesCount * 15, 45);
  score += sourceBonus;
  if (independentSourcesCount > 1) {
    positiveFactors.push(`+ ${independentSourcesCount} sources indépendantes distinctes`);
  } else {
    positiveFactors.push(`+ 1 source initiale enregistrée`);
  }

  // Sentinel bonus (+20)
  if (hasSentinelAuthor) {
    score += 20;
    positiveFactors.push(`+ Signalement provenant d'une Sentinelle / Modérateur`);
  }

  // Confirmations (+10 each, max 30)
  if (confirmationsCount > 0) {
    const confirmBonus = Math.min(confirmationsCount * 10, 30);
    score += confirmBonus;
    positiveFactors.push(`+ ${confirmationsCount} confirmation(s) communautaire(s)`);
  }

  // Spatial & Temporal coherence (+10)
  if (isSpatialTemporalCoherent) {
    score += 10;
    positiveFactors.push(`+ Cohérence spatiale et temporelle forte (< 400m)`);
  }

  // Contestations / Rejections (-25 each)
  if (contestationsCount > 0) {
    const contestPenalty = contestationsCount * 25;
    score -= contestPenalty;
    negativeFactors.push(`- ${contestationsCount} contestation(s) signalée(s)`);
  }

  // Time decay penalty (-5 per hour)
  if (timeElapsedHours > 1) {
    const decay = Math.min(Math.floor(timeElapsedHours) * 5, 25);
    score -= decay;
    negativeFactors.push(`- Atténuation temporelle (-${decay} pts pour ancienneté)`);
  }

  // Clamp 0 to 100
  const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));

  let label: IntelligenceConfidenceLabel = 'Faible';
  if (normalizedScore >= 80) label = 'Élevée';
  else if (normalizedScore >= 60) label = 'Bonne';
  else if (normalizedScore >= 30) label = 'Modérée';

  if (negativeFactors.length === 0) {
    negativeFactors.push(`Aucune contradiction détectée dans les données`);
  }

  return { score: normalizedScore, label, positiveFactors, negativeFactors };
}

/**
 * Generates clear, non-hallucinated user recommendations based on situation data
 */
export function generateRecommendation(
  confidenceScore: number,
  severity: 'faible' | 'modere' | 'eleve' | 'critique',
  type: string
): string {
  if (confidenceScore < 30) {
    return "Information récente, encore à confirmer. Restez vigilant à l'approche de la zone.";
  }

  if (severity === 'critique' || severity === 'eleve') {
    if (type === 'inondation' || type === 'route_bloquee') {
      return "⚠️ Prudence : voie fortement perturbée ou bloquée. Prenez un itinéraire alternatif.";
    }
    return "⚠️ Prudence : incident important confirmé dans cette zone. Ralentissement fort à prévoir.";
  }

  if (type === 'accident' || type === 'trafic') {
    return "Incident confirmé dans cette zone — ralentissement probable.";
  }

  return "Situation sous surveillance. Circulation normale à modérée recommandée.";
}

/**
 * Correlates raw incidents into structured situations without inventing data
 */
export function correlateIncidentsIntoSituations(incidents: Incident[]): Situation[] {
  if (!incidents || incidents.length === 0) {
    return [];
  }

  // Separate non-expired incidents
  const activeRawIncidents = incidents.filter(inc => !isIncidentExpired(inc));
  if (activeRawIncidents.length === 0) {
    return [];
  }

  const clusters: Incident[][] = [];
  const assigned = new Set<string>();

  // Spatial-temporal clustering pass
  for (let i = 0; i < activeRawIncidents.length; i++) {
    const incA = activeRawIncidents[i];
    if (assigned.has(incA.id)) continue;

    const currentCluster: Incident[] = [incA];
    assigned.add(incA.id);

    const timeA = new Date(incA.createdAt).getTime();

    for (let j = i + 1; j < activeRawIncidents.length; j++) {
      const incB = activeRawIncidents[j];
      if (assigned.has(incB.id)) continue;

      const dist = calculateDistanceMeters(
        incA.location.lat, incA.location.lng,
        incB.location.lat, incB.location.lng
      );
      const timeB = new Date(incB.createdAt).getTime();
      const timeDiff = Math.abs(timeA - timeB);

      if (dist <= CORRELATION_RADIUS_METERS && timeDiff <= CORRELATION_TIME_MS && areTypesCompatible(incA.type, incB.type)) {
        currentCluster.push(incB);
        assigned.add(incB.id);
      }
    }

    clusters.push(currentCluster);
  }

  // Transform clusters into structured Situation objects
  const situations: Situation[] = clusters.map((cluster, idx) => {
    // Sort cluster by date desc
    cluster.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const primary = cluster[0];

    // Compute center lat/lng average
    const avgLat = cluster.reduce((sum, c) => sum + c.location.lat, 0) / cluster.length;
    const avgLng = cluster.reduce((sum, c) => sum + c.location.lng, 0) / cluster.length;

    // Dates
    const timestamps = cluster.map(c => new Date(c.createdAt).getTime());
    const firstSeenAt = new Date(Math.min(...timestamps)).toISOString();
    const lastSeenAt = new Date(Math.max(...timestamps)).toISOString();

    // Independent sources count (deduplicated by authorName)
    const distinctAuthors = new Set<string>();
    cluster.forEach(c => {
      if (c.authorName) distinctAuthors.add(c.authorName.trim().toLowerCase());
    });
    const independentSourcesCount = Math.max(1, distinctAuthors.size);

    // Confirmations and rejections aggregated
    const totalConfirms = cluster.reduce((sum, c) => sum + (c.confirmationsCount || 0), 0);
    const totalRejections = cluster.reduce((sum, c) => sum + (c.contestationsCount || 0), 0);

    // Max severity
    const severityLevels = ['faible', 'modere', 'eleve', 'critique'] as const;
    const maxSeverity = cluster.reduce((prev, c) => {
      return severityLevels.indexOf(c.severity) > severityLevels.indexOf(prev) ? c.severity : prev;
    }, primary.severity);

    // Sentinel check
    const hasSentinel = cluster.some(c => 
      c.authorLevel === 'Sentinelle' || 
      c.authorLevel === 'Protecteur' || 
      c.authorLevel === 'Ambassadeur' || 
      c.authorLevel === 'Héros AfriSOS'
    );

    const nowMs = Date.now();
    const timeElapsedHours = (nowMs - new Date(lastSeenAt).getTime()) / (1000 * 60 * 60);
    const isSpatialCoherent = cluster.length > 1;

    // Confidence
    const conf = calculateConfidence(
      independentSourcesCount,
      hasSentinel,
      totalConfirms,
      totalRejections,
      timeElapsedHours,
      isSpatialCoherent
    );

    // Evolution
    let evolution: SituationEvolution = 'ACTIVE';
    const lastSeenDiffMins = (nowMs - new Date(lastSeenAt).getTime()) / (1000 * 60);

    if (totalRejections >= 3 && totalRejections > totalConfirms) {
      evolution = 'RESOLVED';
    } else if (lastSeenDiffMins < 10 && (cluster.length >= 2 || maxSeverity === 'critique')) {
      evolution = 'AGGRAVATING';
    } else if (lastSeenDiffMins < 20) {
      evolution = 'ACTIVE';
    } else if (lastSeenDiffMins < 45) {
      evolution = 'STABLE';
    } else {
      evolution = 'IMPROVING';
    }

    // Status
    let status: SituationStatus = 'ACTIVE';
    if (conf.score < 30 && cluster.length === 1) {
      status = 'DETECTED';
    } else if (conf.score >= 30 && conf.score < 60) {
      status = 'CONFIRMING';
    } else if (evolution === 'RESOLVED') {
      status = 'RESOLVED';
    } else {
      status = 'ACTIVE';
    }

    const rec = generateRecommendation(conf.score, maxSeverity, primary.type);

    return {
      id: `sit_${primary.location.district || 'zone'}_${idx}_${Date.now().toString().slice(-4)}`,
      title: cluster.length > 1 ? `${cluster.length} signalements regroupés : ${primary.title}` : primary.title,
      type: primary.type,
      category: primary.type.toUpperCase(),
      center: {
        lat: avgLat,
        lng: avgLng,
        district: primary.location.district || primary.location.city || 'Secteur',
        city: primary.location.city || 'Abidjan',
        addressName: primary.location.addressName || primary.location.district || 'Voie principale'
      },
      radiusMeters: cluster.length > 1 ? 350 : 200,
      firstSeenAt,
      lastSeenAt,
      reportCount: cluster.length,
      independentSourcesCount,
      confirmationCount: totalConfirms,
      rejectionCount: totalRejections,
      confidenceScore: conf.score,
      confidenceLabel: conf.label,
      severity: maxSeverity,
      status,
      evolution,
      incidentIds: cluster.map(c => c.id),
      contributorIds: Array.from(distinctAuthors),
      recommendation: rec,
      createdAt: firstSeenAt,
      updatedAt: lastSeenAt,
      explanation: {
        positiveFactors: conf.positiveFactors,
        negativeFactors: conf.negativeFactors
      }
    };
  });

  return situations;
}

/**
 * Calculates District/Zone situation index (0-100) based strictly on active real situations
 */
export function calculateZoneIndex(
  districtName: string, 
  city: string, 
  situations: Situation[]
): ZoneSituationIndex {
  const districtSituations = situations.filter(s => 
    s.center.district.toLowerCase().includes(districtName.toLowerCase()) ||
    s.center.city.toLowerCase().includes(city.toLowerCase())
  );

  if (districtSituations.length === 0) {
    return {
      zoneName: districtName,
      city,
      indexScore: 0,
      activeSituationsCount: 0,
      criticalSituationsCount: 0,
      levelLabel: 'Calme',
      updatedAt: new Date().toISOString()
    };
  }

  // Weighted index based on active situations & severity
  let rawScore = 0;
  let criticals = 0;

  districtSituations.forEach(s => {
    let weight = 15;
    if (s.severity === 'critique') { weight = 35; criticals++; }
    else if (s.severity === 'eleve') { weight = 25; criticals++; }
    else if (s.severity === 'modere') { weight = 15; }
    else { weight = 5; }

    // Factor in confidence score weight
    rawScore += weight * (s.confidenceScore / 100);
  });

  const indexScore = Math.min(100, Math.round(rawScore));

  let levelLabel: ZoneSituationIndex['levelLabel'] = 'Calme';
  if (indexScore >= 75) levelLabel = 'Critique';
  else if (indexScore >= 45) levelLabel = 'Perturbée';
  else if (indexScore >= 20) levelLabel = 'Vigilance';

  return {
    zoneName: districtName,
    city,
    indexScore,
    activeSituationsCount: districtSituations.length,
    criticalSituationsCount: criticals,
    levelLabel,
    updatedAt: new Date().toISOString()
  };
}
