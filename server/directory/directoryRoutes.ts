import express from "express";
import { sanitizeDirectoryInput, normName } from "../../src/shared/directory";

export interface DirectoryRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
}

export const DIRECTORY_COLLECTION = "directoryEntries";
const COLLECTION = DIRECTORY_COLLECTION;

export interface DirectoryBulkInput {
  cityId: string;
  category: string;
  onDuty: boolean;
  dutyUntil: string;
  replaceDuty?: boolean;
  rows: Array<{ name?: string; phone?: string; address?: string }>;
  updatedBy?: string;
}

/**
 * Cœur de l'import en lot (utilisé par la route Fondateur ET par la récupération automatique).
 * Met à jour les fiches existantes (même ville + catégorie + nom) ou les crée.
 */
export async function applyDirectoryBulk(db: any, b: DirectoryBulkInput): Promise<{ success: true; created: number; updated: number; cleared: number } | { success: false; error: string }> {
  const rows = Array.isArray(b.rows) ? b.rows.slice(0, 100) : [];
  if (!rows.length) return { success: false, error: "Aucune ligne à importer." };
  const nowIso = new Date().toISOString();
  const base = { cityId: b.cityId, category: b.category, onDuty: b.onDuty === true, dutyUntil: b.dutyUntil, active: true };
  const valid: any[] = [];
  for (const r of rows) {
    const p = sanitizeDirectoryInput({ ...base, name: r?.name, phone: r?.phone, address: r?.address });
    if (!p.ok) return { success: false, error: `${String(r?.name || "?").slice(0, 40)} : ${(p as any).error}` };
    valid.push(p.value);
  }
  const first = valid[0];
  const snap = await db.collection(COLLECTION).where("cityId", "==", first.cityId).limit(1000).get();
  const existing = new Map<string, any>();
  snap.docs.forEach((d: any) => { const e = d.data(); if (e.category === first.category) existing.set(normName(e.name), d); });
  const touched = new Set<string>();
  let created = 0, updated = 0;
  const batch = db.batch();
  for (const v of valid) {
    const key = normName(v.name);
    const doc = existing.get(key);
    if (doc) {
      batch.set(doc.ref, { onDuty: v.onDuty, dutyUntil: v.dutyUntil, active: true, ...(v.phone ? { phone: v.phone } : {}), ...(v.address ? { address: v.address } : {}), updatedAt: nowIso, updatedBy: b.updatedBy || "" }, { merge: true });
      touched.add(doc.id); updated++;
    } else {
      const ref = db.collection(COLLECTION).doc();
      batch.set(ref, { ...v, createdAt: nowIso, updatedAt: nowIso, updatedBy: b.updatedBy || "" });
      touched.add(ref.id); created++;
    }
  }
  let cleared = 0;
  if (b.replaceDuty === true && base.onDuty) {
    snap.docs.forEach((d: any) => { const e = d.data(); if (e.category === first.category && e.onDuty && !touched.has(d.id)) { batch.set(d.ref, { onDuty: false, updatedAt: nowIso }, { merge: true }); cleared++; } });
  }
  await batch.commit();
  return { success: true, created, updated, cleared };
}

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
        return { id: d.id, cityId: e.cityId, category: e.category, kind: e.kind, name: e.name, description: e.description || "", phone: e.phone || "", address: e.address || "", hours: e.hours || "", open24h: e.open24h === true, onDuty: e.onDuty === true, dutyUntil: e.dutyUntil || "", active: e.active !== false, order: e.order || 0, ...(typeof e.lat === "number" && typeof e.lng === "number" ? { lat: e.lat, lng: e.lng } : {}) };
      }).filter((e: any) => e.active !== false)
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
      res.set("Cache-Control", "public, max-age=60");
      return res.json({ success: true, entries });
    } catch {
      return res.json({ success: true, entries: [] });
    }
  });

  // État de la récupération automatique des pharmacies de garde (affiché dans l'écran Fondateur).
  app.get("/api/admin/directory/pharmacy-auto-status", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const doc = await db.collection("systemStatus").doc("pharmacyAutoFetchStatus").get();
    const geo = await db.collection("systemStatus").doc("pharmacyGeocodeStatus").get();
    return res.json({ success: true, status: doc.exists ? doc.data() : null, geocode: geo.exists ? geo.data() : null });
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
    if (!parsed.ok) return res.status(400).json({ success: false, error: (parsed as any).error });
    const nowIso = new Date().toISOString();
    const rawId = String(req.body?.entry?.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    const ref = rawId ? db.collection(COLLECTION).doc(rawId) : db.collection(COLLECTION).doc();
    await ref.set({ ...parsed.value, updatedAt: nowIso, updatedBy: f.uid || "", ...(rawId ? {} : { createdAt: nowIso }) }, { merge: true });
    return res.json({ success: true, id: ref.id });
  });


  // Import en lot (Fondateur) : met à jour les fiches existantes (même ville + catégorie + nom) ou les crée.
  app.post("/api/admin/directory/bulk", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const b = req.body || {};
    const result = await applyDirectoryBulk(db, { ...b, rows: Array.isArray(b.rows) ? b.rows : [], updatedBy: f.uid || "" });
    if (result.success === false) return res.status(400).json({ success: false, error: result.error });
    return res.json(result);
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
