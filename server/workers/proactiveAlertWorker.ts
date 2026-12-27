import { Firestore, FieldValue } from "firebase-admin/firestore";
import webpush from "web-push";
import { RaphaelMemory } from "../../src/types/raphaelMemory";
import { shouldScanRaphaelMemory } from "./memoryScanThrottle";

export interface ProactiveAlertResult {
  scannedUsers: number;
  alertsSent: number;
  matchedIncidents: number;
  timestamp: string;
}

/**
 * Envoie une notification Web Push proactive ciblée à un citoyen spécifique
 */
export async function sendUserProactivePushNotification(
  adminDb: Firestore,
  vapidKeys: { subject: string; publicKey: string; privateKey: string },
  userId: string,
  title: string,
  body: string,
  notifData: any = {}
): Promise<{ success: boolean; sentCount: number }> {
  if (process.env.DISABLE_BACKGROUND_JOBS === "true") {
    return { success: true, sentCount: 0 };
  }
  if (!adminDb || !vapidKeys || !vapidKeys.publicKey || !vapidKeys.privateKey) {
    return { success: false, sentCount: 0 };
  }

  try {
    webpush.setVapidDetails(
      vapidKeys.subject,
      vapidKeys.publicKey,
      vapidKeys.privateKey
    );

    const tokensSnap = await adminDb.collection("users").doc(userId).collection("push_tokens").get();
    if (tokensSnap.empty) {
      return { success: false, sentCount: 0 };
    }

    const payload = JSON.stringify({
      title,
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: `raphael_proactive_${notifData.incidentId || Date.now()}`,
      renotify: true,
      vibrate: [200, 100, 200],
      type: "PROACTIVE_ALERT",
      data: notifData
    });

    let sentCount = 0;
    const expiredDocIds: string[] = [];

    for (const tDoc of tokensSnap.docs) {
      const d = tDoc.data();
      if (d?.endpoint && d?.keys?.p256dh && d?.keys?.auth) {
        try {
          await webpush.sendNotification(
            {
              endpoint: d.endpoint,
              keys: { p256dh: d.keys.p256dh, auth: d.keys.auth }
            },
            payload,
            {
              TTL: 180,
              urgency: 'high',
              vapidDetails: {
                subject: vapidKeys.subject,
                publicKey: vapidKeys.publicKey,
                privateKey: vapidKeys.privateKey
              }
            }
          );
          sentCount++;
        } catch (pushErr: any) {
          const code = pushErr?.statusCode || pushErr?.status;
          if (code === 404 || code === 410) {
            expiredDocIds.push(tDoc.id);
          }
        }
      }
    }

    // Nettoyage des tokens expirés
    for (const expiredId of expiredDocIds) {
      adminDb.collection("users").doc(userId).collection("push_tokens").doc(expiredId).delete().catch(() => {});
    }

    return { success: sentCount > 0, sentCount };
  } catch (err: any) {
    console.warn(`[Proactive Push Error pour ${userId}]:`, err?.message || err);
    return { success: false, sentCount: 0 };
  }
}

export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Rayon terrestre en km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const INCIDENT_TYPE_LABELS: Record<string, string> = {
  accident: "Accident de circulation",
  incendie: "Incendie",
  inondation: "Inondation",
  route_bloquee: "Route bloquée",
  trafic: "Embouteillage / Trafic dense",
  coupure: "Coupure (Eau / Électricité)",
  danger: "Danger / Urgence sécurité",
  agression: "Agression / Insécurité",
  autre: "Incident signalé"
};

export function formatIncidentTypeLabel(type?: string, title?: string): string {
  const cleanType = (type || "").trim().toLowerCase();
  const baseLabel = INCIDENT_TYPE_LABELS[cleanType] || (type ? String(type) : "Incident");
  if (title && title.trim() && !title.toLowerCase().includes(baseLabel.toLowerCase())) {
    return `${baseLabel} (${title.trim()})`;
  }
  return baseLabel;
}

export interface WatchedPlaceIncidentInput {
  id: string;
  type?: string;
  title?: string;
  description?: string;
  severity?: string;
  authorId?: string;
  lat?: number;
  lng?: number;
  location?: {
    lat?: number;
    lng?: number;
    city?: string;
    district?: string;
    addressName?: string;
  };
}

