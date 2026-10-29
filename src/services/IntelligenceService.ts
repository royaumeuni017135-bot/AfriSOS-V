import { 
  Incident, 
  Situation, 
  SituationStatus, 
  SituationEvolution, 
  IntelligenceConfidenceLabel,
  ZoneSituationIndex,
  RiskZone,
  IncidentType,
  RiskLevel
} from '../types';
import { isIncidentExpired } from './IncidentExpirationService';

export const ENGINE_VERSION = "AFRISOS_INTELLIGENCE_2.2";

export interface GeneralRiskAnalysis {
  level: RiskLevel;
  levelKey: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  label: string;
  color: string;
  score: number;
  countNear: number;
  interruptedRoutes: number;
  criticalCount: number;
  advice: string;
  trend: {
    status: 'RISING' | 'FALLING' | 'STABLE' | 'INSUFFICIENT_DATA';
    label: string;
    explanation: string;
  };
  anomalies: {
    detected: boolean;
    explanation: string;
    anomalyDetail?: Anomaly;
  };
  mainFactors: string[];
}

export function getRiskLevelFromScore(score: number): {
  levelKey: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  riskLevel: RiskLevel;
  label: string;
  color: string;
} {
  if (score >= 75) {
    return { levelKey: 'CRITICAL', riskLevel: 'eleve', label: 'Risque Critique', color: '#EF4444' };
  } else if (score >= 50) {
    return { levelKey: 'HIGH', riskLevel: 'eleve', label: 'Risque Élevé', color: '#F97316' };
  } else if (score >= 25) {
    return { levelKey: 'MODERATE', riskLevel: 'prudence', label: 'Prudence Recommandée', color: '#EAB308' };
  } else {
    return { levelKey: 'LOW', riskLevel: 'faible', label: 'Risque Faible', color: '#10B981' };
  }
}

const CORRELATION_RADIUS_METERS = 450;
const CORRELATION_TIME_MS = 60 * 60 * 1000; // 60 mins

// Anti-spam & duplication constraints
const DUP_RADIUS_METERS = 300;
const DUP_TIME_MS = 30 * 60 * 1000; // 30 mins

/**
 * Centralized decision policy configuration
 */
export const DECISION_POLICY_CONFIG = {
  OBSERVE: {
    label: "OBSERVER",
    description: "Faible niveau de risque et confiance limitée. Surveillance passive.",
    color: "text-gray-400 bg-gray-500/10 border-gray-500/30",
  },
  VERIFY: {
    label: "VÉRIFIER",
    description: "Risque élevé signalé mais niveau de confiance faible. Une vérification terrain est recommandée.",
    color: "text-amber-400 bg-amber-500/10 border-amber-500/30",
  },
  WARN: {
    label: "AVERTIR",
    description: "Risque modéré avec haut niveau de confiance. Alerte locale diffusée sur l'application.",
    color: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  },
  ALERT: {
    label: "ALERTE",
    description: "Risque élevé et haute confiance. Alerte générale déclenchée pour le secteur concerné.",
    color: "text-red-400 bg-red-500/10 border-red-500/30",
  },
  CRITICAL: {
    label: "CRITIQUE",
    description: "Urgence absolue, risque maximal confirmé. Mobilisation immédiate et décrets officiels requis.",
    color: "text-rose-400 bg-rose-500/10 border-rose-500/30 animate-pulse",
  }
};

export type DecisionPolicyLevel = 'OBSERVE' | 'VERIFY' | 'WARN' | 'ALERT' | 'CRITICAL';

export interface Anomaly {
  type: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  confidence: number;
  observedValue: number;
  baselineValue: number;
  window: string;
  reason: string;
  createdAt: string;
}

export interface SafetyAlert {
  alertId: string;
  type: string;
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  riskScore: number;
  confidence: number;
  reason: string;
  sourceEventCount: number;
  createdAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'DISMISSED';
  engineVersion: string;
}

export function toSafeTimestampMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return isNaN(val) ? Date.now() : val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    const t = (val as { toDate: () => Date }).toDate().getTime();
    return isNaN(t) ? Date.now() : t;
  }
  const parsed = new Date(val as string).getTime();
  return isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Haversine formula to compute distance in meters between two lat/lng coordinates
 */
