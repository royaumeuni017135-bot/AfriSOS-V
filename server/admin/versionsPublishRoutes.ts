import type { Express } from "express";
import type express from "express";

export interface VersionsPublishRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; email?: string; error?: string }>;
  publicErrorMessage: (err: any, fallback?: string) => string;
  founderEmailFallback: string;
}

export function registerVersionsPublishRoutes(app: Express, deps: VersionsPublishRoutesDeps) {
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const publicErrorMessage = (...a: any[]): any => (deps.publicErrorMessage as any)(...a);
  const FOUNDER_EMAIL = deps.founderEmailFallback;

  // Registre central des versions - Publication officielle réservée au Fondateur
  app.post("/api/admin/versions/publish", async (req, res) => {
    const auth = await verifyFounderAuth(req);
    if (!auth.authorized) {
      return res.status(403).json({ success: false, error: auth.error || "Droits Fondateur requis." });
    }

    const { componentId, name, version, notes } = req.body || {};
    if (!componentId || typeof componentId !== "string" || !version || typeof version !== "string" || !version.trim()) {
      return res.status(400).json({ success: false, error: "Identifiant de composant et numéro de version requis." });
    }

    if (!notes || typeof notes !== "string" || !notes.trim()) {
      return res.status(400).json({ success: false, error: "Les notes de version (changelog) sont obligatoires." });
    }

    const trimmedVer = version.trim();
    const trimmedNotes = notes.trim();
    const componentName = (name && typeof name === "string") ? name.trim() : componentId;
    const now = new Date().toISOString();
    const founderEmail = auth.email || FOUNDER_EMAIL || "SYSTEM_ADMIN";

    const adminDb = deps.getAdminDb();
    if (!adminDb) {
      return res.status(500).json({ success: false, error: "Base de données indisponible sur le serveur." });
    }

    try {
      const compRef = adminDb.collection("appVersionRegistry").doc(componentId);
      await compRef.set({
        id: componentId,
        name: componentName,
        version: trimmedVer,
        notes: trimmedNotes,
        releasedAt: now,
        updatedBy: "Fondateur" // document public : jamais l'adresse e-mail du Fondateur
      }, { merge: true });

      // Synchronisation automatique vers publicConfig/appVersion pour l'application citoyenne
      if (componentId === "APP") {
        await adminDb.collection("publicConfig").doc("appVersion").set({
          currentVersion: trimmedVer,
          notes: trimmedNotes,
          updatedAt: now,
          updatedBy: "Fondateur", // document public : jamais l'adresse e-mail du Fondateur
          buildTime: now
        }, { merge: true });
      }

      // Enregistrement dans l'historique immuable du composant
      const historyId = `hist_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      await compRef.collection("history").doc(historyId).set({
        id: historyId,
        version: trimmedVer,
        notes: trimmedNotes,
        date: now,
        founderEmail
      });

      // Consignation dans le Grand Livre d'audit des déploiements
      const auditId = `audit_ver_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      await adminDb.collection("deploymentAuditLogs").doc(auditId).set({
        id: auditId,
        timestamp: now,
        founderEmail,
        action: `Publication nouvelle version ${trimmedVer}`,
        targetType: "SYSTEM",
        targetId: componentId,
        targetName: componentName,
        newValue: trimmedVer,
        details: trimmedNotes
      });

      console.log(`[Version Registry] Nouvelle version publiée par ${founderEmail} : ${componentId} v${trimmedVer}`);
      return res.json({ success: true, componentId, version: trimmedVer });
    } catch (err: any) {
      console.error("[Version Publish Error]:", err);
      return res.status(500).json({ success: false, error: publicErrorMessage(err, "Erreur serveur lors de la publication.") });
    }
  });
}
