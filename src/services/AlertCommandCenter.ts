import { Alert, AlertAudit, Incident, IncidentType, LocationCoordinates, SentinelRole, NotificationItem } from '../types';
import { AlertRepository } from '../repositories/AlertRepository';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { ProtectedTripRepository } from '../repositories/ProtectedTripRepository';
import { calculateDistanceMeters, correlateIncidentsIntoSituations, evaluateAlert } from './IntelligenceService';
import { NotificationService } from './NotificationService';
import { auth } from '../config/firebase';


export const ENGINE_VERSION = 'AFRISOS_ALERT_ENGINE_1.0';

// Centralised threshold settings
export const ALERT_POLICY_THRESHOLD = {
  CRITICAL_RISK: 80,
  CRITICAL_CONFIDENCE: 70,
  HIGH_RISK: 60,
  HIGH_CONFIDENCE: 55,
  MEDIUM_RISK: 40,
  MEDIUM_CONFIDENCE: 40,
  DUPLICATE_RADIUS_METERS: 1500, // 1.5km
  DUPLICATE_TIME_MS: 90 * 60 * 1000, // 90 minutes
  NOTIFICATION_COOLDOWN_MS: 15 * 60 * 1000, // 15 mins cooldown per zone/type
};

// Simple in-memory cache for anti-flood cooldowns
const notificationCooldownMap = new Map<string, number>();

/**
 * 4 — ALERT POLICY
 * Rules mapping scores to operational levels
 */
export class AlertPolicy {
  static evaluateIncidentCluster(incidents: Incident[]): {
    decision: 'NO_ALERT' | 'OBSERVE' | 'VERIFY' | 'CREATE_ALERT' | 'PENDING_REVIEW';
    level: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    riskScore: number;
    confidenceScore: number;
    reason: string;
  } {
    if (incidents.length === 0) {
      return {
        decision: 'NO_ALERT',
        level: 'LOW',
        riskScore: 0,
        confidenceScore: 0,
        reason: 'Aucun incident pour l\'évaluation.'
      };
    }

    // 1. Calculate Risk Score based on severity and incident types
    let riskScore = 10;
    const severities = incidents.map(i => i.severity);
    if (severities.includes('critique')) {
      riskScore = 85;
    } else if (severities.includes('eleve')) {
      riskScore = 65;
    } else if (severities.includes('modere')) {
      riskScore = 40;
    }

    // 2. Calculate Confidence Score based on number of sources, confirmations, and Sentinel authors
    let confidenceScore = 20;
    const confirmations = incidents.reduce((acc, curr) => acc + curr.confirmationsCount, 0);
    const contestations = incidents.reduce((acc, curr) => acc + curr.contestationsCount, 0);
    const distinctAuthors = new Set(incidents.map(i => i.authorId || i.authorName)).size;
    const hasSentinel = incidents.some(i => i.authorLevel === 'Sentinelle' || i.authorLevel === 'Protecteur' || i.authorLevel === 'Ambassadeur' || i.authorLevel === 'Héros AfriSOS');

    confidenceScore += distinctAuthors * 15;
    confidenceScore += confirmations * 5;
    confidenceScore -= contestations * 15;
    if (hasSentinel) confidenceScore += 25;

    confidenceScore = Math.max(10, Math.min(100, confidenceScore));

    // 3. Centralized decision policy mapping
    if (riskScore >= ALERT_POLICY_THRESHOLD.CRITICAL_RISK) {
      if (confidenceScore >= ALERT_POLICY_THRESHOLD.CRITICAL_CONFIDENCE) {
        return {
          decision: 'CREATE_ALERT',
          level: 'CRITICAL',
          riskScore,
          confidenceScore,
          reason: `RISQUE MAXIMUM CONFIRMÉ : Gravité critique (${riskScore}/100) corroborée par une confiance solide (${confidenceScore}/100).`
        };
      } else {
        return {
          decision: 'PENDING_REVIEW',
          level: 'CRITICAL',
          riskScore,
          confidenceScore,
          reason: `ALERTE CRITIQUE SUSPECTE : Risque très élevé (${riskScore}/100) mais confiance insuffisante (${confidenceScore}/100). Revue humaine requise.`
        };
      }
    }

    if (riskScore >= ALERT_POLICY_THRESHOLD.HIGH_RISK) {
      if (confidenceScore >= ALERT_POLICY_THRESHOLD.HIGH_CONFIDENCE) {
        return {
          decision: 'CREATE_ALERT',
          level: 'HIGH',
          riskScore,
          confidenceScore,
          reason: `ALERTE ACTUELLE ÉLEVÉE : Cohérence de risque élevé (${riskScore}/100) et de bonne confiance (${confidenceScore}/100).`
        };
      } else {
        return {
          decision: 'PENDING_REVIEW',
          level: 'HIGH',
          riskScore,
          confidenceScore,
          reason: `VÉRIFICATION NÉCESSAIRE : Fort soupçon d'incident grave mais niveau de preuve faible.`
        };
      }
    }

    if (riskScore >= ALERT_POLICY_THRESHOLD.MEDIUM_RISK) {
      if (confidenceScore >= ALERT_POLICY_THRESHOLD.MEDIUM_CONFIDENCE) {
        return {
          decision: 'CREATE_ALERT',
          level: 'MEDIUM',
          riskScore,
          confidenceScore,
          reason: `RISQUE MODÉRÉ COMPORTEMENTAL : Événement valide nécessitant une information locale.`
        };
      } else {
        return {
          decision: 'OBSERVE',
          level: 'MEDIUM',
          riskScore,
          confidenceScore,
          reason: `Surveillance locale passive d'un incident de risque modéré non vérifié.`
        };
      }
    }

    return {
      decision: 'NO_ALERT',
      level: 'LOW',
      riskScore,
      confidenceScore,
      reason: `Risque faible ou insignifiant détecté. Aucun déclenchement d'alerte.`
    };
  }
}