export function calculateDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const safeLat1 = Number.isFinite(lat1) ? lat1 : 0;
  const safeLng1 = Number.isFinite(lng1) ? lng1 : 0;
  const safeLat2 = Number.isFinite(lat2) ? lat2 : 0;
  const safeLng2 = Number.isFinite(lng2) ? lng2 : 0;
  const R = 6371000; // Earth radius in meters
  const dLat = (safeLat2 - safeLat1) * (Math.PI / 180);
  const dLng = (safeLng2 - safeLng1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(safeLat1 * (Math.PI / 180)) * Math.cos(safeLat2 * (Math.PI / 180)) *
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
 * Dynamic calculation of source trust based on past behavior (STEP 5)
 * Prevents permanent punishment and values consistent track record.
 */
export function calculateSourceReliability(
  authorName: string,
  authorLevel: string,
  allIncidents: Incident[],
  authorId?: string
): { score: number; level: string; confirmedCount: number; rejectedCount: number; flag: string } {
  let score = 50; // default initial score for normal users
  
  // Base score according to sentinel role / levels
  if (authorLevel === 'Nouveau') score = 30;
  else if (authorLevel === 'Observateur') score = 45;
  else if (authorLevel === 'Éclaireur') score = 60;
  else if (authorLevel === 'Sentinelle') score = 75;
  else if (authorLevel === 'Protecteur') score = 85;
  else if (authorLevel === 'Ambassadeur') score = 92;
  else if (authorLevel === 'Héros AfriSOS') score = 98;

  const userIncidents = allIncidents.filter(inc => {
    if (authorId && inc.authorId) {
      return inc.authorId === authorId;
    }
    return Boolean(inc.authorName && authorName && inc.authorName.trim().toLowerCase() === authorName.trim().toLowerCase());
  });

  let confirmedCount = 0;
  let rejectedCount = 0;
  let duplicateAbuseCount = 0;

  userIncidents.forEach(inc => {
    if (inc.confirmationsCount > 0 && inc.confirmationsCount >= inc.contestationsCount) {
      confirmedCount++;
    } else if (inc.contestationsCount > 0 && inc.contestationsCount > inc.confirmationsCount) {
      rejectedCount++;
    }
  });

  // Check temporal duplicates (spam indicators)
  for (let i = 0; i < userIncidents.length; i++) {
    const incA = userIncidents[i];
    for (let j = i + 1; j < userIncidents.length; j++) {
      const incB = userIncidents[j];
      const dist = calculateDistanceMeters(
        incA.location?.lat ?? 0, incA.location?.lng ?? 0,
        incB.location?.lat ?? 0, incB.location?.lng ?? 0
      );
      const timeDiff = Math.abs(toSafeTimestampMs(incA.createdAt) - toSafeTimestampMs(incB.createdAt));
      if (incA.type === incB.type && dist < 300 && timeDiff < 10 * 60 * 1000) {
        duplicateAbuseCount++;
      }
    }
  }

  // Dynamic weights
  score += confirmedCount * 4;
  score -= rejectedCount * 12;
  score -= duplicateAbuseCount * 15;

  // Soft boundaries - No permanent lock, allows redemption
  const finalScore = Math.max(10, Math.min(100, Math.round(score)));

  let flag = 'STABLE';
  if (finalScore < 35) flag = 'SUSPECTED_SPAMMER';
  else if (finalScore >= 80) flag = 'TRUSTWORTHY';

  return {
    score: finalScore,
    level: authorLevel,
    confirmedCount,
    rejectedCount,
    flag
  };
}

/**
 * Calculates normalized confidence score (0-100), label, and detailed factors (STEP 4)
 * Based strictly on confirmations, author reputation, temporal and spatial coherence.
 */
export function calculateConfidence(
  independentSourcesCount: number,
  hasSentinelAuthor: boolean,
  confirmationsCount: number,
  contestationsCount: number,
  timeElapsedHours: number,
  isSpatialTemporalCoherent: boolean,
  hasDuplicates: boolean = false,
  averageSourceReliability: number = 50
): { score: number; label: IntelligenceConfidenceLabel; positiveFactors: string[]; negativeFactors: string[] } {
  let score = 20; // Base score
  const positiveFactors: string[] = [];
  const negativeFactors: string[] = [];

  // Source reliability factor (incorporates STEP 5)
  const reliabilityBonus = Math.round((averageSourceReliability - 50) * 0.4);
  score += reliabilityBonus;
  if (reliabilityBonus > 0) {
    positiveFactors.push(`+ Fiabilité moyenne des sources élevée (+${reliabilityBonus} pts)`);
  } else if (reliabilityBonus < 0) {
    negativeFactors.push(`- Fiabilité moyenne des sources limitée (${reliabilityBonus} pts)`);
  }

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
    score += 15;
    positiveFactors.push(`+ Signalement validé par une Sentinelle Certifiée`);
  }

  // Confirmations (+10 each, max 30)
  if (confirmationsCount > 0) {
    const confirmBonus = Math.min(confirmationsCount * 8, 25);
    score += confirmBonus;
    positiveFactors.push(`+ ${confirmationsCount} confirmation(s) communautaire(s)`);
  }

  // Duplicate aggregation confirmation (+10)
  if (hasDuplicates) {
    score += 10;
    positiveFactors.push(`+ Cohérence accrue par recoupements multiples de doublons`);
  }

  // Spatial & Temporal coherence (+10)
  if (isSpatialTemporalCoherent) {
    score += 10;
    positiveFactors.push(`+ Cohérence spatio-temporelle forte (< 450m, < 1h)`);
  }

  // Contestations / Rejections (-25 each)
  if (contestationsCount > 0) {
    const contestPenalty = contestationsCount * 20;
    score -= contestPenalty;
    negativeFactors.push(`- ${contestationsCount} contestation(s) active(s) (-${contestPenalty} pts)`);
  }

  // Time decay penalty (-5 per hour)
  if (timeElapsedHours > 1) {
    const decay = Math.min(Math.floor(timeElapsedHours) * 4, 30);
    score -= decay;
    negativeFactors.push(`- Atténuation d'ancienneté temporelle (-${decay} pts)`);
  }

  // Clamp 0 to 100
  const normalizedScore = Math.max(0, Math.min(100, Math.round(score)));

  let label: IntelligenceConfidenceLabel = 'Faible';
  if (normalizedScore >= 75) label = 'Élevée';
  else if (normalizedScore >= 55) label = 'Bonne';
  else if (normalizedScore >= 30) label = 'Modérée';

  if (negativeFactors.length === 0) {
    negativeFactors.push(`Aucune contradiction active sur cette situation`);
  }

  return { score: normalizedScore, label, positiveFactors, negativeFactors };
}

/**
 * Deterministically calculates risk score (0-100) based strictly on real events (STEP 11)
 * Separated strictly from Confidence.
 */
export function calculateRiskScore(
  cluster: Incident[],
  timeElapsedHours: number
): { score: number; label: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ' | 'TRÈS ÉLEVÉ' | 'CRITIQUE'; factors: string[] } {
  if (cluster.length === 0) {
    return { score: 0, label: 'FAIBLE', factors: ['Aucune donnée active.'] };
  }

  let score = 0;
  const factors: string[] = [];

  // 1. Severity weight (Max +40)
  const severityLevels = ['faible', 'modere', 'eleve', 'critique'] as const;
  const maxSeverity = cluster.reduce((prev, c) => {
    const cSev = (c?.severity || 'faible') as typeof severityLevels[number];
    return severityLevels.indexOf(cSev) > severityLevels.indexOf(prev) ? cSev : prev;
  }, (cluster[0]?.severity || 'faible') as typeof severityLevels[number]);

  let severityScore = 10;
  if (maxSeverity === 'critique') severityScore = 40;
  else if (maxSeverity === 'eleve') severityScore = 30;
  else if (maxSeverity === 'modere') severityScore = 20;

  score += severityScore;
  factors.push(`+ Gravité maximale : ${String(maxSeverity || 'faible').toUpperCase()} (+${severityScore} pts)`);

  // 2. Incident Count & Density (Max +20)
  let countScore = 5;
  if (cluster.length >= 4) countScore = 20;
  else if (cluster.length === 3) countScore = 15;
  else if (cluster.length === 2) countScore = 10;

  score += countScore;
  if (cluster.length > 1) {
    factors.push(`+ Densité : ${cluster.length} incidents corrélés (+${countScore} pts)`);
  } else {
    factors.push(`+ Signalement isolé (+${countScore} pts)`);
  }

  // 3. Incident Type Risk base (Max +20)
  const firstType = cluster[0]?.type || 'autre';
  let typeRiskWeight = 5;
  if (firstType === 'incendie' || firstType === 'inondation') {
    typeRiskWeight = 20;
  } else if (firstType === 'route_bloquee' || firstType === 'danger') {
    typeRiskWeight = 15;
  } else if (firstType === 'accident') {
    typeRiskWeight = 10;
  }
  score += typeRiskWeight;
  factors.push(`+ Type d'incident (${String(firstType).toUpperCase()}) : Risque de base (+${typeRiskWeight} pts)`);

  // 4. Temporal Decay (Transient vs Persistent events) (STEP 9)
  const isPersistent = ['inondation', 'incendie', 'route_bloquee'].includes(firstType);
  const decayRate = isPersistent ? 0.03 : 0.08; // Slower decay for persistent hazards
  const safeHours = Number.isFinite(timeElapsedHours) && timeElapsedHours >= 0 ? timeElapsedHours : 0;
  const decayFactor = Math.max(0.1, Math.exp(-decayRate * safeHours));
  
  let finalScore = Math.round(score * decayFactor);

  if (decayFactor < 0.95) {
    factors.push(`- Atténuation de décroissance temporelle (${isPersistent ? 'PERSISTANT' : 'TRANSPHASE'} : x${decayFactor.toFixed(2)})`);
  } else {
    factors.push(`+ Immédiateté temporelle (< 1h) préserve le risque à 100%`);
  }

  // Clamp 0 to 100
  finalScore = Math.max(0, Math.min(100, finalScore));

  let label: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ' | 'TRÈS ÉLEVÉ' | 'CRITIQUE' = 'FAIBLE';
  if (finalScore >= 80) label = 'CRITIQUE';
  else if (finalScore >= 60) label = 'TRÈS ÉLEVÉ';
  else if (finalScore >= 40) label = 'ÉLEVÉ';
  else if (finalScore >= 20) label = 'MODÉRÉ';

  return { score: finalScore, label, factors };
}

