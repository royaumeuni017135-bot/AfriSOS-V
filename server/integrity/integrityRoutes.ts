import type { Express } from "express";
import type express from "express";

export interface IntegrityRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, authUser: any) => boolean;
  assertModuleOperationalForCitizen: (
    req: express.Request,
    moduleId: string,
    moduleLabel?: string,
    options?: { defaultStatus?: "ACTIVE" | "COMING_SOON" | "MAINTENANCE" | "INACTIVE" | "HIDDEN" }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
}

export function registerIntegrityRoutes(app: Express, deps: IntegrityRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);

  // ==========================================
  // SERVER ROUTES FOR INTEGRITY ENFORCEMENT
  // ==========================================

  // 1. Signalement de publication (POST /api/publications/:id/report)
  app.post("/api/publications/:id/report", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "publications_feed", "Fil d'actualité");
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const publicationId = req.params.id;
      if (!publicationId) {
        return res.status(400).json({ success: false, error: "Identifiant de publication manquant." });
      }

      const pubRef = deps.getAdminDb().collection("publications").doc(publicationId);
      const pubSnap = await pubRef.get();
      if (!pubSnap.exists) {
        return res.status(404).json({ success: false, error: "Publication introuvable." });
      }

      const pubData = pubSnap.data() || {};
      const reportedBy: string[] = Array.isArray(pubData.reportedBy) ? pubData.reportedBy : [];

      if (reportedBy.includes(authUser.uid)) {
        return res.status(400).json({ success: false, error: "Vous avez déjà signalé cette publication." });
      }

      const updatedReportedBy = [...reportedBy, authUser.uid];
      const newReportCount = updatedReportedBy.length;
      let newStatus = pubData.status || "PUBLISHED";

      // Modération automatique à partir de 3 signalements indépendants (seuil originel)
      if (newReportCount >= 3 && pubData.status === "PUBLISHED") {
        newStatus = "HIDDEN";
      }

      const nowIso = new Date().toISOString();
      // Conserver le motif (court) pour que le Fondateur sache POURQUOI la publication est signalée
      const cleanReason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";
      const prevReasons = Array.isArray(pubData.reportReasons) ? pubData.reportReasons : [];
      const reportReasons = [...prevReasons, { reason: cleanReason || "Non précisé", at: nowIso }].slice(-10);
      await pubRef.set({
        reportedBy: updatedReportedBy,
        reportCount: newReportCount,
        reportReasons,
        status: newStatus,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        reportCount: newReportCount,
        newStatus,
        message: "Signalement enregistré avec succès."
      });
    } catch (err: any) {
      console.error("[Publication Report Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement du signalement." });
    }
  });

  // 2. Accusé de réception d'Alerte Officielle (POST /api/alerts/:id/acknowledge)
  app.post("/api/alerts/:id/acknowledge", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "alerts_official_stream", "Alertes Officielles", {
        parentId: "alerts",
        parentDisplayName: "Centre d'Alertes"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const alertId = req.params.id;
      if (!alertId) {
        return res.status(400).json({ success: false, error: "Identifiant d'alerte manquant." });
      }

      const alertRef = deps.getAdminDb().collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte officielle introuvable." });
      }

      const ackRef = alertRef.collection("acks").doc(authUser.uid);
      const ackSnap = await ackRef.get();
      if (ackSnap.exists) {
        return res.status(400).json({ success: false, error: "Vous avez déjà confirmé cette alerte." });
      }

      const nowIso = new Date().toISOString();
      await ackRef.set({
        uid: authUser.uid,
        createdAt: nowIso
      });

      // Recalcul des acks et doubts de l'alerte
      const acksSnap = await alertRef.collection("acks").get();
      const doubtsSnap = await alertRef.collection("doubts").get();

      const acksCount = acksSnap.size;
      const doubtsCount = doubtsSnap.size;

      // Formule de confiance : Base 50 + (acks * 5) - (doubts * 10), bornée [10, 100]
      const confidenceScore = Math.max(10, Math.min(100, Math.round(50 + (acksCount * 5) - (doubtsCount * 10))));

      await alertRef.set({
        acknowledgedCount: acksCount,
        confidenceScore,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        acknowledgedCount: acksCount,
        confidenceScore,
        message: "Accusé de réception enregistré."
      });
    } catch (err: any) {
      console.error("[Alert Acknowledge Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement de l'accusé de réception." });
    }
  });

  // 3. Signalement de doute/contestation sur Alerte Officielle (POST /api/alerts/:id/doubt)
  app.post("/api/alerts/:id/doubt", async (req, res) => {
    try {
      const authUser = (req as any)._testAuthUser || (await authenticateFirebaseRequest(req));
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const modCheck = await assertModuleOperationalForCitizen(req, "alerts_official_stream", "Alertes Officielles", {
        parentId: "alerts",
        parentDisplayName: "Centre d'Alertes"
      });
      if (!modCheck.allowed) {
        return res.status(modCheck.status || 403).json({ success: false, error: modCheck.error || "Module temporairement indisponible." });
      }

      const alertId = req.params.id;
      if (!alertId) {
        return res.status(400).json({ success: false, error: "Identifiant d'alerte manquant." });
      }

      const alertRef = deps.getAdminDb().collection("alerts").doc(alertId);
      const alertSnap = await alertRef.get();
      if (!alertSnap.exists) {
        return res.status(404).json({ success: false, error: "Alerte officielle introuvable." });
      }

      const doubtRef = alertRef.collection("doubts").doc(authUser.uid);
      const doubtSnap = await doubtRef.get();
      if (doubtSnap.exists) {
        return res.status(400).json({ success: false, error: "Vous avez déjà transmis un signalement sur cette alerte." });
      }

      const nowIso = new Date().toISOString();
      await doubtRef.set({
        uid: authUser.uid,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : 'doubt',
        createdAt: nowIso
      });

      // Recalcul des acks et doubts de l'alerte
      const acksSnap = await alertRef.collection("acks").get();
      const doubtsSnap = await alertRef.collection("doubts").get();

      const acksCount = acksSnap.size;
      const doubtsCount = doubtsSnap.size;

      // Formule de confiance : Base 50 + (acks * 5) - (doubts * 10), bornée [10, 100]
      const confidenceScore = Math.max(10, Math.min(100, Math.round(50 + (acksCount * 5) - (doubtsCount * 10))));

      await alertRef.set({
        acknowledgedCount: acksCount,
        confidenceScore,
        updatedAt: nowIso
      }, { merge: true });

      return res.json({
        success: true,
        acknowledgedCount: acksCount,
        confidenceScore,
        message: "Doute enregistré."
      });
    } catch (err: any) {
      console.error("[Alert Doubt Route Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement." });
    }
  });
}