const INCIDENT_TYPE_FR_LABELS: Record<string, string> = {
  accident: 'Accident de circulation',
  incendie: 'Incendie',
  inondation: 'Inondation',
  route_bloquee: 'Route bloquée',
  trafic: 'Embouteillage / Trafic dense',
  coupure: 'Coupure (Eau / Électricité)',
  danger: 'Danger / Urgence sécurité',
  autre: 'Incident signalé'
};

/**
 * 1 — ALERT ENGINE
 * Core orchestrator for ingestion and processing
 */
export class AlertEngine {
  /**
   * Vérifie la proximité entre un nouvel incident et chaque "Lieu surveillé" (rayon 2 km par défaut)
   * et déclenche la notification Firestore + Push Web côté serveur pour tous les utilisateurs.
   */
  static evaluateWatchedPlacesForIncident(newIncident: Incident): void {
    try {
      const incLat = newIncident?.location?.lat;
      const incLng = newIncident?.location?.lng;
      if (typeof incLat !== 'number' || typeof incLng !== 'number') return;

      const watchedPlaces = ProtectedTripRepository.getFavoritePlaces();
      const baseTypeLabel = INCIDENT_TYPE_FR_LABELS[newIncident.type] || newIncident.type || 'Incident';
      const incidentTypeLabel = newIncident.title && !newIncident.title.toLowerCase().includes(baseTypeLabel.toLowerCase())
        ? `${baseTypeLabel} (${newIncident.title})`
        : baseTypeLabel;

      watchedPlaces.forEach(place => {
        if (place.active === false) return;
        const placeLat = typeof place.lat === 'number' ? place.lat : place.point?.lat;
        const placeLng = typeof place.lng === 'number' ? place.lng : place.point?.lng;
        if (typeof placeLat !== 'number' || typeof placeLng !== 'number') return;

        const radiusKm = typeof place.alertRadiusKm === 'number' && place.alertRadiusKm > 0 ? place.alertRadiusKm : 2;
        const distanceMeters = calculateDistanceMeters(incLat, incLng, placeLat, placeLng);
        const distanceKm = distanceMeters / 1000;

        if (distanceKm <= radiusKm) {
          const placeName = (place.customName || place.point?.name || place.label || 'Lieu surveillé').trim();
          const safeIncidentId = String(newIncident.id).replace(/[^a-zA-Z0-9_-]/g, '_');
          const safePlaceId = String(place.id).replace(/[^a-zA-Z0-9_-]/g, '_');
          const deterministicId = `notif_watched_${safeIncidentId}_${safePlaceId}`;

          const existing = NotificationRepository.getAll().some(n => n.id === deterministicId);
          if (!existing) {
            NotificationRepository.add({
              id: deterministicId,
              title: `📍 Lieu surveillé : ${placeName}`,
              message: `⚠️ Incident signalé près de votre lieu surveillé ${placeName} : ${incidentTypeLabel}`,
              type: 'alert',
              severity: newIncident.severity || 'modere',
              incidentId: newIncident.id,
              iconName: 'MapPin',
              metadata: {
                isWatchedPlaceAlert: true,
                placeId: place.id,
                placeName,
                distanceKm: Number(distanceKm.toFixed(2)),
                alertRadiusKm: radiusKm,
                incidentId: newIncident.id,
                incidentType: newIncident.type
              }
            });
          }
        }
      });

      // Déclenchement asynchrone côté serveur (Firestore + Web Push VAPID pour tous les citoyens concernés)
      if (typeof window !== 'undefined' && auth?.currentUser) {
        auth.currentUser.getIdToken().then(token => {
          fetch('/api/incidents/notify-watched-places', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              incidentId: newIncident.id,
              incident: {
                id: newIncident.id,
                type: newIncident.type,
                title: newIncident.title,
                description: newIncident.description,
                severity: newIncident.severity,
                location: newIncident.location
              }
            })
          }).catch(() => {});
        }).catch(() => {});
      }
    } catch (err) {
      console.warn('[AlertEngine] Watched places evaluation warning:', err);
    }
  }

  static processNewIncident(newIncident: Incident, allIncidents: Incident[]): {
    alertCreated: boolean;
    alertModified: boolean;
    alert?: Alert;
    message: string;
  } {
    // 0 — Évaluation immédiate des Lieux Surveillés (< 2 km par défaut)
    this.evaluateWatchedPlacesForIncident(newIncident);

    const activeAlerts = AlertRepository.getActive();
    const nowStr = new Date().toISOString();

    // 19 & 37 — ANTI-SPAM & DEDUPLICATION (AGGREGATION)
    // Check if there is an active alert of the same type within 1.5km and 1.5 hours
    const duplicateAlert = activeAlerts.find(alert => {
      if (alert.type !== newIncident.type) return false;
      if (alert.status !== 'ACTIVE' && alert.status !== 'PENDING_REVIEW') return false;

      const distance = calculateDistanceMeters(
        alert.location.lat, alert.location.lng,
        newIncident.location.lat, newIncident.location.lng
      );
      const timeDiff = Math.abs(new Date(alert.createdAt).getTime() - new Date(newIncident.createdAt).getTime());

      return distance <= ALERT_POLICY_THRESHOLD.DUPLICATE_RADIUS_METERS && timeDiff <= ALERT_POLICY_THRESHOLD.DUPLICATE_TIME_MS;
    });

    if (duplicateAlert) {
      // Aggregate into existing alert
      const updatedSourceEventIds = Array.from(new Set([...duplicateAlert.sourceEventIds, newIncident.id]));
      
      // Bump confidenceScore slightly due to multi-source reports
      const newConfidence = Math.min(100, duplicateAlert.confidenceScore + 10);
      
      const updatedAlert: Partial<Alert> = {
        sourceEventIds: updatedSourceEventIds,
        confidenceScore: newConfidence,
        updatedAt: nowStr,
        description: duplicateAlert.description + `\n[Mise à jour community] Signalement supplémentaire corroboré à ${newIncident.location.addressName || 'proximité'}.`
      };

      AlertRepository.updateAlert(duplicateAlert.alertId, updatedAlert);

      // Audit Log
      AlertRepository.addAudit({
        actorId: 'system',
        actorRole: 'FOUNDER',
        action: 'UPDATE',
        alertId: duplicateAlert.alertId,
        reason: `Agrégation anti-doublon d'un nouveau signalement (${newIncident.id}) dans l'alerte existante.`,
        details: `Distance: <1.5km. Confiance réévaluée à ${newConfidence}%.`
      });

      // Dispatch alert update notification
      const fullUpdatedAlert = { ...duplicateAlert, ...updatedAlert } as Alert;
      AlertDispatcher.dispatch(fullUpdatedAlert, 'UPDATE');

      return {
        alertCreated: false,
        alertModified: true,
        alert: fullUpdatedAlert,
        message: `Signalement agrégé dans l'alerte existante ${duplicateAlert.alertId} (Anti-doublon actif).`
      };
    }

    // Evaluate cluster of near incidents
    const cluster = allIncidents.filter(i => {
      if (i.type !== newIncident.type) return false;
      const dist = calculateDistanceMeters(
        i.location.lat, i.location.lng,
        newIncident.location.lat, newIncident.location.lng
      );
      return dist <= ALERT_POLICY_THRESHOLD.DUPLICATE_RADIUS_METERS;
    });

    const policy = AlertPolicy.evaluateIncidentCluster(cluster);

    if (policy.decision === 'CREATE_ALERT' || policy.decision === 'PENDING_REVIEW') {
      const isCritical = policy.level === 'CRITICAL';
      // Sensitive events or low confidence go to PENDING_REVIEW (Rule N°7)
      const alertStatus: Alert['status'] = policy.decision === 'PENDING_REVIEW' ? 'PENDING_REVIEW' : 'ACTIVE';

      const expiresMs = Date.now() + 4 * 60 * 60 * 1000; // 4 hours longevity
      const newAlert: Alert = {
        alertId: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        type: newIncident.type,
        severity: isCritical ? 'critique' : (policy.level === 'HIGH' ? 'eleve' : 'modere'),
        status: alertStatus,
        title: `${isCritical ? '🚨 ALERTE CRITIQUE' : '⚠️ ALERTE AFRI-SOS'} : ${newIncident.title}`,
        description: newIncident.description,
        sourceEventIds: cluster.map(i => i.id),
        sourceClusterIds: [],
        riskScore: policy.riskScore,
        confidenceScore: policy.confidenceScore,
        location: newIncident.location,
        radius: cluster.length > 1 ? 400 : 200,
        createdAt: nowStr,
        updatedAt: nowStr,
        expiresAt: new Date(expiresMs).toISOString(),
        createdBy: newIncident.authorId || newIncident.authorName || 'system',
        engineVersion: ENGINE_VERSION,
        simulation: false,
        acknowledgedCount: 0
      };

      AlertRepository.addAlert(newAlert);

      // Audit Log
      AlertRepository.addAudit({
        actorId: 'system',
        actorRole: 'FOUNDER',
        action: 'CREATE',
        alertId: newAlert.alertId,
        reason: `Création de l'alerte en statut [${alertStatus}] suite au signalement ${newIncident.id}`,
        details: policy.reason
      });

      if (alertStatus === 'ACTIVE') {
        AlertDispatcher.dispatch(newAlert, 'CREATE');
      } else {
        // Send internal notification to Founder Center
        NotificationRepository.add({
          title: '🚨 Alerte en attente de validation',
          message: `Une alerte potentielle [${newAlert.type.toUpperCase()}] à ${newAlert.location.district} est en cours de modération.`,
          type: 'system',
          incidentId: newIncident.id
        });
      }

      return {
        alertCreated: true,
        alertModified: false,
        alert: newAlert,
        message: `Nouvelle alerte créée avec le statut ${alertStatus}.`
      };
    }

    return {
      alertCreated: false,
      alertModified: false,
      message: `Aucun niveau de risque suffisant détecté pour déclencher une alerte : ${policy.reason}`
    };
  }
}

