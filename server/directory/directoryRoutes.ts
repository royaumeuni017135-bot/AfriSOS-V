import express from "express";
import { sanitizeDirectoryInput, normName, isAbidjanCommuneId } from "../../src/shared/directory";

export interface DirectoryRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
}

export const DIRECTORY_COLLECTION = "directoryEntries";

// Mémoire de la lecture publique (2 min) : évite de relire des centaines de fiches à chaque ouverture de page.
const publicCache = new Map<string, { at: number; entries: any[] }>();
const PUBLIC_CACHE_MS = 120_000;
export function clearDirectoryCache() { publicCache.clear(); }
const COLLECTION = DIRECTORY_COLLECTION;
const PHOTO_COLLECTION = "directoryPhotos";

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
  clearDirectoryCache();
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
      // Une commune d'Abidjan voit aussi les fiches saisies pour « abidjan » (liste de toute la ville) ; l'appli trie ensuite.
      const hit = publicCache.get(cityId);
      if (hit && Date.now() - hit.at < PUBLIC_CACHE_MS) {
        res.set("Cache-Control", "public, max-age=60");
        return res.json({ success: true, entries: hit.entries });
      }
      const ids = isAbidjanCommuneId(cityId) ? [cityId, "abidjan"] : [cityId];
      const snap = await db.collection(COLLECTION).where("cityId", "in", ids).limit(2500).get();
      // Champs publics seulement (jamais l'identifiant de celui qui a modifié la fiche).
      const entries = snap.docs.map((d: any) => {
        const e = d.data();
        return { id: d.id, cityId: e.cityId, category: e.category, kind: e.kind, name: e.name, description: e.description || "", phone: e.phone || "", address: e.address || "", hours: e.hours || "", open24h: e.open24h === true, onDuty: e.onDuty === true, dutyUntil: e.dutyUntil || "", active: e.active !== false, order: e.order || 0, ...(typeof e.lat === "number" && typeof e.lng === "number" ? { lat: e.lat, lng: e.lng } : {}), ...(e.photoV ? { photoV: String(e.photoV) } : {}), ...(e.commune ? { commune: String(e.commune) } : {}), ...(Array.isArray(e.gallery) && e.gallery.length ? { gallery: e.gallery.slice(0, 5).map(String) } : {}) };
      }).filter((e: any) => e.active !== false)
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
      if (publicCache.size > 40) publicCache.clear();
      publicCache.set(cityId, { at: Date.now(), entries });
      res.set("Cache-Control", "public, max-age=60");
      return res.json({ success: true, entries });
    } catch {
      return res.json({ success: true, entries: [] });
    }
  });


  // Photo d'une fiche : lecture publique (image seule, fiches actives uniquement).
  app.get("/api/directory/photo/:id", async (req, res) => {
    const db = deps.getAdminDb();
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    if (!db || !id) return res.status(404).end();
    try {
      const [entry, photo] = await Promise.all([db.collection(COLLECTION).doc(id).get(), db.collection(PHOTO_COLLECTION).doc(id).get()]);
      if (!entry.exists || entry.data()?.active === false || !photo.exists) return res.status(404).end();
      const buf = Buffer.from(String(photo.data()?.data || ""), "base64");
      if (!buf.length) return res.status(404).end();
      res.set("Content-Type", String(photo.data()?.mime || "image/jpeg"));
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Cache-Control", "public, max-age=86400");
      return res.send(buf);
    } catch {
      return res.status(404).end();
    }
  });

  // Photo d'une fiche : ajout / remplacement (Fondateur). L'image est réduite par l'appli avant l'envoi.
  app.put("/api/admin/directory/:id/photo", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.dataUrl || ""));
    if (!id || !m) return res.status(400).json({ success: false, error: "Image invalide." });
    const buf = Buffer.from(m[2], "base64");
    if (buf.length < 100 || buf.length > 300 * 1024) return res.status(400).json({ success: false, error: "Image trop grande (300 Ko maximum)." });
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    if (!isJpeg && !isPng && !isWebp) return res.status(400).json({ success: false, error: "Format d'image non reconnu." });
    try {
      const entryRef = db.collection(COLLECTION).doc(id);
      if (!(await entryRef.get()).exists) return res.status(404).json({ success: false, error: "Fiche introuvable." });
      const nowIso = new Date().toISOString();
      await db.collection(PHOTO_COLLECTION).doc(id).set({ data: m[2], mime: m[1], updatedAt: nowIso, updatedBy: f.uid || "" });
      await entryRef.set({ photoV: nowIso, updatedAt: nowIso }, { merge: true });
      clearDirectoryCache();
      return res.json({ success: true, photoV: nowIso });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.delete("/api/admin/directory/:id/photo", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    if (!id) return res.status(400).json({ success: false, error: "Fiche invalide." });
    try {
      const entryRef = db.collection(COLLECTION).doc(id);
      if (!(await entryRef.get()).exists) return res.status(404).json({ success: false, error: "Fiche introuvable." });
      await db.collection(PHOTO_COLLECTION).doc(id).delete();
      await entryRef.set({ photoV: "" }, { merge: true });
      clearDirectoryCache();
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur serveur." });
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
    const snap = await db.collection(COLLECTION).limit(3000).get();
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
    clearDirectoryCache();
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
    clearDirectoryCache();
    await db.collection(PHOTO_COLLECTION).doc(id).delete().catch(() => {});
    try { const g = await db.collection("directoryPhotoGallery").where("entryId", "==", id).limit(10).get(); await Promise.all(g.docs.map((d: any) => d.ref.delete())); } catch { /* nettoyage facultatif */ }
    return res.json({ success: true });
  });
}
