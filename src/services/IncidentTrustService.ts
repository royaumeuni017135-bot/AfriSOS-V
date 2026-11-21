import { Incident } from '../types';
import { auth } from '../config/firebase';

export interface TrustEvaluation {
  score: number; // 0 to 100
  status: 'en_verification' | 'probable' | 'confirme' | 'resolu' | 'rejete';
  statusLabel: string;
  color: string;
  independentConfirmations: number;
  factors: {
    baseScore: number;
    confirmationsBonus: number;
    mediaBonus: number;
    authorReputationBonus: number;
    temporalPenalty: number;
    moderatorBonus: number;
  };
}

export function calculateIncidentTrust(incident: Incident): TrustEvaluation {
  let confirms = incident.confirmationsCount ?? 0;
  let contests = incident.contestationsCount || 0;

  // Règle « sur place » : quand le serveur l'a activée pour ce signalement, seuls les votes vérifiés
  // (confirmations des Sentinelles incluses) comptent dans le taux de confiance.
  if (incident.onSiteRule === true) {
    const okConfirm = new Set(incident.verifiedConfirmerIds || []);
    const sentinels = new Set(incident.sentinelConfirmerIds || []);
    const okContest = new Set(incident.verifiedContesterIds || []);
    confirms = (incident.confirmerIds || []).filter(id => okConfirm.has(id) || sentinels.has(id)).length;
    contests = (incident.contesterIds || []).filter(id => okContest.has(id)).length;
  }

  // 1. Base Score from net confirmations
  let baseScore = 30; // Base score upon creation
  const netConfirms = Math.max(0, confirms - (contests * 2));
  const confirmationsBonus = Math.min(40, netConfirms * 12);

  // 2. Media bonus
  const mediaBonus = incident.mediaUrl ? 15 : 0;

  // 3. Author Level reputation bonus
  let authorReputationBonus = 5;
  if (incident.authorLevel === 'Observateur') authorReputationBonus = 8;
  if (incident.authorLevel === 'Éclaireur') authorReputationBonus = 12;
  if (incident.authorLevel === 'Sentinelle') authorReputationBonus = 15;
  if (incident.authorLevel === 'Protecteur') authorReputationBonus = 18;
  if (incident.authorLevel === 'Ambassadeur' || incident.authorLevel === 'Héros AfriSOS') authorReputationBonus = 20;

  // 4. Temporal penalty (if older than 12h and still unconfirmed)
  const ageMs = Date.now() - new Date(incident.createdAt).getTime();
  const ageHours = ageMs / (1000 * 60 * 60);
  let temporalPenalty = 0;
  if (ageHours > 12 && confirms < 3) {
    temporalPenalty = Math.min(25, Math.floor((ageHours - 12) * 1.5));
  }

  // 5. Moderator bonus / Status check
  let moderatorBonus = 0;
  if (incident.confidenceStatus === 'confirme') {
    moderatorBonus = 25;
  }

  let totalScore = baseScore + confirmationsBonus + mediaBonus + authorReputationBonus + moderatorBonus - temporalPenalty;
  totalScore = Math.max(5, Math.min(100, totalScore));

  // Determine status
  let status: TrustEvaluation['status'] = 'en_verification';
  let statusLabel = 'À vérifier';
  let color = 'text-amber-400 bg-amber-500/20 border-amber-500/40';

  if (incident.confidenceStatus === 'rejete') {
    status = 'rejete';
    statusLabel = 'Rejeté / Inexact';
    color = 'text-red-400 bg-red-500/20 border-red-500/40';
    totalScore = 0;
  } else if (totalScore >= 75 || confirms >= 4) {
    status = 'confirme';
    statusLabel = 'Confirmé par la communauté';
    color = 'text-emerald-400 bg-emerald-500/20 border-emerald-500/40';
  } else if (totalScore >= 50 || confirms >= 2) {
    status = 'probable';
    statusLabel = 'Probable & Concordant';
    color = 'text-orange-400 bg-orange-500/20 border-orange-500/40';
  } else {
    status = 'en_verification';
    statusLabel = 'En attente de vérification';
    color = 'text-amber-400 bg-amber-500/20 border-amber-500/40';
  }

  return {
    score: totalScore,
    status,
    statusLabel,
    color,
    independentConfirmations: confirms,
    factors: {
      baseScore,
      confirmationsBonus,
      mediaBonus,
      authorReputationBonus,
      temporalPenalty,
      moderatorBonus
    }
  };
}

export function detectDuplicateIncidents(newIncident: Incident, existingIncidents: Incident[]): Incident | null {
  // Check if an existing incident of the same type is within 1.5 km and 60 minutes
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const now = new Date(newIncident.createdAt).getTime();

  for (const existing of existingIncidents) {
    if (existing.id === newIncident.id) continue;
    if (existing.type !== newIncident.type) continue;

    const existingTime = new Date(existing.createdAt).getTime();
    if (Math.abs(now - existingTime) > ONE_HOUR_MS) continue;

    // Approximate distance calculation using Haversine or simple delta
    const latDiff = Math.abs(existing.location.lat - newIncident.location.lat);
    const lngDiff = Math.abs(existing.location.lng - newIncident.location.lng);
    const approxKm = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff) * 111; // ~111km per degree

    if (approxKm <= 1.5) {
      return existing; // Found potential duplicate
    }
  }

  return null;
}

/**
 * Route serveur POST /api/admin/incidents/:id/mark-false réservée au fondateur.
 * Applique le verdict souverain 'FALSE' (Admin SDK) et recalcule le score de confiance de l'auteur.
 */
export async function markIncidentAsFalse(incidentId: string): Promise<{ success: boolean; error?: string }> {
  const cleanId = String(incidentId || '').trim();
  if (!cleanId) return { success: false, error: 'Identifiant incident requis' };

  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch(`/api/admin/incidents/${encodeURIComponent(cleanId)}/mark-false`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { success: true };
  } catch (err: any) {
    console.warn(`[markIncidentAsFalse] Erreur réseau pour ${cleanId}:`, err);
    return { success: false, error: err?.message || 'Erreur réseau' };
  }
}
