import { Firestore } from "firebase-admin/firestore";
import webpush from "web-push";
import { RaphaelMemory } from "../../src/types/raphaelMemory";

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

/**
 * MOTEUR D'ANALYSE PROACTIVE DE RAPHAËL (AfriSOS V2.0)
 * Évalue périodiquement les contextes utilisateurs (RaphaelMemory)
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

  if (!adminDb) return result;

  try {
    const now = Date.now();
    const fourHoursAgo = new Date(now - 4 * 60 * 60 * 1000).toISOString();

    // 1. Récupération des incidents actifs non résolus
    const incidentsSnap = await adminDb.collection("incidents")
      .where("status", "!=", "RESOLVED")
      .get();

    const activeCriticalIncidents: Array<{
      id: string;
      title: string;
      description: string;
      district: string;
      city: string;
      severity: string;
      type: string;
    }> = [];

    incidentsSnap.forEach((doc) => {
      const data = doc.data();
      const createdAt = data.createdAt || '';
      const isSevere = data.severity === 'eleve' || data.severity === 'critique';
      const isHazard = (data.type || '').toLowerCase().match(/(inondation|accident|agression|blocage|incendie|eboulement|manifestation)/);

      if ((isSevere || isHazard) && (!createdAt || createdAt >= fourHoursAgo)) {
        activeCriticalIncidents.push({
          id: doc.id,
          title: data.title || data.description?.slice(0, 45) || 'Incident en cours',
          description: data.description || '',
          district: (data.district || data.communeId || data.location?.addressName || '').toLowerCase(),
          city: (data.city || data.location?.city || '').toLowerCase(),
          severity: data.severity || 'modere',
          type: data.type || 'INCIDENT'
        });
      }
    });

    if (activeCriticalIncidents.length === 0) {
      return result;
    }

    result.matchedIncidents = activeCriticalIncidents.length;

    // 2. Parcourir les mémoires enregistrées dans users/{uid}/raphaelMemory
    const memorySnap = await adminDb.collectionGroup("raphaelMemory").get();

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

    if (result.alertsSent > 0) {
      console.log(`[Proactive Alerts Worker] ${result.alertsSent} notification(s) envoyée(s) pour ${result.scannedUsers} utilisateur(s) scanné(s).`);
    }
  } catch (err: any) {
    console.error("[Proactive Alerts Worker Error]:", err?.message || err);
  }

  return result;
}