/**
 * 5 — ALERT LIFECYCLE
 * State machine manager for secure transitions
 */
export class AlertLifecycle {
  static validateAlert(
    alertId: string,
    actorId: string,
    actorRole: SentinelRole,
    approve: boolean,
    reason: string
  ): { success: boolean; message: string; alert?: Alert } {
    // 16 — RBAC Validation
    if (actorRole !== 'FOUNDER' && actorRole !== 'LEAD_SENTINEL') {
      return { success: false, message: 'REFUS : Seul le Fondateur ou un Modérateur en Chef peut valider des alertes.' };
    }

    const alert = AlertRepository.getAll().find(a => a.alertId === alertId);
    if (!alert) {
      return { success: false, message: 'Alerte introuvable.' };
    }

    if (alert.status !== 'PENDING_REVIEW') {
      return { success: false, message: `L'alerte n'est pas en attente de revue. Statut actuel: ${alert.status}` };
    }

    const nowStr = new Date().toISOString();
    if (approve) {
      const updated: Partial<Alert> = {
        status: 'ACTIVE',
        validatedBy: actorId,
        updatedAt: nowStr
      };
      const alerts = AlertRepository.updateAlert(alertId, updated);
      const fullUpdated = alerts.find(a => a.alertId === alertId);

      // Log Audit
      AlertRepository.addAudit({
        actorId,
        actorRole,
        action: 'VALIDATE',
        alertId,
        reason: `Alerte approuvée officiellement par ${actorRole}. Motif : ${reason}`,
        details: 'Statut mis à jour vers ACTIVE.'
      });

      if (fullUpdated) {
        AlertDispatcher.dispatch(fullUpdated, 'CREATE');
      }

      return { success: true, message: 'Alerte validée et publiée en temps réel avec succès !', alert: fullUpdated };
    } else {
      const updated: Partial<Alert> = {
        status: 'CANCELLED',
        validatedBy: actorId,
        updatedAt: nowStr
      };
      const alerts = AlertRepository.updateAlert(alertId, updated);
      const fullUpdated = alerts.find(a => a.alertId === alertId);

      // Log Audit
      AlertRepository.addAudit({
        actorId,
        actorRole: 'FOUNDER', // Cast securely
        action: 'REJECT',
        alertId,
        reason: `Alerte rejetée par la modération. Motif : ${reason}`,
        details: 'Statut mis à jour vers CANCELLED.'
      });

      return { success: true, message: 'Alerte rejetée et archivée.', alert: fullUpdated };
    }
  }