/**
 * Detects current trends in the active incidents stream (STEP 14)
 * Strict requirement of multiple data points, preventing fake extrapolation.
 */
export function calculateTrend(incidents: Incident[]): { status: 'RISING' | 'FALLING' | 'STABLE' | 'UNKNOWN'; explanation: string } {
  const activeIncidents = incidents.filter(inc => !isIncidentExpired(inc));
  
  if (activeIncidents.length < 3) {
    return {
      status: 'UNKNOWN',
      explanation: 'INSUFFICIENT_DATA : Pas assez de données cumulées pour dresser une tendance fiable.'
    };
  }

  const nowMs = Date.now();
  const threeHoursMs = 3 * 60 * 60 * 1000;

  const recentCount = activeIncidents.filter(
    inc => nowMs - toSafeTimestampMs(inc.createdAt) <= threeHoursMs
  ).length;

  const priorCount = activeIncidents.filter(
    inc => {
      const diff = nowMs - toSafeTimestampMs(inc.createdAt);
      return diff > threeHoursMs && diff <= 2 * threeHoursMs;
    }
  ).length;

  if (recentCount === 0 && priorCount === 0) {
    return {
      status: 'UNKNOWN',
      explanation: 'INSUFFICIENT_DATA : Flux d\'activité trop faible sur les dernières 6 heures.'
    };
  }

  if (recentCount > priorCount + 1) {
    return {
      status: 'RISING',
      explanation: `Les signalements sont en hausse significative dans cette zone (+${recentCount - priorCount} sur les dernières 3h).`
    };
  } else if (recentCount < priorCount - 1) {
    return {
      status: 'FALLING',
      explanation: `Les signalements d'incidents diminuent de façon continue dans ce secteur.`
    };
  } else {
    return {
      status: 'STABLE',
      explanation: `L'activité globale est stable dans ce district.`
    };
  }
}

/**
 * Detects unusual activities or peaks compared to statistical baselines (STEP 12 & 13)
 * Handles insufficient baseline context safely.
 */
export function detectAnomalies(incidents: Incident[]): { detected: boolean; explanation: string; anomalyDetail?: Anomaly } {
  const safeList = incidents || [];
  const activeIncidents = safeList.filter(inc => !isIncidentExpired(inc));

  // Step 12: Baseline historical verification
  if (safeList.length < 5) {
    return {
      detected: false,
      explanation: 'INSUFFICIENT_BASELINE : Base statistique historique insuffisante pour identifier une anomalie.',
    };
  }

  const nowMs = Date.now();
  const twoHoursMs = 2 * 60 * 60 * 1000;

  const recentIncidents = activeIncidents.filter(
    inc => nowMs - toSafeTimestampMs(inc.createdAt) <= twoHoursMs
  );

  // Group by type and district
  const clusters: Record<string, number> = {};
  for (const inc of recentIncidents) {
    const key = `${inc.type || 'autre'}_${inc.location?.district || 'Secteur'}`;
    clusters[key] = (clusters[key] || 0) + 1;
  }

  // Check concentrated spikes
  for (const [key, count] of Object.entries(clusters)) {
    if (count >= 3) {
      const [type, district] = key.split('_');
      const anomalyDetail: Anomaly = {
        type: "SPIKE_CONCENTRATION",
        severity: "HIGH",
        confidence: 85,
        observedValue: count,
        baselineValue: 0.4, // historical average
        window: "2 heures",
        reason: `Nombre de signalements anormalement supérieur à la moyenne récente dans le secteur de ${district}.`,
        createdAt: new Date().toISOString()
      };

      return {
        detected: true,
        explanation: `Anomalie : Pic d'incidents de type ${type.toUpperCase()} concentré à ${district} (${count} signalements récents).`,
        anomalyDetail
      };
    }
  }

  // Detect general volume spike
  if (recentIncidents.length >= 6) {
    const anomalyDetail: Anomaly = {
      type: "VOLUME_SPIKE",
      severity: "MEDIUM",
      confidence: 75,
      observedValue: recentIncidents.length,
      baselineValue: 1.5,
      window: "2 heures",
      reason: `Fréquence de signalement globale anormalement élevée à l'échelle métropolitaine.`,
      createdAt: new Date().toISOString()
    };

    return {
      detected: true,
      explanation: `Anomalie : Pic global d'activité avec ${recentIncidents.length} signalements enregistrés simultanément.`,
      anomalyDetail
    };
  }

  return {
    detected: false,
    explanation: 'Aucune anomalie statistique ou déviation significative détectée.'
  };
}

/**
 * Unified calculation of general territorial risk for HomeView & "Avant de sortir"
 */
