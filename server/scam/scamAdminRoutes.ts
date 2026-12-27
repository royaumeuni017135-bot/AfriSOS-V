import type { Express } from "express";
import { publicErrorMessage } from "../security/publicError";

/**
 * Chasseur d'arnaques : file de validation et modération des signalements par le Fondateur.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface ScamAdminDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: any) => Promise<any>;
}

export function registerScamAdminRoutes(app: Express, deps: ScamAdminDeps) {
  // File de validation fondateur & modération des signalements d'arnaques
  app.get("/api/admin/scam/pending", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès réservé au Fondateur." });
    }

    try {
      if (!adminDb) return res.json({ success: true, reports: [] });
      const snap = await adminDb.collection("scamReports")
        .where("status", "==", "PENDING")
        .get();
      const reports = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      reports.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      return res.json({ success: true, reports });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });

  app.post("/api/admin/scam/review", async (req, res) => {
    const adminDb = deps.getAdminDb();
    const authUser = await deps.verifyFounderAuth(req);
    if (!authUser.authorized) {
      return res.status(403).json({ success: false, error: "FORBIDDEN", message: authUser.error || "Accès réservé au Fondateur." });
    }

    const { reportId, status, rejectionReason } = req.body || {};
    if (!reportId || !['VALIDATED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, error: "INVALID_REQUEST", message: "reportId et status ('VALIDATED' ou 'REJECTED') requis." });
    }

    try {
      if (!adminDb) {
        return res.status(500).json({ success: false, error: "DATABASE_UNAVAILABLE" });
      }

      const docRef = adminDb.collection("scamReports").doc(reportId);
      const snap = await docRef.get();
      if (!snap.exists) {
        return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Signalement introuvable." });
      }

      await docRef.update({
        status,
        reviewedAt: new Date().toISOString(),
        reviewedBy: authUser.email || authUser.uid,
        ...(rejectionReason ? { rejectionReason: String(rejectionReason).trim() } : {})
      });

      // Remerciement honnête : seulement quand le signalement est réellement validé (une seule fois par signalement)
      if (status === 'VALIDATED') {
        try {
          const rid = String((snap.data() || {}).reporterId || "");
          if (rid) {
            const nid = `scam_validated_${reportId}`.slice(0, 140);
            await adminDb.collection("users").doc(rid).collection("notifications").doc(nid).set({
              id: nid,
              title: "Merci, ton signalement est validé",
              message: "Ton signalement d'arnaque a été validé : il aide à protéger d'autres personnes. Retrouve tes badges dans ton Profil.",
              type: "activity",
              severity: "faible",
              iconName: "ShieldCheck",
              read: false,
              createdAt: new Date().toISOString(),
              metadata: { kind: "scam_report_validated", reportId }
            }, { merge: true });
          }
        } catch (nErr) {
          console.warn("[Scam validate] Remerciement non envoyé:", nErr);
        }
      }

      return res.json({ success: true, message: `Signalement ${status === 'VALIDATED' ? 'validé' : 'rejeté'} avec succès.` });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: publicErrorMessage(err) });
    }
  });
}