  static resolveAlert(
    alertId: string,
    actorId: string,
    actorRole: SentinelRole,
    reason: string
  ): { success: boolean; message: string; alert?: Alert } {
    if (actorRole !== 'FOUNDER' && actorRole !== 'LEAD_SENTINEL' && actorRole !== 'SENIOR_SENTINEL') {
      return { success: false, message: 'REFUS : Droits insuffisants pour clore cette alerte.' };
    }

    const alert = AlertRepository.getAll().find(a => a.alertId === alertId);
    if (!alert) return { success: false, message: 'Alerte introuvable.' };

    const nowStr = new Date().toISOString();
    const updated: Partial<Alert> = {
      status: 'RESOLVED',
      resolvedBy: actorId,
      updatedAt: nowStr
    };

    const alerts = AlertRepository.updateAlert(alertId, updated);
    const fullUpdated = alerts.find(a => a.alertId === alertId);

    // Log Audit
    AlertRepository.addAudit({
      actorId,
      actorRole,
      action: 'RESOLVE',
      alertId,
      reason: `Alerte résolue officiellement par l'autorité. Justification : ${reason}`
    });

    if (fullUpdated) {
      AlertDispatcher.dispatch(fullUpdated, 'RESOLVE');
    }

    return { success: true, message: 'Alerte clôturée et marquée comme résolue.', alert: fullUpdated };
  }