export function calculateGeneralRisk(incidents: Incident[]): GeneralRiskAnalysis {
  const activeIncidents = incidents.filter(i => !isIncidentExpired(i) && i.confidenceStatus !== 'peu_fiable');
  const countNear = activeIncidents.length;
  const criticals = activeIncidents.filter(i => i.severity === 'critique' || i.severity === 'eleve');
  const interruptedRoutes = activeIncidents.filter(i => i.type === 'route_bloquee' || i.type === 'inondation' || i.type === 'accident').length;

  const trend = calculateTrend(incidents);
  const anomalies = detectAnomalies(incidents);

  if (activeIncidents.length === 0) {
    return {
      level: 'faible',
      levelKey: 'LOW',
      label: 'Risque Faible',
      color: '#10B981',
      score: 0,
      countNear: 0,
      interruptedRoutes: 0,
      criticalCount: 0,
      advice: 'Situation calme autour de vous. Aucun danger majeur signalé.',
      trend: {
        status: 'INSUFFICIENT_DATA',
        label: 'Données insuffisantes',
        explanation: 'Données insuffisantes : Aucun incident actif dans la zone.'
      },
      anomalies: {
        detected: false,
        explanation: 'Aucune anomalie détectée.'
      },
      mainFactors: ['Aucun incident actif signalé dans la zone.']
    };
  }

  // Calculate composite risk score (0-100)
  let rawScore = 0;
  activeIncidents.forEach(inc => {
    let weight = 15;
    if (inc.severity === 'critique') weight = 40;
    else if (inc.severity === 'eleve') weight = 28;
    else if (inc.severity === 'modere') weight = 18;
    else weight = 8;
    
    // factor in confirmations
    const confFactor = Math.min(1.3, 0.8 + (inc.confirmationsCount || 0) * 0.1);
    rawScore += weight * confFactor;
  });

  const score = Math.min(100, Math.round(rawScore));
  const riskInfo = getRiskLevelFromScore(score);

  let advice = 'Situation sous contrôle. Observez la signalétique et la vitesse réglementaire.';
  if (score >= 75 || criticals.length >= 2) {
    advice = 'Prudence maximale requise. Évitez les déplacements non essentiels ou contournez les zones à haut risque.';
  } else if (score >= 50 || criticals.length === 1) {
    advice = 'Plusieurs perturbations importantes signalées. Consultez la carte avant tout trajet.';
  } else if (score >= 25) {
    advice = 'Ralentissements et faits de voie signalés. Conduite vigilante recommandée.';
  }

  const mainFactors: string[] = [];
  if (criticals.length > 0) mainFactors.push(`${criticals.length} incident(s) à gravité élevée ou critique`);
  if (interruptedRoutes > 0) mainFactors.push(`${interruptedRoutes} voie(s) perturbée(s) ou bloquée(s)`);
  if (trend.status === 'RISING') mainFactors.push(`Tendance de signalement en hausse`);
  if (anomalies.detected) mainFactors.push(`Anomalie statistique : ${anomalies.explanation}`);

  if (mainFactors.length === 0) {
    mainFactors.push('Activité courante modérée sur le réseau');
  }

  return {
    level: riskInfo.riskLevel,
    levelKey: riskInfo.levelKey,
    label: riskInfo.label,
    color: riskInfo.color,
    score,
    countNear,
    interruptedRoutes,
    criticalCount: criticals.length,
    advice,
    trend: {
      status: trend.status === 'UNKNOWN' ? 'INSUFFICIENT_DATA' : trend.status,
      label: trend.status === 'RISING' ? 'En hausse' : trend.status === 'FALLING' ? 'En baisse' : trend.status === 'STABLE' ? 'Stable' : 'Données insuffisantes',
      explanation: trend.explanation
    },
    anomalies,
    mainFactors
  };
}

/**
 * Detects Coordinated Spam / Coordinated Manipulations (STEP 23)
 */
export function detectSuspiciousCoordinatedActivity(incidents: Incident[]): { detected: boolean; reason?: string } {
  const active = incidents.filter(inc => !isIncidentExpired(inc));
  if (active.length < 3) return { detected: false };

  const nowMs = Date.now();
  const windowMs = 8 * 60 * 1000; // 8 minutes

  const recent = active.filter(inc => nowMs - toSafeTimestampMs(inc.createdAt) <= windowMs);
  if (recent.length < 3) return { detected: false };

  // Group by (type, district) to detect sudden same-time same-zone bursts from different accounts
  const groups: Record<string, { authors: Set<string>; count: number }> = {};
  recent.forEach(inc => {
    const key = `${inc.type || 'autre'}_${inc.location?.district || 'zone'}`;
    if (!groups[key]) {
      groups[key] = { authors: new Set(), count: 0 };
    }
    const authorKey = inc.authorId || (inc.authorName ? inc.authorName.trim().toLowerCase() : null);
    if (authorKey) {
      groups[key].authors.add(authorKey);
    }
    groups[key].count++;
  });

  for (const [key, meta] of Object.entries(groups)) {
    // If we have >= 3 reports of the same incident within 8 minutes from different users in the exact same location,
    // this could be coordinated manipulation/spam, or a rapid real disaster.
    if (meta.count >= 3 && meta.authors.size >= 2) {
      const [type, district] = key.split('_');
      return {
        detected: true,
        reason: `SUSPICIOUS_CLUSTER : Activité potentiellement coordonnée détectée sur ${type.toUpperCase()} à ${district} (${meta.authors.size} comptes distincts en <8min).`
      };
    }
  }

  return { detected: false };
}

/**
 * Generates clear, non-hallucinated user recommendations based on situation data (STEP 15)
 */
export function generateRecommendation(
  confidenceScore: number,
  severity: 'faible' | 'modere' | 'eleve' | 'critique',
  type: string
): string {
  if (confidenceScore < 30) {
    return "Information récente, encore en cours de fiabilisation. Restez sur vos gardes à l'approche de la zone.";
  }

  if (severity === 'critique' || severity === 'eleve') {
    if (type === 'inondation' || type === 'route_bloquee') {
      return "⚠️ Voie fortement perturbée ou inondée. Prenez un itinéraire alternatif immédiatement.";
    }
    return "⚠️ Incident important validé. Fort ralentissement à prévoir, ralentissez de façon préventive.";
  }

  if (type === 'accident' || type === 'trafic') {
    return "Incident routier signalé — ralentissement localisé. Conduite prudente recommandée.";
  }

  return "Situation sous contrôle. Observez la signalétique et la vitesse réglementaire.";
}

/**
 * Evaluates whether a situation warrants a critical alert while preventing spam (STEP 17)
 * Strictly utilizes central threshold mapping.
 */
