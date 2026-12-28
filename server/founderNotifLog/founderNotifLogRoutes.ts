import express from "express";

export interface FounderNotifLogDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
}

const COLLECTION = "founderNotificationsLog";

/**
 * Historique, dans le tableau de bord, de toutes les notifications destinées au Fondateur
 * (écrites par sendFounderPushNotification, qu'elles soient réellement parties en push ou non).
 * Permet de les retrouver même si la notification du téléphone a été ratée ou fermée.
 */
// Évite une requête qui reste sans réponse si Firestore échoue (quota, réseau, index).
const safe = (fn: (req: express.Request, res: express.Response) => Promise<any>) =>
  async (req: express.Request, res: express.Response) => {
    try { await fn(req, res); }
    catch (e: any) {
      console.warn("[Historique Notifications Fondateur] erreur route :", e?.message || e);
      if (!res.headersSent) res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  };

export function registerFounderNotifLogRoutes(app: express.Express, deps: FounderNotifLogDeps) {
  app.get("/api/admin/founder-notifications", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const limit = Math.min(200, Math.max(1, Math.round(Number(req.query.limit)) || 50));
    const snap = await db.collection(COLLECTION).orderBy("createdAt", "desc").limit(limit).get();
    const notifications = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    const unreadSnap = await db.collection(COLLECTION).where("read", "==", false).limit(500).get();
    return res.json({ success: true, notifications, unreadCount: unreadSnap.size });
  }));

  app.get("/api/admin/founder-notifications/unread-count", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const unreadSnap = await db.collection(COLLECTION).where("read", "==", false).limit(500).get();
    return res.json({ success: true, unreadCount: unreadSnap.size });
  }));

  app.post("/api/admin/founder-notifications/:id/read", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    if (!id) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    await db.collection(COLLECTION).doc(id).set({ read: true, readAt: new Date().toISOString() }, { merge: true });
    return res.json({ success: true });
  }));

  app.post("/api/admin/founder-notifications/mark-all-read", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await db.collection(COLLECTION).where("read", "==", false).limit(500).get();
    const nowIso = new Date().toISOString();
    const batch = db.batch();
    snap.docs.forEach((d: any) => batch.set(d.ref, { read: true, readAt: nowIso }, { merge: true }));
    await batch.commit();
    return res.json({ success: true, updated: snap.size });
  }));

  app.delete("/api/admin/founder-notifications/:id", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
    if (!id) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    await db.collection(COLLECTION).doc(id).delete();
    return res.json({ success: true });
  }));
}
