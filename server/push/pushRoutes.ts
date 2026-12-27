import type { Express } from "express";
import crypto from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { publicErrorMessage } from "../security/publicError";

/** Services Web Push connus (Chrome/Android, Firefox, Safari, Edge). */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
    const h = u.hostname.toLowerCase();
    const okExact = ["fcm.googleapis.com", "android.googleapis.com", "web.push.apple.com"];
    const okSuffix = [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];
    return okExact.includes(h) || okSuffix.some((suf) => h.endsWith(suf));
  } catch { return false; }
}

/**
 * Notifications push (abonnement, test, appareils), tests SMS/SOS du Fondateur.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface PushRoutesDeps {
  getAdminDb: () => any;
  getVapidKeys: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  buildSmsProvider: () => any;
  cleanSmsText: (text: string) => string;
  getFounderUids: (currentAuthUser?: any) => Promise<Set<string>>;
  normalizePhoneNumber: (phone: string) => string;
  sendFounderPushNotification: (...args: any[]) => Promise<any>;
  sendSmsGuarded: (...args: any[]) => Promise<any>;
}

export function registerPushRoutes(app: Express, deps: PushRoutesDeps) {
  // 1. VAPID Public Key Endpoint
  app.get("/api/notifications/vapid-public-key", (_req, res) => {
    const vapidKeys = deps.getVapidKeys();
    res.json({
      publicKey: vapidKeys.publicKey
    });
  });

  // 2. Register / Subscribe Push Notification Endpoint
  app.post("/api/notifications/subscribe", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise pour enregistrer un abonnement push." });
      return;
    }

    const { subscription, userAgent } = req.body || {};
    if (!subscription || !subscription.endpoint || !subscription.keys || !subscription.keys.p256dh || !subscription.keys.auth) {
      res.status(400).json({ error: "Format de subscription Web Push invalide." });
      return;
    }

    // Sécurité : seuls les vrais services de notification des navigateurs sont acceptés (évite d'envoyer des requêtes vers une adresse choisie par l'utilisateur).
    if (!isAllowedPushEndpoint(String(subscription.endpoint))) {
      res.status(400).json({ error: "Adresse d'abonnement push non reconnue." });
      return;
    }

    try {
      console.log(`[Subscribe] uid: ${authUser.uid}, début du chemin: users/${authUser.uid}/push_tokens/...`);
      const tokenId = crypto.createHash('sha256').update(subscription.endpoint).digest('hex');

      const newSub = {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime || null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
        },
        userAgent: userAgent || (req.headers['user-agent'] as string) || '',
        updatedAt: new Date().toISOString(),
      };

      if (adminDb) {
        await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).set(newSub);
        console.log(`[Subscribe] Succès écriture token pour uid: ${authUser.uid}`);
      }

      res.json({
        success: true,
        message: "Abonnement push enregistré avec succès.",
        userId: authUser.uid,
      });
    } catch (err: any) {
      console.error(`[Subscribe Error] uid: ${authUser?.uid || 'inconnu'}, erreur:`, err);
      res.status(500).json({ error: "Erreur lors de l'enregistrement de l'abonnement push." });
    }
  });

  // 3. Unsubscribe Push Notification Endpoint
  app.post("/api/notifications/unsubscribe", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise pour désinscrire l'abonnement push." });
      return;
    }

    const { endpoint } = req.body || {};
    if (!endpoint) {
      res.status(400).json({ error: "Le paramètre 'endpoint' est requis." });
      return;
    }

    try {
      const tokenId = crypto.createHash('sha256').update(endpoint).digest('hex');

      if (adminDb) {
        await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).delete();
      }

      res.json({
        success: true,
        message: "Abonnement push révoqué avec succès."
      });
    } catch (err: any) {
      console.error("[Unsubscribe API Error]:", err);
      res.status(500).json({ error: "Erreur lors de la désinscription de l'abonnement push." });
    }
  });

  // 4. Test Notification Endpoint
  app.post("/api/notifications/test", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.authenticateFirebaseRequest(req);
      if (!authUser) {
        res.status(401).json({
          success: false,
          stage: 'auth',
          error: "Authentification requise pour déclencher une notification de test."
        });
        return;
      }

      const founderUids = await deps.getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        res.status(403).json({
          success: false,
          error: "FORBIDDEN"
        });
        return;
      }

      const { emptyPayload } = req.body || {};

      const result = await deps.sendFounderPushNotification(
        "AfriSOS",
        "Les notifications AfriSOS sont maintenant activées.",
        {
          type: "system_test",
          route: "notifications",
          url: "/?route=notifications"
        },
        Boolean(emptyPayload),
        authUser
      );

      // Get the updated list of remaining devices to return to the UI
      const list: any[] = [];
      if (adminDb) {
        const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
        snap.forEach(doc => {
          const d = doc.data();
          list.push({
            id: doc.id,
            updatedAt: d.updatedAt || new Date().toISOString(),
            userAgent: d.userAgent || 'Navigateur Inconnu',
            endpoint: d.endpoint
          });
        });
      }

      const r2: any = result;
      const message = r2.disabled
        ? "Les notifications sont coupées sur ce serveur (DISABLE_BACKGROUND_JOBS=true dans Render)."
        : (r2.error === "VAPID keys missing"
          ? "Les clés de notification (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) ne sont pas réglées dans Render sur ce serveur."
          : (result.totalSubscriptions === 0
            ? "Aucun appareil enregistré dans Firestore."
            : (result.sentCount === 0
              ? "Aucun appareil n'a accepté la notification (clés VAPID différentes de celles de l'abonnement ?). Réactive les notifications sur ce site puis réessaie."
              : "Accepté par le service push ; vérifie la réception sur ton téléphone.")));

      res.status(200).json({
        success: true,
        stage: 'sent',
        sentCount: result.sentCount,
        foundersFound: result.foundersFound,
        totalSubscriptions: result.totalSubscriptions,
        cleanedExpiredCount: result.expiredCount,
        devices: list,
        message
      });
    } catch (err: any) {
      console.error("[Test Push Server Error]:", err);
      res.status(500).json({
        success: false,
        stage: 'server_exception',
        error: err?.message || "Erreur interne lors de l'envoi de la notification test."
      });
    }
  });

  // 4.5. Test SOS Notification Endpoint
  app.post("/api/notifications/test-sos", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.authenticateFirebaseRequest(req);
      if (!authUser) {
        res.status(401).json({
          success: false,
          error: "Authentification requise pour déclencher un test SOS."
        });
        return;
      }

      const founderUids = await deps.getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        res.status(403).json({
          success: false,
          error: "FORBIDDEN"
        });
        return;
      }

      const result = await deps.sendFounderPushNotification(
        "TEST SOS",
        "Test d'affichage, aucune alerte réelle",
        {
          type: "SOS",
          route: "notifications",
          url: "/?route=notifications"
        },
        false,
        authUser
      );

      res.status(200).json({
        success: true,
        sentCount: result.sentCount,
        foundersFound: result.foundersFound,
        totalSubscriptions: result.totalSubscriptions,
        message: "Test SOS envoyé aux abonnements du Fondateur."
      });
    } catch (err: any) {
      console.error("[Test SOS Server Error]:", err);
      res.status(500).json({
        success: false,
        error: err.message || "Erreur interne"
      });
    }
  });

  // 4.6. Test SMS Endpoint for Founder
  // Confidentialité : retire userEmail / verifiedBy des profils Sentinelles (lisibles publiquement).
  // Réservé au Fondateur, à lancer une seule fois. Sans danger si relancé.
  app.post("/api/founder/sentinel-profiles/purge-private-fields", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.authenticateFirebaseRequest(req);
      if (!authUser) {
        res.status(401).json({ success: false, error: "Authentification requise." });
        return;
      }
      const founderUids = await deps.getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        res.status(403).json({ success: false, error: "Accès refusé. Réservé au Fondateur." });
        return;
      }
      if (!adminDb) {
        res.status(500).json({ success: false, error: "Base de données indisponible." });
        return;
      }
      const snap = await adminDb.collection("sentinelProfiles").get();
      let cleaned = 0;
      let batch = adminDb.batch();
      let inBatch = 0;
      for (const d of snap.docs) {
        const data = d.data() || {};
        // Nom : le profil est public. Modèle des Veilleurs : « Veilleur-225-123 » devient « Sentinelle-225-123 ».
        let realPseudo = "";
        try {
          const uSnap = await adminDb.collection("users").doc(d.id).get();
          realPseudo = String(uSnap.exists ? uSnap.data()?.publicPseudo || "" : "").trim();
        } catch { /* repli ci-dessous */ }
        const publicName = /^Veilleur[\s-]/i.test(realPseudo)
          ? realPseudo.replace(/^Veilleur/i, "Sentinelle")
          : `Sentinelle ${String(data.sentinelId || d.id.slice(0, 4).toUpperCase())}`.trim();
        const nameNeedsFix = data.userName !== publicName;
        if ("userEmail" in data || "verifiedBy" in data || nameNeedsFix) {
          batch.update(d.ref, { userEmail: FieldValue.delete(), verifiedBy: FieldValue.delete(), userName: publicName });
          cleaned++;
          inBatch++;
          if (inBatch >= 400) {
            await batch.commit();
            batch = adminDb.batch();
            inBatch = 0;
          }
        }
      }
      if (inBatch > 0) await batch.commit();
      res.json({ success: true, scanned: snap.size, cleaned });
    } catch (err: any) {
      console.error("[SentinelPurge] error:", err?.message || err);
      res.status(500).json({ success: false, error: "Nettoyage impossible." });
    }
  });

  app.post("/api/sms/test", async (req, res) => {
    const adminDb = deps.getAdminDb();
    try {
      const authUser = await deps.authenticateFirebaseRequest(req);
      if (!authUser) {
        res.status(401).json({ success: false, error: "Authentification requise." });
        return;
      }
      const founderUids = await deps.getFounderUids(authUser);
      if (!founderUids.has(authUser.uid)) {
        res.status(403).json({ success: false, error: "Accès refusé. Réservé au Fondateur." });
        return;
      }

      if (!adminDb) {
        res.status(500).json({ success: false, error: "Base de données indisponible." });
        return;
      }

      const configSnap = await adminDb.collection("publicConfig").doc("system").get();
      const configData = configSnap.exists ? configSnap.data() : {};
      const smsEnabled = Boolean(configData?.smsServerEnabled);

      const testProvider = deps.buildSmsProvider();
      if (!smsEnabled || !testProvider) {
        res.status(400).json({
          success: false,
          error: "Le serveur SMS est désactivé ou les variables d'environnement sont incomplètes."
        });
        return;
      }

      const userSnap = await adminDb.collection("users").doc(authUser.uid).get();
      const userData = userSnap.data();
      const founderPhone = userData?.phone || userData?.phoneNumber || req.body?.phone;

      if (!founderPhone) {
        res.status(400).json({ success: false, error: "Numéro de téléphone du Fondateur introuvable dans son profil." });
        return;
      }

      const testMessage = deps.cleanSmsText(`[TEST] Ceci est un SMS de test du serveur AfriSOS. Systeme operationnel.`);
      const guarded = await deps.sendSmsGuarded("TEST", testProvider, deps.normalizePhoneNumber(founderPhone), testMessage, { type: 'TEST' });
      const result = { id: guarded.id || "", status: guarded.status };

      await adminDb.collection("deploymentAuditLogs").add({
        timestamp: new Date().toISOString(),
        who: authUser.email || "founder",
        action: "SMS_TEST",
        status: result.status,
        providerMessageId: result.id
      });

      res.json({
        success: guarded.sent,
        message: guarded.sent
          ? `SMS de test envoyé à ${String(founderPhone).replace(/.(?=.{2})/g, "*")}.`
          : guarded.userMessage,
        result
      });
    } catch (err: any) {
      console.error("[Test SMS Error]:", err);
      res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur serveur SMS test.") });
    }
  });

  // 5. Get List of Registered Devices for Founder
  app.get("/api/notifications/devices", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
  
    // Verify founder
    const founderUids = await deps.getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ error: "FORBIDDEN" });
      return;
    }

    try {
      const list: any[] = [];
      if (adminDb) {
        const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
        snap.forEach(doc => {
          const d = doc.data();
          list.push({
            id: doc.id,
            updatedAt: d.updatedAt || new Date().toISOString(),
            userAgent: d.userAgent || 'Navigateur Inconnu',
            endpoint: d.endpoint
          });
        });
      }
      res.json({ success: true, devices: list });
    } catch (err: any) {
      console.error("[Get Devices API Error]:", err);
      res.status(500).json({ error: "Erreur lors de la récupération des terminaux." });
    }
  });

  // 5b. Mes appareils : chaque utilisateur voit les appareils qui reçoivent SES notifications (jamais ceux d'un autre).
  app.get("/api/notifications/my-devices", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    try {
      const list: any[] = [];
      if (adminDb) {
        const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
        snap.forEach((doc: any) => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            updatedAt: String(d.updatedAt || ""),
            userAgent: String(d.userAgent || "").slice(0, 300),
          });
        });
      }
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.json({ success: true, devices: list });
    } catch (err: any) {
      console.error("[My Devices API Error]:", err);
      res.status(500).json({ error: "Erreur lors de la récupération de vos appareils." });
    }
  });

  // 6. Reset / Wipe all Devices for Founder
  app.post("/api/notifications/reset-devices", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    // Verify founder
    const founderUids = await deps.getFounderUids(authUser);
    if (!founderUids.has(authUser.uid)) {
      res.status(403).json({ error: "FORBIDDEN" });
      return;
    }

    try {
      if (adminDb) {
        // 1. Wipe current user's push_tokens
        const snap = await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").get();
        for (const doc of snap.docs) {
          await doc.ref.delete();
        }

        // 2. Wipe legacy 'founder' user document push_tokens if any
        const legacySnap = await adminDb.collection("users").doc("founder").collection("push_tokens").get();
        for (const doc of legacySnap.docs) {
          await doc.ref.delete();
        }
      
        // Also delete the main legacy 'founder' doc itself if it exists
        await adminDb.collection("users").doc("founder").delete().catch(() => {});
      }

      res.json({ success: true, message: "Tous les appareils enregistrés ont été réinitialisés." });
    } catch (err: any) {
      console.error("[Reset Devices API Error]:", err);
      res.status(500).json({ error: "Erreur lors du nettoyage de la base de données." });
    }
  });

  // 7. Delete single push token
  app.delete("/api/notifications/devices/:tokenId", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    const { tokenId } = req.params;
    if (!tokenId) {
      res.status(400).json({ error: "tokenId manquant." });
      return;
    }

    try {
      if (adminDb) {
        await adminDb.collection("users").doc(authUser.uid).collection("push_tokens").doc(tokenId).delete();
      }
      res.json({ success: true, message: "Appareil supprimé avec succès." });
    } catch (err: any) {
      console.error("[Delete Device API Error]:", err);
      res.status(500).json({ error: "Erreur de suppression." });
    }
  });
}