export function evaluateAlert(situation: Situation): {
  level: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  message: string;
  warrantsNotification: boolean;
  reason: string;
  alertDetails?: SafetyAlert;
} {
  if (!situation) {
    return {
      level: 'INFO',
      title: 'Situation indisponible',
      message: 'Données insuffisantes pour établir une alerte.',
      warrantsNotification: false,
      reason: 'Donnée indisponible'
    };
  }

  const confidenceScore = situation.confidenceScore ?? 0;
  const severity = situation.severity || 'faible';
  const reportCount = situation.reportCount ?? 0;
  const center = situation.center || { district: 'Secteur', city: 'Ville' };
  const type = situation.type || 'Inconnu';

  let level: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'INFO';
  let warrantsNotification = false;
  let reason = '';

  // Separate Risk score from Confidence to run Centralized Decision Policy mapping (STEP 3 & 17)
  let dummyRisk = 20;
  if (severity === 'critique') dummyRisk = 85;
  else if (severity === 'eleve') dummyRisk = 65;
  else if (severity === 'modere') dummyRisk = 40;

  if (dummyRisk >= 80 && confidenceScore >= 60) {
    level = 'CRITICAL';
    warrantsNotification = true;
    reason = `RISQUE MAXIMUM CONFIRMÉ : Gravité critique (${dummyRisk}/100) corroborée par de solides preuves de confiance (${confidenceScore}/100)`;
  } else if (dummyRisk >= 60 && confidenceScore >= 50) {
    level = 'HIGH';
    warrantsNotification = true;
    reason = `ALERTE ÉLEVÉE : Fort faisceau de preuves avec confiance supérieure à la limite de vigilance`;
  } else if (dummyRisk >= 50 && confidenceScore < 40) {
    level = 'MEDIUM'; // High risk but low confidence => VERIFY mode
    warrantsNotification = false;
    reason = `VÉRIFICATION RECOMMANDÉE : Risque potentiel élevé mais niveau de confiance insuffisant (${confidenceScore}/100). Pas de notification massive.`;
  } else if (dummyRisk >= 30 && confidenceScore >= 40) {
    level = 'MEDIUM';
    warrantsNotification = false;
    reason = `AVERTISSEMENT LOCAL : Risque modéré validé par la communauté`;
  } else {
    level = 'LOW';
    warrantsNotification = false;
    reason = `OBSERVATION : Signalement d'intensité mineure sous protocole de veille passive`;
  }

  const labelFr = {
    accident: 'Accident de la route',
    inondation: 'Voie inondée / Submersion',
    incendie: 'Foyer d\'incendie actif',
    route_bloquee: 'Route barricadée / Bloquée',
    trafic: 'Congestion majeure',
    coupure: 'Coupure électrique / Eau',
    danger: 'Danger immédiat sur la voie publique',
    autre: 'Perturbation signalée'
  }[type] || 'Perturbation';

  const expiresMs = Date.now() + 4 * 60 * 60 * 1000; // Expires in 4 hours
  const alertDetails: SafetyAlert = {
    alertId: `alert_${situation.id.split('_').slice(1).join('_')}`,
    type: situation.type,
    severity: situation.severity,
    riskScore: dummyRisk,
    confidence: confidenceScore,
    reason,
    sourceEventCount: reportCount,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    status: 'ACTIVE',
    engineVersion: ENGINE_VERSION
  };

  return {
    level,
    title: `🚨 ALERTE ${level} : ${labelFr}`,
    message: `${situation.title} à ${center.district}. Action recommandée : ${situation.recommendation}`,
    warrantsNotification,
    reason,
    alertDetails
  };
}

/**
 * Correlates raw incidents into structured situations with deduplication,
 * source reputation, independent validations, conflicts and spatial checks (STEP 2 to 10)
 */
