import express from "express";
import {
  EngagementMessage,
  EngagementSettings,
  DEFAULT_ENGAGEMENT_SETTINGS,
  sanitizeEngagementMessage,
  sanitizeEngagementSettings,
  computeDailySchedule,
} from "../../src/shared/engagementNotifications";

export interface EngagementRoutesDeps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; error?: string; uid?: string }>;
  /** Envoie un push à TOUS les abonnements connus d'un utilisateur. Ne fait rien si les clés VAPID manquent ou si les tâches de fond sont coupées. */
  sendPushToUser: (uid: string, payload: { title: string; body: string; tag: string; data?: any }) => Promise<void>;
}

const MESSAGES_COLLECTION = "engagementMessages";
const SETTINGS_COLLECTION = "systemStatus";
const SETTINGS_DOC = "engagementNotifSettings";

export async function getEngagementSettings(db: any): Promise<EngagementSettings> {
  try {
    const doc = await db.collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC).get();
    return doc.exists ? sanitizeEngagementSettings(doc.data()) : DEFAULT_ENGAGEMENT_SETTINGS;
  } catch {
    return DEFAULT_ENGAGEMENT_SETTINGS;
  }
}

/**
 * Tourne toutes les ~10 minutes (cron, voir server.ts). Pour chaque utilisateur abonné aux notifications :
 * - le matin (ou à sa 1ère rencontre du jour), tire au sort son nombre de notifications du jour et leurs horaires ;
 * - envoie celles dont l'horaire est déjà passé et qui n'ont pas encore été envoyées.
 * Ne touche jamais à une fiche existante si les notifications sont désactivées ou si aucun message actif n'existe.
 */
export async function runEngagementNotificationsTick(deps: EngagementRoutesDeps): Promise<{ sent: number; usersProcessed: number; skipped: string }> {
  const db = deps.getAdminDb();
  if (!db) return { sent: 0, usersProcessed: 0, skipped: "no-db" };

  const settings = await getEngagementSettings(db);
  if (!settings.enabled) return { sent: 0, usersProcessed: 0, skipped: "disabled" };

  const msgSnap = await db.collection(MESSAGES_COLLECTION).where("active", "==", true).limit(500).get();
  const messages: EngagementMessage[] = msgSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
  if (!messages.length) return { sent: 0, usersProcessed: 0, skipped: "no-messages" };

  const byCategory: Record<string, EngagementMessage[]> = {};
  messages.forEach((m) => { (byCategory[m.category] ||= []).push(m); });
  const categories = Object.keys(byCategory);
  if (!categories.length) return { sent: 0, usersProcessed: 0, skipped: "no-messages" };

  // NB: fonctionne bien pour une base d'utilisateurs raisonnable (quelques milliers). À revoir
  // (pagination / traitement par lots) si la base grandit beaucoup.
  const tokensSnap = await db.collectionGroup("push_tokens").limit(3000).get();
  const uids = new Set<string>();
  tokensSnap.docs.forEach((d: any) => {
    const uid = d.ref.parent?.parent?.id;
    if (uid) uids.add(uid);
  });
  if (!uids.size) return { sent: 0, usersProcessed: 0, skipped: "no-subscribers" };

  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);
  const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

  let sent = 0;
  let usersProcessed = 0;

  for (const uid of uids) {
    usersProcessed++;
    const stateRef = db.collection("users").doc(uid).collection("engagementNotifState").doc("state");
    let state: any;
    try {
      const stateDoc = await stateRef.get();
      state = stateDoc.exists ? stateDoc.data() : null;
    } catch {
      continue;
    }

    if (!state || state.dayKey !== dayKey) {
      const count = settings.minPerDay + Math.floor(Math.random() * (settings.maxPerDay - settings.minPerDay + 1));
      const scheduleMinutes = computeDailySchedule(settings, count);
      state = { dayKey, scheduleMinutes, sentUpToIndex: 0, recentMessageIds: Array.isArray(state?.recentMessageIds) ? state.recentMessageIds : [] };
    }

    let changed = !state.scheduleMinutes || state.sentUpToIndex === undefined;
    const schedule: number[] = Array.isArray(state.scheduleMinutes) ? state.scheduleMinutes : [];
    let idx: number = typeof state.sentUpToIndex === "number" ? state.sentUpToIndex : 0;
    const recent: string[] = Array.isArray(state.recentMessageIds) ? state.recentMessageIds : [];

    let sentThisTick = false;
    while (idx < schedule.length && schedule[idx] <= nowMinutes) {
      // Créneau déjà dépassé depuis plus de 30 min (ex. réglage activé en milieu de journée) : on le saute sans rien envoyer,
      // pour ne jamais envoyer plusieurs notifications d'un coup. Et au plus une notification par passage.
      if (nowMinutes - schedule[idx] > 30 || sentThisTick) {
        if (sentThisTick) break;
        idx++;
        changed = true;
        continue;
      }
      const cat = categories[Math.floor(Math.random() * categories.length)];
      const pool = byCategory[cat];
      const fresh = pool.filter((m) => !recent.includes(m.id));
      const candidates = fresh.length ? fresh : pool;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        try {
          await deps.sendPushToUser(uid, { title: pick.title, body: pick.body, tag: "engagement", data: { type: "engagement", category: pick.category } });
          sent++;
          sentThisTick = true;
        } catch {
          // Un échec d'envoi ne doit jamais bloquer le reste : on avance quand même l'index pour ne pas spammer plus tard.
        }
        recent.unshift(pick.id);
        if (recent.length > 15) recent.length = 15;
      }
      idx++;
      changed = true;
    }

    if (changed) {
      await stateRef.set({ dayKey, scheduleMinutes: schedule, sentUpToIndex: idx, recentMessageIds: recent }, { merge: false });
    }
  }

  return { sent, usersProcessed, skipped: "" };
}

