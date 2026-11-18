import express from "express";
import { sanitizeDirectoryInput } from "../../src/shared/directory";

export interface DirectoryRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
}

const COLLECTION = "directoryEntries";

export function registerDirectoryRoutes(app: express.Express, deps: DirectoryRoutesDeps) {
  // Lecture publique : seulement les fiches actives de la ville demandée.
  app.get("/api/directory", async (req, res) => {
    const db = deps.getAdminDb();
    if (!db) return res.json({ success: true, entries: [] });
    const cityId = String(req.query.cityId || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 60);
    if (!cityId) return res.json({ success: true, entries: [] });
    try {
      const snap = await db.collection(COLLECTION).where("cityId", "==", cityId).limit(300).get();
      // Champs publics seulement (jamais l'identifiant de celui qui a modifié la fiche).
      const entries = snap.docs.map((d: any) => {
        const e = d.data();
        return { id: d.id, cityId: e.cityId, category: e.category, kind: e.kind, name: e.name, description: e.description || "", phone: e.phone || "", address: e.address || "", hours: e.hours || "", open24h: e.open24h === true, onDuty: e.onDuty === true, dutyUntil: e.dutyUntil || "", active: e.active !== false, order: e.order || 0 };
      }).filter((e: any) => e.active !== false)
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
      res.set("Cache-Control", "public, max-age=60");
      return res.json({ success: true, entries });
    } catch {
      return res.json({ success: true, entries: [] });
    }
  });

  app.get("/api/admin/directory", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await db.collection(COLLECTION).limit(1000).get();
    const entries = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))
      .sort((a: any, b: any) => String(a.cityId).localeCompare(String(b.cityId)) || (a.order || 0) - (b.order || 0));
    return res.json({ success: true, entries });
  });

  app.post("/api/admin/directory", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const parsed = sanitizeDirectoryInput(req.body?.entry);
    if (!parsed.ok) return res.status(400).json({ success: false, error: parsed.error });
    const nowIso = new Date().toISOString();
    const rawId = String(req.body?.entry?.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    const ref = rawId ? db.collection(COLLECTION).doc(rawId) : db.collection(COLLECTION).doc();
    await ref.set({ ...parsed.value, updatedAt: nowIso, updatedBy: f.uid || "", ...(rawId ? {} : { createdAt: nowIso }) }, { merge: true });
    return res.json({ success: true, id: ref.id });
  });

  app.delete("/api/admin/directory/:id", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    if (!id) return res.status(400).json({ success: false, error: "Fiche invalide." });
    await db.collection(COLLECTION).doc(id).delete();
    return res.json({ success: true });
  });
}