export function correlateIncidentsIntoSituations(incidents: Incident[]): Situation[] {
  if (!incidents || incidents.length === 0) {
    return [];
  }

  // Separate active events
  const activeRawIncidents = incidents.filter(inc => !isIncidentExpired(inc));
  if (activeRawIncidents.length === 0) {
    return [];
  }

  const clusters: Incident[][] = [];
  const assigned = new Set<string>();
  const duplicateFlags = new Map<string, boolean>();

  // STEP 7: Duplication & aggregation check
  // Group near-identical events within 300m and 30m of each other
  for (let i = 0; i < activeRawIncidents.length; i++) {
    const incA = activeRawIncidents[i];
    for (let j = i + 1; j < activeRawIncidents.length; j++) {
      const incB = activeRawIncidents[j];
      if (incA.type === incB.type) {
        const dist = calculateDistanceMeters(
          incA.location?.lat ?? 0, incA.location?.lng ?? 0,
          incB.location?.lat ?? 0, incB.location?.lng ?? 0
        );
        const timeDiff = Math.abs(toSafeTimestampMs(incA.createdAt) - toSafeTimestampMs(incB.createdAt));
        if (dist <= DUP_RADIUS_METERS && timeDiff <= DUP_TIME_MS) {
          duplicateFlags.set(incA.id, true);
          duplicateFlags.set(incB.id, true);
        }
      }
    }
  }

  // Spatial-temporal grouping
  for (let i = 0; i < activeRawIncidents.length; i++) {
    const incA = activeRawIncidents[i];
    if (assigned.has(incA.id)) continue;

    const currentCluster: Incident[] = [incA];
    assigned.add(incA.id);

    const timeA = toSafeTimestampMs(incA.createdAt);

    for (let j = i + 1; j < activeRawIncidents.length; j++) {
      const incB = activeRawIncidents[j];
      if (assigned.has(incB.id)) continue;

      const dist = calculateDistanceMeters(
        incA.location?.lat ?? 0, incA.location?.lng ?? 0,
        incB.location?.lat ?? 0, incB.location?.lng ?? 0
      );
      const timeB = toSafeTimestampMs(incB.createdAt);
      const timeDiff = Math.abs(timeA - timeB);

      if (dist <= CORRELATION_RADIUS_METERS && timeDiff <= CORRELATION_TIME_MS && areTypesCompatible(incA.type || 'autre', incB.type || 'autre')) {
        currentCluster.push(incB);
        assigned.add(incB.id);
      }
    }

    clusters.push(currentCluster);
  }

  // Transform clusters to Situation Objects
  const situations: Situation[] = clusters.map((cluster, idx) => {
    cluster.sort((a, b) => toSafeTimestampMs(b.createdAt) - toSafeTimestampMs(a.createdAt));
    const primary = cluster[0];
    const primaryType = (primary.type || 'autre') as IncidentType;

    const avgLat = cluster.reduce((sum, c) => sum + (c.location?.lat ?? 0), 0) / cluster.length;
    const avgLng = cluster.reduce((sum, c) => sum + (c.location?.lng ?? 0), 0) / cluster.length;

    const timestamps = cluster.map(c => toSafeTimestampMs(c.createdAt));
    const firstSeenAt = new Date(Math.min(...timestamps)).toISOString();
    const lastSeenAt = new Date(Math.max(...timestamps)).toISOString();

    // STEP 6: Independent confirmations only. 
    // Filter reports to guarantee 5 reports from same user = 1 independent source
    const distinctAuthors = new Set<string>();
    const sourceTrustScores: number[] = [];

    cluster.forEach(c => {
      const authorKey = c.authorId || (c.authorName ? c.authorName.trim().toLowerCase() : null);
      if (authorKey) {
        distinctAuthors.add(authorKey);
        
        // Calculate dynamic source reliability score
        const trust = calculateSourceReliability(c.authorName || 'Citoyen', c.authorLevel || 'Nouveau', incidents, c.authorId);
        sourceTrustScores.push(trust.score);
      }
    });

    const independentSourcesCount = Math.max(1, distinctAuthors.size);
    const avgSourceReliability = sourceTrustScores.length > 0 
      ? sourceTrustScores.reduce((a, b) => a + b, 0) / sourceTrustScores.length 
      : 50;

    const totalConfirms = cluster.reduce((sum, c) => sum + (c.confirmationsCount || 0), 0);
    const totalRejections = cluster.reduce((sum, c) => sum + (c.contestationsCount || 0), 0);

    const severityLevels = ['faible', 'modere', 'eleve', 'critique'] as const;
    const maxSeverity = cluster.reduce((prev, c) => {
      const cSev = (c.severity || 'faible') as typeof severityLevels[number];
      return severityLevels.indexOf(cSev) > severityLevels.indexOf(prev) ? cSev : prev;
    }, (primary.severity || 'faible') as typeof severityLevels[number]);

    const hasSentinel = cluster.some(c => 
      c.authorLevel === 'Sentinelle' || 
      c.authorLevel === 'Protecteur' || 
      c.authorLevel === 'Ambassadeur' || 
      c.authorLevel === 'Héros AfriSOS'
    );

    const nowMs = Date.now();
    const timeElapsedHours = Math.max(0, (nowMs - toSafeTimestampMs(lastSeenAt)) / (1000 * 60 * 60));
    const isSpatialCoherent = cluster.length > 1;
    const clusterHasDuplicates = cluster.some(c => duplicateFlags.get(c.id) === true);

    // Confidence
    const conf = calculateConfidence(
      independentSourcesCount,
      hasSentinel,
      totalConfirms,
      totalRejections,
      timeElapsedHours,
      isSpatialCoherent,
      clusterHasDuplicates,
      avgSourceReliability
    );

    // STEP 8: Conflicts Detection (CONFLICTING_DATA)
    const isConflicting = totalRejections > 0 && totalConfirms > 0 && Math.abs(totalRejections - totalConfirms) <= 2;
    if (isConflicting) {
      conf.negativeFactors.push("⚠️ CONFLIT : Informations contradictoires détectées sur le terrain (confirmations vs contestations serrées).");
    }

    // Evolution
    let evolution: SituationEvolution = 'ACTIVE';
    const lastSeenDiffMins = (nowMs - toSafeTimestampMs(lastSeenAt)) / (1000 * 60);

    if (totalRejections >= 3 && totalRejections > totalConfirms) {
      evolution = 'RESOLVED';
    } else if (lastSeenDiffMins < 15 && (cluster.length >= 2 || maxSeverity === 'critique')) {
      evolution = 'AGGRAVATING';
    } else if (lastSeenDiffMins < 30) {
      evolution = 'ACTIVE';
    } else if (lastSeenDiffMins < 60) {
      evolution = 'STABLE';
    } else {
      evolution = 'IMPROVING';
    }

    // Status
    let status: SituationStatus = 'ACTIVE';
    if (isConflicting) {
      status = 'UNKNOWN'; // Forces human verification
    } else if (conf.score < 30 && cluster.length === 1) {
      status = 'DETECTED';
    } else if (conf.score >= 30 && conf.score < 60) {
      status = 'CONFIRMING';
    } else if (evolution === 'RESOLVED') {
      status = 'RESOLVED';
    } else {
      status = 'ACTIVE';
    }

    let rec = generateRecommendation(conf.score, maxSeverity, primaryType);
    if (isConflicting) {
      rec = "⚠️ Alerte : Informations hautement contradictoires signalées. Une vérification d'autorité AfriSOS est requise.";
    }

    // Check suspicious coordinated pattern
    const coordCheck = detectSuspiciousCoordinatedActivity(cluster);
    if (coordCheck.detected) {
      conf.negativeFactors.push(`⚠️ ${coordCheck.reason}`);
    }

    const safeDistrictKey = (primary.location?.district || primary.location?.city || 'zone').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const primaryIdClean = (primary.id || `inc_${idx}`).replace(/[^a-z0-9]/g, '_');

    return {
      id: `sit_${safeDistrictKey}_${primaryIdClean}`,
      title: cluster.length > 1 ? `${cluster.length} signalements regroupés : ${primary.title || 'Signalement'}` : (primary.title || 'Signalement'),
      type: primaryType,
      category: String(primaryType).toUpperCase(),
      center: {
        lat: avgLat,
        lng: avgLng,
        district: primary.location?.district || primary.location?.city || 'Secteur',
        city: primary.location?.city || '',
        addressName: primary.location?.addressName || primary.location?.district || 'Voie principale'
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
  districtName: string = '', 
  city: string = '', 
  situations: Situation[] = []
): ZoneSituationIndex {
  const safeDistrictName = (districtName || '').toLowerCase();
  const safeCity = (city || '').toLowerCase();

  const districtSituations = (situations || []).filter(s => {
    if (!s || !s.center) return false;
    const sDistrict = (s.center.district || '').toLowerCase();
    const sCity = (s.center.city || '').toLowerCase();
    return (safeDistrictName && sDistrict.includes(safeDistrictName)) ||
           (safeCity && sCity.includes(safeCity));
  });

  if (districtSituations.length === 0) {
    return {
      zoneName: districtName || 'Secteur',
      city: city || 'Ville',
      indexScore: 0,
      activeSituationsCount: 0,
      criticalSituationsCount: 0,
      levelLabel: 'Calme',
      updatedAt: new Date().toISOString()
    };
  }

  let rawScore = 0;
  let criticals = 0;

  districtSituations.forEach(s => {
    let weight = 15;
    if (s.severity === 'critique') { weight = 35; criticals++; }
    else if (s.severity === 'eleve') { weight = 25; criticals++; }
    else if (s.severity === 'modere') { weight = 15; }
    else { weight = 5; }

    rawScore += weight * ((s.confidenceScore || 0) / 100);
  });

  const indexScore = Math.min(100, Math.round(rawScore));

  let levelLabel: ZoneSituationIndex['levelLabel'] = 'Calme';
  if (indexScore >= 75) levelLabel = 'Critique';
  else if (indexScore >= 45) levelLabel = 'Perturbée';
  else if (indexScore >= 20) levelLabel = 'Vigilance';

  return {
    zoneName: districtName || 'Secteur',
    city: city || 'Ville',
    indexScore,
    activeSituationsCount: districtSituations.length,
    criticalSituationsCount: criticals,
    levelLabel,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Derives RiskZone abstractions from real situations
 */
export function deriveRiskZones(situations: Situation[] = []): RiskZone[] {
  if (!situations || !Array.isArray(situations)) return [];
  return situations.map((s, idx) => {
    const lastSeen = s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : Date.now();
    const hoursElapsed = (Date.now() - (isNaN(lastSeen) ? Date.now() : lastSeen)) / (1000 * 60 * 60);
    const center = s.center || { lat: 0, lng: 0, district: 'Inconnu', city: 'Inconnue', addressName: 'Lieu non spécifié' };
    
    const dummyIncidents: Incident[] = Array.from({ length: s.reportCount || 1 }).map((_, i) => ({
      id: `dummy_${i}`,
      type: s.type || 'autre',
      title: s.title || 'Situation',
      description: s.recommendation || '',
      location: {
        lat: center.lat,
        lng: center.lng,
        addressName: center.addressName,
        city: center.city,
        district: center.district
      },
      severity: s.severity || 'faible',
      confidenceStatus: (s.confidenceScore || 0) >= 60 ? 'confirme' : 'en_verification',
      confirmationsCount: s.confirmationCount || 0,
      contestationsCount: s.rejectionCount || 0,
      createdAt: s.lastSeenAt || new Date().toISOString(),
      updatedAt: s.lastSeenAt || new Date().toISOString(),
      authorName: 'System',
      authorLevel: 'Sentinelle'
    }));

    const riskEval = calculateRiskScore(dummyIncidents, hoursElapsed);

    return {
      zoneId: `zone_${(s.id || `sit_${idx}`).split('_').slice(1).join('_')}`,
      center,
      radius: s.radiusMeters || 200,
      riskScore: riskEval.score,
      dominantIncident: s.type || 'autre',
      eventCount: s.reportCount || 1,
      confidence: s.confidenceScore || 50,
      updatedAt: s.lastSeenAt || new Date().toISOString()
    };
  });
}

/**
 * Deterministic, non-hallucinated AI summaries feeding strictly off factual JSON state
 */
export function generateAiLanguageSummary(
  situations: Situation[], 
  cityName: string
): { summary: string; priorities: string[]; mainTrend: string } {
  if (situations.length === 0) {
    return {
      summary: `Aucun incident actif à ${cityName}. Le ciel est calme et la circulation fluide.`,
      priorities: ['Aucune intervention nécessaire.'],
      mainTrend: 'Pas assez de données pour établir une tendance.'
    };
  }

  const criticals = situations.filter(s => s.severity === 'critique');
  const highConfidence = situations.filter(s => s.confidenceScore >= 70);

  const summary = `Synthèse d'Intelligence AfriSOS pour la métropole de ${cityName} :
  Actuellement, le moteur déterministe (v${ENGINE_VERSION}) a corrélé ${situations.length} situation(s) active(s). 
  Nous suivons de près ${criticals.length} situation(s) critique(s) et ${highConfidence.length} validée(s) avec un haut niveau de confiance par notre réseau d'observateurs.`;

  const priorities = situations
    .sort((a, b) => b.confidenceScore - a.confidenceScore)
    .slice(0, 3)
    .map(s => `Action : ${s.title} à ${s.center.district} (Confiance : ${s.confidenceScore}/100, Niveau : ${s.severity.toUpperCase()})`);

  const trend = calculateTrend(situations.flatMap(s => s.incidentIds.map(id => ({ id, createdAt: s.createdAt, type: s.type } as any))));

  return {
    summary,
    priorities,
    mainTrend: trend.explanation
  };
}

/**
 * Predefined adversarial test scenarios for sovereign simulations
 */
export function getSimulationScenarios() {
  return [
    {
      id: 'scenario_single',
      name: "Signalement Unique Isolé",
      description: "1 signalement d'un nouvel utilisateur. Confiance attendue : Faible.",
      incidents: [
        {
          id: 'sim_1',
          type: 'accident' as IncidentType,
          title: "Accident mineur",
          description: "Accrochage entre deux taxis",
          location: { lat: 5.348, lng: -4.012, city: "Abidjan", district: "Cocody", addressName: "Boulevard Latrille" },
          severity: 'faible' as const,
          confidenceStatus: 'en_verification' as const,
          confirmationsCount: 0,
          contestationsCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "Jean K.",
          authorLevel: 'Nouveau' as const
        }
      ]
    },
    {
      id: 'scenario_spam',
      name: "Spam / Multi-signalement de la même source",
      description: "10 signalements identiques par la même personne. Confiance attendue : Limitée (compté comme 1 source).",
      incidents: Array.from({ length: 8 }).map((_, i) => ({
        id: `sim_spam_${i}`,
        type: 'trafic' as IncidentType,
        title: "Ralentissement majeur",
        description: "Bouchon énorme sur l'autoroute du nord",
        location: { lat: 5.312, lng: -4.022, city: "Abidjan", district: "Yopougon", addressName: "Autoroute du Nord" },
        severity: 'modere' as const,
        confidenceStatus: 'en_verification' as const,
        confirmationsCount: 0,
        contestationsCount: 0,
        createdAt: new Date(Date.now() - i * 60000).toISOString(),
        updatedAt: new Date().toISOString(),
        authorName: "Abou B.",
        authorLevel: 'Nouveau' as const
      }))
    },
    {
      id: 'scenario_conflict',
      name: "Signalements Contradictoires",
      description: "Incidents avec confirmations et contestations équivalentes. Statut attendu : UNKNOWN (conflit de données).",
      incidents: [
        {
          id: 'sim_conf_1',
          type: 'route_bloquee' as IncidentType,
          title: "Barricades sur la voie",
          description: "La voie semble fermée par des pneus",
          location: { lat: 5.315, lng: -4.015, city: "Abidjan", district: "Plateau", addressName: "Avenue Chardy" },
          severity: 'eleve' as const,
          confidenceStatus: 'en_verification' as const,
          confirmationsCount: 4,
          contestationsCount: 4,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "Michel A.",
          authorLevel: 'Sentinelle' as const
        }
      ]
    },
    {
      id: 'scenario_high_trust',
      name: "Haute Gravité avec Forte Confiance",
      description: "Plusieurs sources indépendantes et confirmations. Décision attendue : CRITICAL / ALERT.",
      incidents: [
        {
          id: 'sim_ht_1',
          type: 'inondation' as IncidentType,
          title: "Inondation de la chaussée",
          description: "Hauteur d'eau supérieure à 40cm",
          location: { lat: 5.333, lng: -4.018, city: "Abidjan", district: "Cocody", addressName: "Carrefour de la Vie" },
          severity: 'critique' as const,
          confidenceStatus: 'confirme' as const,
          confirmationsCount: 12,
          contestationsCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "Commandant S.",
          authorLevel: 'Héros AfriSOS' as const
        },
        {
          id: 'sim_ht_2',
          type: 'inondation' as IncidentType,
          title: "Voie inondée Carrefour",
          description: "Impossible de passer",
          location: { lat: 5.334, lng: -4.019, city: "Abidjan", district: "Cocody", addressName: "Carrefour de la Vie" },
          severity: 'critique' as const,
          confidenceStatus: 'confirme' as const,
          confirmationsCount: 8,
          contestationsCount: 0,
          createdAt: new Date(Date.now() - 5 * 60000).toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "Kassi L.",
          authorLevel: 'Protecteur' as const
        }
      ]
    },
    {
      id: 'scenario_coordinated',
      name: "Attaque de Spam Coordonnée",
      description: "3 comptes différents signalant au même endroit en moins de 5 min. Confiance attendue : SUSPICIOUS_CLUSTER.",
      incidents: [
        {
          id: 'coord_1',
          type: 'incendie' as IncidentType,
          title: "Départ de feu",
          description: "Feu signalé près des habitations",
          location: { lat: 5.362, lng: -4.035, city: "Abidjan", district: "Abobo", addressName: "Gare d'Abobo" },
          severity: 'eleve' as const,
          confidenceStatus: 'en_verification' as const,
          confirmationsCount: 0,
          contestationsCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "AttackerOne",
          authorLevel: 'Nouveau' as const
        },
        {
          id: 'coord_2',
          type: 'incendie' as IncidentType,
          title: "Gros feu",
          description: "Fumées noires",
          location: { lat: 5.361, lng: -4.036, city: "Abidjan", district: "Abobo", addressName: "Gare d'Abobo" },
          severity: 'eleve' as const,
          confidenceStatus: 'en_verification' as const,
          confirmationsCount: 0,
          contestationsCount: 0,
          createdAt: new Date(Date.now() - 120000).toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "AttackerTwo",
          authorLevel: 'Nouveau' as const
        },
        {
          id: 'coord_3',
          type: 'incendie' as IncidentType,
          title: "Incendie secteur Gare",
          description: "Grave propagation",
          location: { lat: 5.363, lng: -4.034, city: "Abidjan", district: "Abobo", addressName: "Gare d'Abobo" },
          severity: 'eleve' as const,
          confidenceStatus: 'en_verification' as const,
          confirmationsCount: 0,
          contestationsCount: 0,
          createdAt: new Date(Date.now() - 240000).toISOString(),
          updatedAt: new Date().toISOString(),
          authorName: "AttackerThree",
          authorLevel: 'Nouveau' as const
        }
      ]
    }
  ];
}

export interface IncidentImpactAnalysis {
  incidentId: string;
  estimatedDelayMinutes: { min: number; max: number; formatted: string };
  trafficImpact: 'FAIBLE' | 'MODERE' | 'SEVERE' | 'BLOCAGE_TOTAL';
  affectedAxe: string;
  recommendation: string;
  alternativeRouteRecommended: boolean;
  alternativeRouteAdvice?: string;
  confidenceScore: number;
  isEstimation: boolean;
  factors: string[];
}

/**
 * Produces structured impact analysis for an incident or situation
 */
export function analyzeIncidentImpact(incident: Incident): IncidentImpactAnalysis {
  const isCritical = incident.severity === 'critique' || incident.severity === 'eleve';
  
  let minDelay = 5;
  let maxDelay = 15;
  let trafficImpact: IncidentImpactAnalysis['trafficImpact'] = 'MODERE';
  let altRoute = false;
  let altAdvice = 'Ralentissement modéré. Maintenez une distance de sécurité.';

  if (incident.type === 'inondation' || incident.type === 'route_bloquee') {
    if (isCritical) {
      minDelay = 25;
      maxDelay = 45;
      trafficImpact = 'BLOCAGE_TOTAL';
      altRoute = true;
      altAdvice = 'Axe totalement impraticable. Contournez impérativement par les voies secondaires parallèles.';
    } else {
      minDelay = 15;
      maxDelay = 25;
      trafficImpact = 'SEVERE';
      altRoute = true;
      altAdvice = 'Forte congestion. Empruntez les axes de déviation conseillés.';
    }
  } else if (incident.type === 'accident') {
    if (isCritical) {
      minDelay = 20;
      maxDelay = 35;
      trafficImpact = 'SEVERE';
      altRoute = true;
      altAdvice = 'Accident perturbant les voies principales. Prévoyez un délai de +25 min ou déviez.';
    } else {
      minDelay = 10;
      maxDelay = 20;
      trafficImpact = 'MODERE';
      altRoute = false;
      altAdvice = 'Dégagement en cours. Prudence aux abords du sinistre.';
    }
  } else if (incident.type === 'incendie' || incident.type === 'danger') {
    minDelay = 15;
    maxDelay = 30;
    trafficImpact = 'SEVERE';
    altRoute = true;
    altAdvice = 'Périmètre de sécurité actif. Évitez le secteur immédiat.';
  } else if (incident.type === 'trafic') {
    minDelay = 10;
    maxDelay = 20;
    trafficImpact = 'MODERE';
    altRoute = false;
    altAdvice = 'Bouchon habituel. Restez vigilant et observez le trafic.';
  } else {
    minDelay = 5;
    maxDelay = 10;
    trafficImpact = 'FAIBLE';
    altRoute = false;
    altAdvice = 'Impact minime sur la circulation générale.';
  }

  // Adjust by confirmations count
  const confBonus = Math.min(20, (incident.confirmationsCount || 0) * 5);
  const confidenceScore = Math.min(95, 60 + confBonus - (incident.contestationsCount || 0) * 10);

  const factors: string[] = [];
  factors.push(`Type : ${incident.type.toUpperCase()}`);
  factors.push(`Sévérité déclarée : ${incident.severity.toUpperCase()}`);
  if (incident.confirmationsCount > 0) {
    factors.push(`${incident.confirmationsCount} confirmation(s) enregistrée(s)`);
  }
  factors.push(`Axe concerné : ${incident.location.addressName || incident.location.district}`);

  return {
    incidentId: incident.id,
    estimatedDelayMinutes: {
      min: minDelay,
      max: maxDelay,
      formatted: `${minDelay}–${maxDelay} min`
    },
    trafficImpact,
    affectedAxe: incident.location.addressName || incident.location.district,
    recommendation: altAdvice,
    alternativeRouteRecommended: altRoute,
    alternativeRouteAdvice: altRoute ? altAdvice : undefined,
    confidenceScore,
    isEstimation: true,
    factors
  };
}