  static cancelAlert(
    alertId: string,
    actorId: string,
    actorRole: SentinelRole,
    reason: string
  ): { success: boolean; message: string; alert?: Alert } {
    if (actorRole !== 'FOUNDER' && actorRole !== 'LEAD_SENTINEL') {
      return { success: false, message: 'REFUS : Seuls le Fondateur et les administrateurs peuvent annuler une alerte.' };
    }

    const alert = AlertRepository.getAll().find(a => a.alertId === alertId);
    if (!alert) return { success: false, message: 'Alerte introuvable.' };

    const nowStr = new Date().toISOString();
    const updated: Partial<Alert> = {
      status: 'CANCELLED',
      updatedAt: nowStr
    };

    const alerts = AlertRepository.updateAlert(alertId, updated);
    const fullUpdated = alerts.find(a => a.alertId === alertId);

    // Log Audit
    AlertRepository.addAudit({
      actorId,
      actorRole,
      action: 'CANCEL',
      alertId,
      reason: `Annulation manuelle de l'alerte. Motif : ${reason}`
    });

    return { success: true, message: 'Alerte annulée et désactivée.', alert: fullUpdated };
  }

  static acknowledgeAlert(alertId: string, userId: string): { success: boolean; count: number } {
    const alert = AlertRepository.getAll().find(a => a.alertId === alertId);
    if (!alert) return { success: false, count: 0 };

    const currentAck = alert.acknowledgedCount || 0;
    const updated: Partial<Alert> = {
      acknowledgedCount: currentAck + 1
    };

    AlertRepository.updateAlert(alertId, updated);

    // Add audit trail for the acknowledgement
    AlertRepository.addAudit({
      actorId: userId,
      actorRole: 'USER',
      action: 'ACKNOWLEDGE',
      alertId,
      reason: `Prise de connaissance communautaire par l'utilisateur ${userId}.`
    });

    return { success: true, count: currentAck + 1 };
  }
}

