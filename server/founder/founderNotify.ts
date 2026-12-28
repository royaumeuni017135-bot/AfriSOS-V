import type express from "express";
import type { Express } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import webpush from "web-push";

/**
 * Prévenir le Fondateur : alerte SOS (notification) et nouvelle suggestion / bug signalé.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface FounderNotifyDeps {
  getAdminDb: () => any;
  getVapidKeys: () => any;
  founderUid: string;
  isBackgroundJobsDisabled: boolean;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (...args: any[]) => any;
  triggerFounderSosPushWithDeduplication: (...args: any[]) => Promise<any>;
  /** Limite durable (Firestore) : résiste aux redémarrages du serveur. Renvoie true si l'appel est autorisé. */
  rateLimit?: (scope: string, subject: string, max: number, windowMs: number) => Promise<boolean>;
}

export function registerFounderNotifyRoutes(app: Express, deps: FounderNotifyDeps) {
  // Sécurité F6 : Authentification et rate-limiter plafonnant à 5 notifications push Fondateur par jour et par uid
  const requireAuthForFounderSos = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }
    (req as any).authUser = authUser;
    next();
  };

  const founderSosNotifyRateLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, // 24 heures (1 jour)
    max: 5, // Maximum 5 notifications push Fondateur par jour et par uid
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const uid = (req as any).authUser?.uid;
      if (uid) return `founder_sos_uid_${uid}`;
      return `founder_sos_ip_${ipKeyGenerator(req.ip || '')}`;
    },
    handler: (_req, res) => {
      res.setHeader("Retry-After", "86400");
      res.status(429).json({
        success: false,
        error: "Limite quotidienne atteinte : maximum 5 notifications push Fondateur par jour par utilisateur.",
        retryAfterSec: 86400
      });
    }
  });

  // 7b. POST /api/sos/notify-founder (Dedicated authenticated route to guarantee founder SOS push regardless of SMS/contacts state)
  // Limite durable (Firestore) quand elle est fournie ; sinon repli sur la limite en mémoire ci-dessus.
  const founderSosDurableLimiter = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!deps.rateLimit) return founderSosNotifyRateLimiter(req, res, next);
    const uid = (req as any).authUser?.uid;
    const subject = uid ? `uid_${uid}` : `ip_${ipKeyGenerator(req.ip || "")}`;
    let allowed = false;
    try { allowed = await deps.rateLimit("founder_sos_notify", subject, 5, 24 * 60 * 60 * 1000); } catch { allowed = false; }
    if (!allowed) {
      res.setHeader("Retry-After", "86400");
      res.status(429).json({ success: false, error: "Limite quotidienne atteinte : maximum 5 notifications push Fondateur par jour par utilisateur.", retryAfterSec: 86400 });
      return;
    }
    next();
  };

  app.post("/api/sos/notify-founder", requireAuthForFounderSos, founderSosDurableLimiter, async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = (req as any).authUser;

    const { sosId, shareId: bodyShareId } = req.body || {};
    if (!sosId) {
      res.status(400).json({ error: "sosId manquant." });
      return;
    }

    try {
      if (!adminDb) {
        res.status(500).json({ error: "Base de données non disponible." });
        return;
      }

      const sosDocRef = adminDb.collection("sosAlerts").doc(sosId);
      const sosSnap = await sosDocRef.get();
      if (!sosSnap.exists) {
        res.status(404).json({ error: "Alerte SOS introuvable." });
        return;
      }

      const sosData = sosSnap.data();
      if (sosData?.userId !== authUser.uid) {
        res.status(403).json({ error: "Vous n'êtes pas l'auteur de ce SOS." });
        return;
      }

      const shareId = bodyShareId || sosData?.shareId;
      const shareUrl = shareId
        ? `https://afrisos.online/s/${shareId}`
        : `https://afrisos.online/?route=sos_monitoring&sosId=${sosId}`;

      const founderNotified = await deps.triggerFounderSosPushWithDeduplication(sosId, sosData, shareUrl, 'REST_TRIGGER');
      res.status(200).json({ success: true, founderNotified });
    } catch (err: any) {
      console.error("[Notify Founder SOS error]:", err);
      res.status(500).json({ error: "Erreur serveur lors de la notification du fondateur." });
    }
  });

  // 7c. POST /api/suggestions/notify-founder (Route authentifiée pour notifier le fondateur suprême d'une nouvelle suggestion)
  const suggestionNotifyRateLimitStore = new Map<string, number[]>();

  function checkSuggestionNotifyRateLimit(uid: string): boolean {
    const nowMs = Date.now();
    const windowMs = 60 * 60 * 1000; // 1 heure
    let userLog = suggestionNotifyRateLimitStore.get(uid) || [];
    userLog = userLog.filter(t => nowMs - t < windowMs);
    if (userLog.length >= 5) {
      return false;
    }
    userLog.push(nowMs);
    suggestionNotifyRateLimitStore.set(uid, userLog);
    return true;
  }

  const requireAuthForSuggestion = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }
    (req as any).authUser = authUser;
    next();
  };

  app.post("/api/suggestions/notify-founder", requireAuthForSuggestion, async (req, res) => {
    const adminDb = deps.getAdminDb();
    const vapidKeys = deps.getVapidKeys();
    const isBackgroundJobsDisabled = deps.isBackgroundJobsDisabled;
    const FOUNDER_UID = deps.founderUid;
    const authUser = (req as any).authUser;
    if (deps.rejectIfEmailUnverified(res, authUser)) return;
    const uid = authUser.uid;

    if (!checkSuggestionNotifyRateLimit(uid)) {
      return res.status(429).json({
        success: false,
        error: "Trop de requêtes. Limite de 5 notifications par heure atteinte."
      });
    }

    const rawFeedbackId = req.body?.feedbackId || req.body?.suggestionId;
    const cleanFeedbackId = typeof rawFeedbackId === "string" ? rawFeedbackId.trim() : "";
    if (!cleanFeedbackId) {
      return res.status(400).json({ success: false, error: "Identifiant feedbackId/suggestionId obligatoire." });
    }

    if (!adminDb) {
      return res.status(500).json({ success: false, error: "Base de données non disponible." });
    }

    try {
      // Vérification stricte côté serveur : le document doit exister dans afrisos_feedbacks et appartenir à l'appelant
      const feedbackDocRef = adminDb.collection("afrisos_feedbacks").doc(cleanFeedbackId);
      const feedbackSnap = await feedbackDocRef.get();
      if (!feedbackSnap.exists) {
        return res.status(404).json({ success: false, error: "Élément introuvable." });
      }

      const docData = feedbackSnap.data();
      if (!docData) {
        return res.status(404).json({ success: false, error: "Données de l'élément introuvables." });
      }

      const ownerUid = String(docData.userId || docData.createdBy || docData.authorId || "").trim();
      if (ownerUid !== uid) {
        return res.status(403).json({ success: false, error: "Vous n'êtes pas l'auteur de cet élément." });
      }

      // Idempotence : si le fondateur a déjà été notifié pour ce document, ne pas renvoyer
      if (docData.notifiedFounderAt) {
        return res.status(200).json({
          success: true,
          alreadyNotified: true,
          message: "Le fondateur a déjà été notifié pour cet élément."
        });
      }

      // Lecture du type côté serveur (BUG vs SUGGESTION) - jamais depuis le body
      const rawType = String(docData.type || "").toUpperCase();
      const isBug = rawType === "BUG";

      const notifType = isBug ? "BUG_REPORTED" : "SUGGESTION_CREATED";
      const notifTitle = isBug ? "🐞 Nouveau bug signalé" : "💡 Nouvelle suggestion";
      const notifMessage = isBug
        ? "Un nouveau dysfonctionnement a été signalé."
        : "Une nouvelle suggestion a été envoyée.";
      const pushBody = isBug
        ? "Un membre a signalé un dysfonctionnement sur AfriSOS."
        : "Un membre a envoyé une nouvelle suggestion sur AfriSOS.";

      const founderUid = FOUNDER_UID;
      const notifId = `notif_feedback_${cleanFeedbackId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      const nowIso = new Date().toISOString();

      const notifDoc = {
        id: notifId,
        type: notifType,
        title: notifTitle,
        message: notifMessage,
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        metadata: {
          feedbackId: cleanFeedbackId,
          suggestionId: cleanFeedbackId,
          feedbackType: isBug ? "BUG" : "SUGGESTION",
          isFeedbackNotification: true,
          authorName: docData.userName || "Citoyen AfriSOS"
        }
      };

      // Marquage idempotence sur le document principal
      await feedbackDocRef.update({
        notifiedFounderAt: nowIso
      }).catch(() => {});

      // Écrit la notification in-app dans la collection dédiée au fondateur (ne pollue pas l'Inbox citoyenne)
      await adminDb.collection("founder_notifications").doc(notifId).set({
        ...notifDoc,
        metadata: {
          ...notifDoc.metadata,
          targetRole: "FOUNDER"
        }
      }, { merge: true });

      // Envoi Push Web VAPID au téléphone du fondateur
      let founderPushed = false;
      if (vapidKeys && vapidKeys.publicKey && vapidKeys.privateKey && !isBackgroundJobsDisabled) {
        try {
          const tokensSnap = await adminDb.collection("users").doc(founderUid).collection("push_tokens").get();
          if (!tokensSnap.empty) {
            webpush.setVapidDetails(vapidKeys.subject, vapidKeys.publicKey, vapidKeys.privateKey);
            const targetUrl = `/?route=founder_feedback&feedbackId=${encodeURIComponent(cleanFeedbackId)}`;
            const pushPayload = JSON.stringify({
              title: notifTitle,
              body: pushBody,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `afrisos_notif_feedback_${cleanFeedbackId}`,
              data: {
                url: targetUrl,
                route: "founder_feedback",
                feedbackId: cleanFeedbackId,
                ...notifDoc.metadata
              }
            });
            for (const tokenDoc of tokensSnap.docs) {
              const sub = tokenDoc.data();
              if (sub && sub.endpoint && sub.keys) {
                await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, pushPayload).catch(() => {});
                founderPushed = true;
              }
            }
          }
        } catch (pushErr) {
          console.warn("[Feedback Notify Founder Push Error]:", pushErr);
        }
      }

      return res.status(200).json({
        success: true,
        alreadyNotified: false,
        notificationId: notifId,
        founderPushed
      });
    } catch (err: any) {
      console.error("[Notify Founder Feedback Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors du traitement de la notification." });
    }
  });
}