export interface WatchedPlaceNotificationResult {
  checkedPlaces: number;
  notificationsCreated: number;
  pushSent: number;
  matchedPlaceIds: string[];
}

/**
 * Vérifie la distance entre un nouvel incident et CHAQUE "lieu surveillé" (favoritePlaces)
 * enregistré par les utilisateurs dans Firestore.
 * Si l'incident survient dans un rayon de 2 km (ou alertRadiusKm configuré),
 * crée une notification réelle dans Firestore (users/{uid}/notifications) et envoie un Web Push VAPID.
 */
let isProactiveAlertsRunning = false;

export function getIsProactiveAlertsRunning(): boolean {
  return isProactiveAlertsRunning;
}

export function resetProactiveAlertsRunningForTest(): void {
  isProactiveAlertsRunning = false;
  lastMemoryScan = null;
}

export async function notifyWatchedPlacesForIncident(
  adminDb: Firestore | null,
  vapidKeys: { subject: string; publicKey: string; privateKey: string } | null,
  incident: WatchedPlaceIncidentInput,
  cachedPlaces?: any[]
): Promise<WatchedPlaceNotificationResult> {
  const summary: WatchedPlaceNotificationResult = {
    checkedPlaces: 0,
    notificationsCreated: 0,
    pushSent: 0,
    matchedPlaceIds: []
  };

  if (!adminDb || !incident || !incident.id) return summary;

  const incLat = typeof incident.lat === "number" ? incident.lat : incident.location?.lat;
  const incLng = typeof incident.lng === "number" ? incident.lng : incident.location?.lng;

  if (typeof incLat !== "number" || typeof incLng !== "number" || isNaN(incLat) || isNaN(incLng)) {
    return summary;
  }

  try {
    let placesDocs: any[] = [];
    if (cachedPlaces && Array.isArray(cachedPlaces)) {
      placesDocs = cachedPlaces;
    } else {
      const placesSnap = await adminDb.collectionGroup("favoritePlaces").get();
      placesDocs = placesSnap.docs;
    }
    if (!placesDocs || placesDocs.length === 0) return summary;

    const incidentTypeLabel = formatIncidentTypeLabel(incident.type, incident.title);

    for (const placeDoc of placesDocs) {
      const placeData = typeof placeDoc.data === "function" ? placeDoc.data() : placeDoc;
      if (!placeData || placeData.active === false) continue;

      const ownerUid = placeData.userId || placeDoc.ref?.parent?.parent?.id;
      if (!ownerUid || ownerUid === "guest" || ownerUid === "guest_user_id") continue;

      const placeLat =
        typeof placeData.lat === "number"
          ? placeData.lat
          : typeof placeData.point?.lat === "number"
          ? placeData.point.lat
          : null;
      const placeLng =
        typeof placeData.lng === "number"
          ? placeData.lng
          : typeof placeData.point?.lng === "number"
          ? placeData.point.lng
          : null;

      if (placeLat === null || placeLng === null || isNaN(placeLat) || isNaN(placeLng)) {
        continue;
      }

      summary.checkedPlaces++;

      const radiusKm =
        typeof placeData.alertRadiusKm === "number" && placeData.alertRadiusKm > 0
          ? placeData.alertRadiusKm
          : 2; // Rayon de 2 km par défaut

      const distanceKm = calculateHaversineDistanceKm(incLat, incLng, placeLat, placeLng);
      if (distanceKm > radiusKm) continue;

      const placeId = String(placeData.id || placeDoc.id);
      const placeName = String(
        placeData.customName || placeData.point?.name || placeData.label || "Lieu surveillé"
      ).trim();

      // Identifiant déterministe pour éviter tout doublon pour un même couple (incident, lieu)
      const safeIncidentId = String(incident.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      const safePlaceId = placeId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const notifId = `notif_watched_${safeIncidentId}_${safePlaceId}`;

      const notifRef = adminDb
        .collection("users")
        .doc(ownerUid)
        .collection("notifications")
        .doc(notifId);

      const existingSnap = await notifRef.get();
      if (existingSnap.exists) {
        continue;
      }

      const notifTitle = `📍 Lieu surveillé : ${placeName}`;
      const notifMessage = `⚠️ Incident signalé près de votre lieu surveillé ${placeName} : ${incidentTypeLabel}`;
      const nowIso = new Date().toISOString();

      const notifPayload = {
        id: notifId,
        title: notifTitle,
        message: notifMessage,
        type: "alert",
        severity: incident.severity || "modere",
        incidentId: incident.id,
        iconName: "MapPin",
        read: false,
        createdAt: nowIso,
        metadata: {
          isWatchedPlaceAlert: true,
          placeId,
          placeName,
          distanceKm: Number(distanceKm.toFixed(2)),
          alertRadiusKm: radiusKm,
          incidentId: incident.id,
          incidentType: incident.type || "autre"
        }
      };

      await notifRef.set(notifPayload);
      summary.notificationsCreated++;
      summary.matchedPlaceIds.push(placeId);

      if (vapidKeys) {
        const pushRes = await sendUserProactivePushNotification(
          adminDb,
          vapidKeys,
          ownerUid,
          notifTitle,
          notifMessage,
          {
            url: "/?route=notifications",
            route: "notifications",
            incidentId: incident.id,
            placeId,
            placeName,
            isWatchedPlaceAlert: true
          }
        );
        if (pushRes.success) {
          summary.pushSent += pushRes.sentCount;
        }
      }
    }
  } catch (err: any) {
    console.warn("[WatchedPlaces Geofencing Warning]:", err?.message || err);
  }

  return summary;
}

function getIncidentTimestampMs(data: any): number | null {
  if (data?.createdAt) {
    const t = new Date(data.createdAt).getTime();
    if (!isNaN(t)) return t;
  }
  const alt = data?.timestamp || data?.updatedAt || data?.date;
  if (alt) {
    const t = typeof alt === "number" ? alt : new Date(alt).getTime();
    if (!isNaN(t)) return t;
  }
  return null;
}

let lastMemoryScan: { ids: Set<string>; at: number } | null = null;
let proactivePermDeniedUntil = 0; // pause de 30 min après un refus de droits, puis nouvel essai

/**
 * MOTEUR D'ANALYSE PROACTIVE DE RAPHAËL (AfriSOS V2.0)
 * Évalue périodiquement les contextes utilisateurs (RaphaelMemory) et les Lieux Surveillés
 * Croise avec les incidents en direct et déclenche des notifications préventives.
 */
export async function evaluateProactiveAlerts(
  adminDb: Firestore | null,
  vapidKeys: { subject: string; publicKey: string; privateKey: string } | null
): Promise<ProactiveAlertResult> {
  const result: ProactiveAlertResult = {
    scannedUsers: 0,
    alertsSent: 0,
    matchedIncidents: 0,
    timestamp: new Date().toISOString()
  };

  if (process.env.DISABLE_BACKGROUND_JOBS === "true") {
    return result;
  }

  if (!adminDb || Date.now() < proactivePermDeniedUntil) return result;

  if (isProactiveAlertsRunning) {
    console.log("[Proactive Alerts Worker] Ignoré : une exécution est déjà en cours.");
    return result;
  }

  isProactiveAlertsRunning = true;
  let totalReads = 0;

  try {
    const now = Date.now();
    const fourHoursAgoMs = now - 4 * 60 * 60 * 1000;
    const fourHoursAgo = new Date(fourHoursAgoMs).toISOString();

    // 1. Récupération bornée des incidents créés au cours des 4 dernières heures (max 300)
    const incidentsSnap = await adminDb.collection("incidents")
      .where("createdAt", ">=", fourHoursAgo)
      .limit(300)
      .get();

    totalReads += Math.max(1, incidentsSnap.docs.length);

    const candidatesForWatchedPlaces: Array<{ doc: any; data: any }> = [];
    const activeCriticalIncidents: Array<{
      id: string;
      title: string;
      description: string;
      district: string;
      city: string;
      severity: string;
      type: string;
      lat?: number;
      lng?: number;
    }> = [];

    for (const doc of incidentsSnap.docs) {
      const data = doc.data() || {};
      const incidentTimeMs = getIncidentTimestampMs(data);

      // Traiter les incidents sans createdAt UNIQUEMENT s'ils ont moins de 4 h par un autre champ fiable ; sinon les ignorer
      if (!incidentTimeMs || incidentTimeMs < fourHoursAgoMs) {
        continue;
      }

      if (data.status === "RESOLVED" || data.confidenceStatus === "resolu") {
        continue;
      }

      // Candidat pour les lieux surveillés : seulement si pas encore notifié et coordonnées valides
      if (!data.watchedPlacesNotifiedAt) {
        const lat = data.location?.lat ?? data.lat;
        const lng = data.location?.lng ?? data.lng;
        if (typeof lat === "number" && typeof lng === "number" && !isNaN(lat) && !isNaN(lng)) {
          candidatesForWatchedPlaces.push({ doc, data });
        }
      }

      const isSevere = data.severity === "eleve" || data.severity === "critique";
      const isHazard = (data.type || "")
        .toLowerCase()
        .match(/(inondation|accident|agression|blocage|incendie|eboulement|manifestation|route_bloquee|danger|coupure|trafic)/);

      if (isSevere || isHazard) {
        activeCriticalIncidents.push({
          id: doc.id,
          title: data.title || data.description?.slice(0, 45) || "Incident en cours",
          description: data.description || "",
          district: (data.district || data.communeId || data.location?.addressName || "").toLowerCase(),
          city: (data.city || data.location?.city || "").toLowerCase(),
          severity: data.severity || "modere",
          type: data.type || "INCIDENT",
          lat: data.location?.lat ?? data.lat,
          lng: data.location?.lng ?? data.lng
        });
      }
    }

    // Traitement des lieux surveillés : lire favoritePlaces UNE SEULE FOIS, et seulement si au moins un incident à traiter
    if (candidatesForWatchedPlaces.length > 0) {
      const placesSnap = await adminDb.collectionGroup("favoritePlaces").get();
      totalReads += Math.max(1, placesSnap.docs.length);
      const cachedPlacesDocs = placesSnap.docs;

      for (const { doc, data } of candidatesForWatchedPlaces) {
        if (data.watchedPlacesNotifiedAt) {
          continue;
        }

        let marked = false;
        try {
          await adminDb.runTransaction(async (transaction) => {
            const docRef = adminDb.collection("incidents").doc(doc.id);
            const snap = await transaction.get(docRef);
            totalReads++;
            if (!snap.exists) return;
            const currentData = snap.data();
            if (currentData?.watchedPlacesNotifiedAt) {
              return;
            }
            transaction.update(docRef, {
              watchedPlacesNotifiedAt: FieldValue.serverTimestamp()
            });
            marked = true;
          });
        } catch (txErr: any) {
          console.warn(`[ProactiveAlertWorker] Transaction mark warning pour ${doc.id}:`, txErr?.message || txErr);
          marked = false;
        }

        if (!marked) {
          continue;
        }

        const watchedRes = await notifyWatchedPlacesForIncident(
          adminDb,
          vapidKeys,
          {
            id: doc.id,
            type: data.type,
            title: data.title,
            description: data.description,
            severity: data.severity,
            lat: data.location?.lat ?? data.lat,
            lng: data.location?.lng ?? data.lng,
            location: data.location
          },
          cachedPlacesDocs
        );

        if (watchedRes.notificationsCreated > 0) {
          result.alertsSent += watchedRes.notificationsCreated;
        }
      }
    }

    // Si aucun incident critique pour Raphaël Memory : ne pas relire raphaelMemory
    if (activeCriticalIncidents.length === 0) {
      return result;
    }

    result.matchedIncidents = activeCriticalIncidents.length;

    const activeIds = activeCriticalIncidents.map((i) => i.id);
    if (!shouldScanRaphaelMemory(activeIds, lastMemoryScan, now)) {
      // Mêmes incidents critiques que le passage précédent, déjà traités il y a moins de 3 h : aucune relecture nécessaire.
      return result;
    }

    // 2. Parcourir les mémoires enregistrées dans users/{uid}/raphaelMemory
    const memorySnap = await adminDb.collectionGroup("raphaelMemory").get();
    totalReads += Math.max(1, memorySnap.docs.length);

    for (const memDoc of memorySnap.docs) {
      if (memDoc.id !== 'profile') continue;

      const mem = memDoc.data() as RaphaelMemory;
      const uid = mem.userId || memDoc.ref.parent.parent?.id;
      if (!uid || uid === 'guest') continue;

      result.scannedUsers++;

      // Extraction des zones clés de l'utilisateur
      const userZones: string[] = [];
      if (mem.homeZone) userZones.push(mem.homeZone.toLowerCase());
      if (mem.workZone) userZones.push(mem.workZone.toLowerCase());
      if (mem.frequentRoutes && Array.isArray(mem.frequentRoutes)) {
        mem.frequentRoutes.forEach(r => userZones.push(r.toLowerCase()));
      }

      if (userZones.length === 0) continue;

      // 3. Croisement contextuel : l'incident touche-t-il les zones de l'utilisateur ?
      const matchingIncident = activeCriticalIncidents.find((inc) => {
        return userZones.some(zone => {
          // Extraire les mots-clés significatifs (> 3 lettres)
          const keywords = zone.split(/[,\s->/]+/).filter(w => w.length > 3);
          return keywords.some(k => 
            (inc.district && inc.district.includes(k)) ||
            (inc.title && inc.title.toLowerCase().includes(k)) ||
            (inc.description && inc.description.toLowerCase().includes(k))
          );
        });
      });

      if (!matchingIncident) continue;

      // 4. Anti-flood / Cooldown : Évite les notifications répétitives pour un même incident (cooldown de 3 heures)
      const alertLogRef = adminDb.collection("users").doc(uid).collection("proactiveAlerts").doc(matchingIncident.id);
      const alertLogSnap = await alertLogRef.get();
      totalReads++;
      if (alertLogSnap.exists) {
        const lastSent = alertLogSnap.data()?.sentAt;
        if (lastSent && (now - new Date(lastSent).getTime()) < 3 * 60 * 60 * 1000) {
          continue;
        }
      }

      // 5. Formulation du message préventif de Raphaël (ton protecteur d'Abidjan)
      const alertTitle = `🚨 Raphaël veille sur toi (${mem.homeZone || 'Ton secteur'})`;
      const alertBody = `Attention l'ami : ${matchingIncident.title} signalé vers ${matchingIncident.district || 'ton trajet habituel'}. Sois vigilant et évite la zone si tu peux !`;

      if (vapidKeys) {
        const pushRes = await sendUserProactivePushNotification(
          adminDb,
          vapidKeys,
          uid,
          alertTitle,
          alertBody,
          {
            incidentId: matchingIncident.id,
            severity: matchingIncident.severity,
            type: 'RAPHAEL_PROACTIVE',
            homeZone: mem.homeZone
          }
        );

        if (pushRes.success) {
          result.alertsSent++;
        }
      }

      // Enregistrement de l'alerte pour l'anti-flood
      await alertLogRef.set({
        incidentId: matchingIncident.id,
        sentAt: new Date().toISOString(),
        title: alertTitle,
        body: alertBody
      }, { merge: true });

      // Enregistrement in-app pour que l'utilisateur la retrouve dans sa cloche de notifications
      await adminDb.collection("users").doc(uid).collection("notifications").add({
        title: alertTitle,
        message: alertBody,
        type: 'alert',
        severity: matchingIncident.severity,
        createdAt: new Date().toISOString(),
        read: false,
        data: { incidentId: matchingIncident.id, source: 'raphael_proactive' }
      }).catch(() => {});
    }

    // Passage complet terminé sans erreur : on retient ces incidents (en cas d'erreur plus haut, on réessaiera au prochain tour).
    lastMemoryScan = { ids: new Set(activeIds), at: now };

    if (result.alertsSent > 0) {
      console.log(`[Proactive Alerts Worker] ${result.alertsSent} notification(s) envoyée(s) pour ${result.scannedUsers} utilisateur(s) scanné(s).`);
    }
  } catch (err: any) {
    const msg = String(err?.message || err || "");
    if (err?.code === 7 || msg.includes("PERMISSION_DENIED")) {
      {
        console.warn("[Proactive Alerts Worker] Ignoré : Firebase Admin sans droits d'accès (FIREBASE_SERVICE_ACCOUNT manquant ou insuffisant). Nouvel essai dans 30 min.");
        proactivePermDeniedUntil = Date.now() + 30 * 60_000;
      }
    } else {
      console.error("[Proactive Alerts Worker Error]:", err?.message || err);
    }
  } finally {
    isProactiveAlertsRunning = false;
    console.log(`[Proactive Alerts Worker] Exécution terminée : ${totalReads} lectures Firestore journalisées, ${result.alertsSent} notification(s) envoyée(s).`);
  }

  return result;
}