/**
 * 18 — ALERT NOTIFICATION SERVICE
 * Intelligent dispatcher with flood control cooldowns
 */
export class AlertNotificationService {
  static shouldNotify(alert: Alert): boolean {
    const cooldownKey = `${alert.location.district || 'global'}_${alert.type}`;
    const lastNotified = notificationCooldownMap.get(cooldownKey) || 0;
    const now = Date.now();

    if (now - lastNotified < ALERT_POLICY_THRESHOLD.NOTIFICATION_COOLDOWN_MS) {
      console.warn(`[Anti-Flood] Cooldown actif pour ${cooldownKey}. Notification masquée.`);
      return false;
    }

    // Update cooldown timestamp
    notificationCooldownMap.set(cooldownKey, now);
    return true;
  }

  static createNotificationPayload(alert: Alert, actionType: 'CREATE' | 'UPDATE' | 'RESOLVE'): Omit<NotificationItem, 'id' | 'timeAgo' | 'read'> {
    const severityIcon = alert.severity === 'critique' ? '🔥' : '⚠️';
    let title = '';
    let message = '';
    let iconName = 'AlertTriangle';

    if (actionType === 'CREATE') {
      title = `${severityIcon} ALERTE SÉCURITÉ : ${alert.title}`;
      message = `${alert.description} (Lieu: ${alert.location.addressName || alert.location.district}). Restez vigilants.`;
      iconName = alert.severity === 'critique' ? 'Skull' : 'AlertOctagon';
    } else if (actionType === 'UPDATE') {
      title = `🔄 MISE À JOUR : Alerte à ${alert.location.district}`;
      message = `De nouvelles informations sont disponibles : ${alert.description}`;
      iconName = 'RefreshCw';
    } else if (actionType === 'RESOLVE') {
      title = `✅ FIN D'ALERTE : ${alert.location.district}`;
      message = `La situation d'alerte [${alert.type.toUpperCase()}] est désormais sous contrôle. Merci pour votre collaboration.`;
      iconName = 'CheckCircle';
    }

    return {
      title,
      message,
      type: 'alert',
      iconName,
      incidentId: alert.sourceEventIds[0] || undefined
    };
  }
}

/**
 * ALERT DISPATCHER
 * Responsible for delivering PWA and internal feed notifications
 */
export class AlertDispatcher {
  static dispatch(alert: Alert, actionType: 'CREATE' | 'UPDATE' | 'RESOLVE') {
    // 18 — Smart flood control check
    if (actionType === 'CREATE' && !AlertNotificationService.shouldNotify(alert)) {
      return;
    }

    const payload = AlertNotificationService.createNotificationPayload(alert, actionType);
    
    let finalType: NotificationItem['type'] = 'alert';
    if (actionType === 'UPDATE') {
      finalType = 'alert_update';
    } else if (actionType === 'RESOLVE') {
      finalType = 'alert_resolved';
    }

    // Add to unified Notification Service
    NotificationService.dispatchNotification({
      title: payload.title,
      message: payload.message,
      type: finalType,
      severity: alert.severity,
      alertId: alert.alertId,
      iconName: payload.iconName,
      incidentId: payload.incidentId
    });

    // PWA Push Notification simulation log
    console.log(`[PWA Push Dispatcher] Alerte envoyée aux abonnés de la zone ${alert.location.district || 'toutes'}`, payload);
  }
}
