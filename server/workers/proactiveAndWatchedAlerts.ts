import type { Express } from "express";
import type express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { evaluateProactiveAlerts, notifyWatchedPlacesForIncident } from "../workers/proactiveAlertWorker";

export interface ProactiveAndWatchedAlertsRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  getFounderUids: (currentAuthUser?: any) => Promise<Set<string>>;
  getVapidKeys: () => any;
  notifyWatchedRateLimitStore: Map<string, number[]>;
}

export function registerProactiveAndWatchedAlertsRoutes(app: Express, deps: ProactiveAndWatchedAlertsRoutesDeps) {
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const getFounderUids = (...a: any[]): any => (deps.getFounderUids as any)(...a);

  // Route d'administration pour déclencher manuellement l'évaluation proactive
  app.post("/api/admin/workers/trigger-proactive-alerts", async (req, res) => {
    try {
      const founderAuth = await verifyFounderAuth(req);
      if (!founderAuth.authorized) {
        res.status(403).json({ error: founderAuth.error || "403 Forbidden : Ce compte n'a pas les droits Fondateur." });
        return;
      }
      const result = await evaluateProactiveAlerts(deps.getAdminDb(), deps.getVapidKeys());
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: publicErrorMessage(err, "Erreur interne") });
    }
  });

  // Route déclenchée lors de la création d'un nouvel incident pour notifier les utilisateurs ayant un lieu surveillé à <= 2 km
  app.post("/api/incidents/notify-watched-places", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        res.status(401).json({ success: false, error: "Authentification requise." });
        return;
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      const uid = authUser.uid;

      // Rate limit : 10 requêtes par heure par uid
      const nowMs = Date.now();
      const windowMs = 60 * 60 * 1000;
      let userLog = deps.notifyWatchedRateLimitStore.get(uid) || [];
      userLog = userLog.filter(t => nowMs - t < windowMs);
      if (userLog.length >= 10) {
        return res.status(429).json({ success: false, error: "Trop de requêtes. Veuillez patienter une heure." });
      }
      userLog.push(nowMs);
      deps.notifyWatchedRateLimitStore.set(uid, userLog);

      if (!deps.getAdminDb()) {
        res.json({ success: true, checkedPlaces: 0, notificationsCreated: 0, pushSent: 0 });
        return;
      }

      const { incidentId } = req.body || {};
      const targetId = String(incidentId || "").trim();
      if (!targetId) {
        res.status(400).json({ success: false, error: "Identifiant d'incident requis." });
        return;
      }

      // L'incident doit EXISTER dans Firestore. Transaction pour watchedPlacesNotifiedAt
      const result = await deps.getAdminDb().runTransaction(async (transaction) => {
        const docRef = deps.getAdminDb()!.collection("incidents").doc(targetId);
        const snap = await transaction.get(docRef);

        if (!snap.exists) {
          throw new Error("NOT_FOUND");
        }
        const incidentData = snap.data();
        if (!incidentData) throw new Error("NOT_FOUND");

        // Seul l'auteur de l'incident (authorId == uid) ou le fondateur peut déclencher la notification
        const isAuthor = incidentData.authorId === uid;
        const founderUids = await getFounderUids(authUser);
        const isFounder = founderUids.has(uid);

        if (!isAuthor && !isFounder) {
          throw new Error("FORBIDDEN");
        }

        // Une seule fois par incident
        if (incidentData.watchedPlacesNotifiedAt) {
          throw new Error("ALREADY_NOTIFIED");
        }

        transaction.update(docRef, {
          watchedPlacesNotifiedAt: FieldValue.serverTimestamp()
        });

        return { id: snap.id, ...(incidentData as any) };
      });

      const notifyResult = await notifyWatchedPlacesForIncident(deps.getAdminDb(), deps.getVapidKeys(), {
        id: result.id,
        type: result.type,
        title: result.title,
        description: result.description,
        severity: result.severity,
        lat: result.location?.lat ?? result.lat,
        lng: result.location?.lng ?? result.lng,
        location: result.location
      });

      res.json({ success: true, ...notifyResult });
    } catch (err: any) {
      if (err.message === "NOT_FOUND") {
        return res.status(404).json({ success: false, error: "Incident introuvable." });
      }
      if (err.message === "FORBIDDEN") {
        return res.status(403).json({ success: false, error: "Accès refusé." });
      }
      if (err.message === "ALREADY_NOTIFIED") {
        return res.status(400).json({ success: false, error: "Notifications déjà envoyées pour cet incident." });
      }

      console.warn("[Notify Watched Places Route Error]:", err?.message || err);
      res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur interne") });
    }
  });
}
