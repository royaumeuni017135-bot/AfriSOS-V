import express from "express";
import { DIRECTORY_COLLECTION, clearDirectoryCache } from "./directoryRoutes";

export interface DirectoryPhotoDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
  authenticateUser: (req: express.Request) => Promise<{ uid: string } | null>;
  rateLimit: (opts: { scope: string; subject: string; max: number; windowMs: number }) => Promise<{ allowed: boolean }>;
}

const SUBMISSIONS = "directoryPhotoSubmissions";
const GALLERY = "directoryPhotoGallery";
export const MAX_GALLERY = 5;
const MAX_BYTES = 300 * 1024;

const cleanId = (v: unknown) => String(v || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);

/** Lit une image « data:image/...;base64,... » et vérifie qu'il s'agit bien d'une vraie image (octets de tête). */
function parseImage(dataUrl: unknown): { mime: string; b64: string } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length < 100 || buf.length > MAX_BYTES) return null;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
  if (!isJpeg && !isPng && !isWebp) return null;
  return { mime: m[1], b64: m[2] };
}

const safe = (fn: (req: express.Request, res: express.Response) => Promise<any>) =>
  async (req: express.Request, res: express.Response) => {
    try { await fn(req, res); }
    catch (e: any) {
      console.warn("[Photos annuaire] erreur route :", e?.message || e);
      if (!res.headersSent) res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  };

/**
 * Photos proposées par les utilisateurs : elles attendent la validation du Fondateur avant d'être visibles.
 * Chaque fiche garde au plus MAX_GALLERY photos validées.
 */
export function registerDirectoryPhotoRoutes(app: express.Express, deps: DirectoryPhotoDeps) {
  // --- Utilisateur connecté : proposer une photo ---
  app.post("/api/directory/:id/photo-submit", safe(async (req, res) => {
    const user = await deps.authenticateUser(req);
    if (!user) return res.status(401).json({ success: false, error: "Connecte-toi pour ajouter une photo." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = cleanId(req.params.id);
    const img = parseImage(req.body?.dataUrl);
    if (!id || !img) return res.status(400).json({ success: false, error: "Image invalide (300 Ko maximum)." });
    const entryDoc = await db.collection(DIRECTORY_COLLECTION).doc(id).get();
    const entry = entryDoc.exists ? entryDoc.data() : null;
    if (!entry || entry.active === false) return res.status(404).json({ success: false, error: "Fiche introuvable." });
    if (Array.isArray(entry.gallery) && entry.gallery.length >= MAX_GALLERY) {
      return res.status(409).json({ success: false, error: "Cette pharmacie a déjà assez de photos." });
    }
    const rl = await deps.rateLimit({ scope: "dir_photo_submit", subject: user.uid, max: 6, windowMs: 24 * 60 * 60 * 1000 });
    if (!rl.allowed) return res.status(429).json({ success: false, error: "Tu as envoyé beaucoup de photos aujourd'hui. Réessaie demain." });
    const mine = await db.collection(SUBMISSIONS).where("uid", "==", user.uid).where("entryId", "==", id).limit(3).get();
    if (mine.size >= 2) return res.status(409).json({ success: false, error: "Tes photos pour cette pharmacie attendent déjà la validation." });
    await db.collection(SUBMISSIONS).add({
      entryId: id, entryName: String(entry.name || "").slice(0, 100), uid: user.uid,
      data: img.b64, mime: img.mime, status: "pending", createdAt: new Date().toISOString(),
    });
    return res.json({ success: true });
  }));

  // --- Public : photo validée d'une fiche active ---
  app.get("/api/directory/gallery/:photoId", safe(async (req, res) => {
    const db = deps.getAdminDb();
    const pid = cleanId(req.params.photoId);
    if (!db || !pid) return res.status(404).end();
    const photo = await db.collection(GALLERY).doc(pid).get();
    if (!photo.exists) return res.status(404).end();
    const p = photo.data();
    const entry = await db.collection(DIRECTORY_COLLECTION).doc(String(p?.entryId || "x")).get();
    const e = entry.exists ? entry.data() : null;
    if (!e || e.active === false || !Array.isArray(e.gallery) || !e.gallery.includes(pid)) return res.status(404).end();
    const buf = Buffer.from(String(p?.data || ""), "base64");
    if (!buf.length) return res.status(404).end();
    res.set("Content-Type", String(p?.mime || "image/jpeg"));
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "public, max-age=86400");
    return res.send(buf);
  }));

  // --- Fondateur : photos en attente ---
  app.get("/api/admin/directory/photo-submissions", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await db.collection(SUBMISSIONS).where("status", "==", "pending").limit(12).get();
    const items = snap.docs.map((d: any) => {
      const x = d.data();
      return { id: d.id, entryId: x.entryId, entryName: x.entryName || "", createdAt: x.createdAt || "", dataUrl: `data:${x.mime || "image/jpeg"};base64,${x.data || ""}` };
    }).sort((a: any, b: any) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return res.json({ success: true, items });
  }));

  app.post("/api/admin/directory/photo-submissions/:id/approve", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const sid = cleanId(req.params.id);
    const subRef = db.collection(SUBMISSIONS).doc(sid);
    const sub = await subRef.get();
    if (!sid || !sub.exists) return res.status(404).json({ success: false, error: "Photo introuvable (déjà traitée ?)." });
    const s = sub.data();
    const entryRef = db.collection(DIRECTORY_COLLECTION).doc(cleanId(s.entryId));
    const entry = await entryRef.get();
    if (!entry.exists) { await subRef.delete(); return res.status(404).json({ success: false, error: "La fiche n'existe plus." }); }
    const gallery: string[] = Array.isArray(entry.data().gallery) ? entry.data().gallery.map(String) : [];
    if (gallery.length >= MAX_GALLERY) return res.status(409).json({ success: false, error: `Déjà ${MAX_GALLERY} photos : retire-en une d'abord.` });
    const nowIso = new Date().toISOString();
    await db.collection(GALLERY).doc(sid).set({ entryId: entryRef.id, data: s.data, mime: s.mime, createdAt: nowIso, approvedBy: f.uid || "" });
    await entryRef.set({ gallery: [...gallery, sid], updatedAt: nowIso }, { merge: true });
    await subRef.delete();
    clearDirectoryCache();
    return res.json({ success: true });
  }));

  app.post("/api/admin/directory/photo-submissions/:id/reject", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const sid = cleanId(req.params.id);
    if (!sid) return res.status(400).json({ success: false, error: "Photo invalide." });
    await db.collection(SUBMISSIONS).doc(sid).delete();
    return res.json({ success: true });
  }));

  // --- Fondateur : retirer une photo déjà validée ---
  app.delete("/api/admin/directory/:id/gallery/:photoId", safe(async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = cleanId(req.params.id), pid = cleanId(req.params.photoId);
    const entryRef = db.collection(DIRECTORY_COLLECTION).doc(id);
    const entry = await entryRef.get();
    if (!id || !pid || !entry.exists) return res.status(404).json({ success: false, error: "Fiche introuvable." });
    const gallery: string[] = Array.isArray(entry.data().gallery) ? entry.data().gallery.map(String) : [];
    await entryRef.set({ gallery: gallery.filter((g) => g !== pid) }, { merge: true });
    await db.collection(GALLERY).doc(pid).delete();
    clearDirectoryCache();
    return res.json({ success: true });
  }));
}