export function registerEngagementRoutes(app: express.Express, deps: EngagementRoutesDeps) {
  // --- Contenu des messages ---
  app.get("/api/admin/engagement/messages", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await db.collection(MESSAGES_COLLECTION).limit(500).get();
    const messages = snap.docs
      .map((d: any) => ({ id: d.id, ...d.data() }))
      .sort((a: any, b: any) => String(a.category).localeCompare(String(b.category)) || (a.order || 0) - (b.order || 0));
    return res.json({ success: true, messages });
  });

  app.post("/api/admin/engagement/messages", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const parsed = sanitizeEngagementMessage(req.body?.message);
    if (!parsed.ok) return res.status(400).json({ success: false, error: (parsed as any).error });
    const nowIso = new Date().toISOString();
    const rawId = String(req.body?.message?.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    const ref = rawId ? db.collection(MESSAGES_COLLECTION).doc(rawId) : db.collection(MESSAGES_COLLECTION).doc();
    await ref.set({ ...parsed.value, updatedAt: nowIso, ...(rawId ? {} : { createdAt: nowIso }) }, { merge: true });
    return res.json({ success: true, id: ref.id });
  });

  app.delete("/api/admin/engagement/messages/:id", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const id = String(req.params.id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
    if (!id) return res.status(400).json({ success: false, error: "Identifiant invalide." });
    await db.collection(MESSAGES_COLLECTION).doc(id).delete();
    return res.json({ success: true });
  });

  // --- Réglages d'envoi ---
  app.get("/api/admin/engagement/settings", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const settings = await getEngagementSettings(db);
    return res.json({ success: true, settings });
  });

  app.post("/api/admin/engagement/settings", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const settings = sanitizeEngagementSettings(req.body?.settings);
    await db.collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC).set({ ...settings, updatedAt: new Date().toISOString() }, { merge: false });
    return res.json({ success: true, settings });
  });

  // --- Test : envoie un message choisi uniquement au téléphone du Fondateur, pour prévisualiser le ton ---
  app.post("/api/admin/engagement/send-test", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    if (!f.uid) return res.status(400).json({ success: false, error: "Utilisateur introuvable." });
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const body = String(req.body?.body || "").trim().slice(0, 180);
    if (!title || !body) return res.status(400).json({ success: false, error: "Titre et message requis." });
    await deps.sendPushToUser(f.uid, { title, body, tag: "engagement-test", data: { type: "engagement", test: true } });
    return res.json({ success: true });
  });
}
