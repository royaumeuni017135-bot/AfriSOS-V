import type { Express, Request } from "express";

interface LostFoundDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (...args: any[]) => any;
  assertModuleOperationalForCitizen: (...args: any[]) => any;
  rejectIfEmailUnverified: (...args: any[]) => any;
  consumeFirestoreRateLimit: (...args: any[]) => any;
}

const CATEGORIES = new Set(["TELEPHONE", "DOCUMENTS", "CLES", "SAC", "PORTEFEUILLE", "VETEMENTS", "AUTRE"]);
const TYPES = new Set(["LOST", "FOUND"]);

export function registerLostFoundRoutes(app: Express, deps: LostFoundDeps) {
  const auth = async (req: Request) => (req as any)._testAuthUser || await deps.authenticateFirebaseRequest(req);
  const dbFor = (req: Request) => (req as any)._testAdminDb !== undefined ? (req as any)._testAdminDb : deps.getAdminDb();

  app.get("/api/lost-found", async (req, res) => {
    const user = await auth(req);
    if (!user) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    const gate = await deps.assertModuleOperationalForCitizen(req, "lost_found", "Objets perdus et retrouvés", { parentId: "drawer_discovery_services", parentDisplayName: "Découvertes et services", defaultStatus: "ACTIVE" });
    if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: gate.error || "Module indisponible." });
    const db = dbFor(req);
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    try {
      const [publicSnap, ownSnap] = await Promise.all([
        db.collection("lostFound").where("status", "==", "OPEN").limit(200).get(),
        db.collection("lostFound").where("ownerUid", "==", user.uid).limit(100).get(),
      ]);
      const toItem = (doc: any) => {
        const d = doc.data() || {};
        return { id: doc.id, type: String(d.type || "LOST"), category: String(d.category || "AUTRE"), title: String(d.title || ""), description: String(d.description || ""), city: String(d.city || ""), district: String(d.district || ""), eventDate: String(d.eventDate || ""), placeHint: String(d.placeHint || ""), photoUrls: Array.isArray(d.photoUrls) ? d.photoUrls.slice(0, 3) : [], createdAt: d.createdAt || null, updatedAt: d.updatedAt || null, status: String(d.status || "OPEN") };
      };
      const items: any[] = publicSnap.docs.map(toItem);
      const myItems: any[] = [];
      for (const doc of ownSnap.docs) {
        const tips = await doc.ref.collection("tips").get();
        myItems.push({ ...toItem(doc), tips: tips.docs.map((t: any) => ({ id: t.id, message: String((t.data() || {}).message || ""), createdAt: (t.data() || {}).createdAt || null })) });
      }
      items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      myItems.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      return res.json({ success: true, items, myItems });
    } catch (error) {
      console.error("[LOST_FOUND] list error:", error);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de charger les annonces." });
    }
  });

  app.post("/api/lost-found", async (req, res) => {
    const user = await auth(req);
    if (!user) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (deps.rejectIfEmailUnverified(res, user)) return;
    const gate = await deps.assertModuleOperationalForCitizen(req, "lost_found", "Objets perdus et retrouvés", { parentId: "drawer_discovery_services", parentDisplayName: "Découvertes et services", defaultStatus: "ACTIVE" });
    if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: gate.error || "Module indisponible." });
    const db = dbFor(req);
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    const body = req.body || {};
    const type = String(body.type || "").toUpperCase();
    const category = String(body.category || "AUTRE").toUpperCase();
    const title = String(body.title || "").trim().slice(0, 80);
    const description = String(body.description || "").trim().slice(0, 700);
    const city = String(body.city || "").trim().slice(0, 80);
    const district = String(body.district || "").trim().slice(0, 80);
    const eventDate = String(body.eventDate || "").trim().slice(0, 10);
    const placeHint = String(body.placeHint || "").trim().slice(0, 100);
    if (eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || eventDate > new Date().toISOString().slice(0, 10))) return res.status(400).json({ success: false, error: "INVALID_EVENT_DATE", message: "La date doit être valide et ne pas être dans le futur." });
    const rawPhotoUrls = Array.isArray(body.photoUrls) ? body.photoUrls.slice(0, 3) : [];
    const photoUrls = type === "FOUND" ? rawPhotoUrls.filter((value: unknown) => {
      if (typeof value !== "string" || value.length > 2048) return false;
      try { const url = new URL(value); return url.protocol === "https:" && url.hostname.endsWith(".r2.dev"); } catch { return false; }
    }) : [];
    if (rawPhotoUrls.length !== photoUrls.length) return res.status(400).json({ success: false, error: "INVALID_PHOTOS", message: "Les photos doivent provenir du stockage sécurisé AfriSOS." });
    if (!TYPES.has(type) || !CATEGORIES.has(category) || title.length < 3 || description.length < 15 || city.length < 2 || district.length < 2) {
      return res.status(400).json({ success: false, error: "INVALID_ANNOUNCEMENT", message: "Complète le type, la catégorie, le titre, la description, la commune et le quartier." });
    }
    const rate = await deps.consumeFirestoreRateLimit({ scope: "lost_found_create", subject: user.uid, max: 5, windowMs: 24 * 60 * 60 * 1000 }, db);
    if (!rate.allowed) return res.status(429).json({ success: false, error: "RATE_LIMITED", message: "Tu as atteint la limite de 5 annonces par jour." });
    try {
      const now = new Date().toISOString();
      const ref = await db.collection("lostFound").add({ type, category, title, description, city, district, eventDate, placeHint, photoUrls, ownerUid: user.uid, status: "OPEN", createdAt: now, updatedAt: now });
      await db.collection("adminAuditLogs").add({ action: "LOST_FOUND_CREATED", targetId: ref.id, actorUid: user.uid, createdAt: now });
      return res.status(201).json({ success: true, id: ref.id, message: "Annonce publiée. Ne publie aucune coordonnée personnelle." });
    } catch (error) {
      console.error("[LOST_FOUND] create error:", error);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de publier cette annonce." });
    }
  });

  app.post("/api/lost-found/:id/tip", async (req, res) => {
    const user = await auth(req);
    if (!user) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (deps.rejectIfEmailUnverified(res, user)) return;
    const gate = await deps.assertModuleOperationalForCitizen(req, "lost_found", "Objets perdus et retrouvés", { parentId: "drawer_discovery_services", parentDisplayName: "Découvertes et services", defaultStatus: "ACTIVE" });
    if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: gate.error || "Module indisponible." });
    const db = dbFor(req);
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    const id = String(req.params.id || "").trim();
    const message = String(req.body?.message || "").trim().slice(0, 500);
    if (!id || message.length < 10) return res.status(400).json({ success: false, error: "INVALID_MESSAGE", message: "Le message doit contenir au moins 10 caractères." });
    const rate = await deps.consumeFirestoreRateLimit({ scope: "lost_found_tip", subject: user.uid, max: 10, windowMs: 24 * 60 * 60 * 1000 }, db);
    if (!rate.allowed) return res.status(429).json({ success: false, error: "RATE_LIMITED", message: "Limite de messages atteinte pour aujourd'hui." });
    try {
      const ref = db.collection("lostFound").doc(id);
      const snap = await ref.get();
      if (!snap.exists || (snap.data() || {}).status !== "OPEN") return res.status(404).json({ success: false, error: "NOT_FOUND", message: "Cette annonce n'est plus disponible." });
      const data = snap.data() || {};
      if (data.ownerUid === user.uid) return res.status(400).json({ success: false, error: "SELF_MESSAGE", message: "Tu ne peux pas répondre à ta propre annonce." });
      const now = new Date().toISOString();
      await ref.collection("tips").add({ senderUid: user.uid, message, createdAt: now });
      const notificationId = "notif_lost_found_" + id + "_" + Date.now();
      await db.collection("users").doc(String(data.ownerUid)).collection("notifications").doc(notificationId).set({
        id: notificationId, title: "Nouvelle réponse à ton annonce", message: "Un citoyen t'a transmis une information en privé.", type: "lost_found", read: false, createdAt: now,
        metadata: { view: "lost-found", itemId: id },
      });
      return res.json({ success: true, message: "Message transmis en privé au déclarant." });
    } catch (error) {
      console.error("[LOST_FOUND] tip error:", error);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de transmettre le message." });
    }
  });

  app.post("/api/lost-found/:id/close", async (req, res) => {
    const user = await auth(req);
    if (!user) return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
    if (deps.rejectIfEmailUnverified(res, user)) return;
    const gate = await deps.assertModuleOperationalForCitizen(req, "lost_found", "Objets perdus et retrouvés", { parentId: "drawer_discovery_services", parentDisplayName: "Découvertes et services", defaultStatus: "ACTIVE" });
    if (!gate.allowed) return res.status(gate.status || 403).json({ success: false, error: "MODULE_INACTIVE", message: gate.error || "Module indisponible." });
    const db = dbFor(req);
    if (!db) return res.status(503).json({ success: false, error: "DB_UNAVAILABLE" });
    const id = String(req.params.id || "").trim();
    try {
      const ref = db.collection("lostFound").doc(id);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "NOT_FOUND" });
      const data = snap.data() || {};
      if (data.ownerUid !== user.uid) return res.status(403).json({ success: false, error: "FORBIDDEN" });
      const now = new Date().toISOString();
      await ref.update({ status: "CLOSED", updatedAt: now, closedAt: now });
      await db.collection("adminAuditLogs").add({ action: "LOST_FOUND_CLOSED", targetId: id, actorUid: user.uid, createdAt: now });
      return res.json({ success: true, message: "Annonce clôturée." });
    } catch (error) {
      console.error("[LOST_FOUND] close error:", error);
      return res.status(500).json({ success: false, error: "SERVER_ERROR", message: "Impossible de clôturer l'annonce." });
    }
  });
}
