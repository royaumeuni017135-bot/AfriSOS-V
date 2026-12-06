// Pack Aînés : « Je vais bien » quotidien. Si le parent ne répond pas, sa famille est prévenue UNE fois par jour.
// - Seul le responsable du cercle qui a un Pack Aînés actif peut inviter (max MAX_ELDERS parents).
// - Le parent doit ACCEPTER (consentement) et choisit son heure limite. Il peut quitter à tout moment.
// - Aucune position n'est envoyée : seulement « n'a pas confirmé aujourd'hui ».
// - Heure : UTC (= heure de Côte d'Ivoire).
import type express from "express";
import { MAX_ELDERS, dayKey, elderAlertDecision } from "./eldersCore";
import type { FamilyTripDeps } from "./tripAlerts";

async function packActive(db: any, uid: string, nowMs: number): Promise<boolean> {
  try {
    const s = await db.collection("users").doc(uid).collection("entitlements").doc("aines").get();
    if (!s.exists) return false;
    const exp = Date.parse(String(s.data()?.expiresAt || ""));
    return Number.isFinite(exp) && exp > nowMs;
  } catch { return false; }
}

export function registerEldersRoutes(app: express.Express, deps: FamilyTripDeps): { checkElders: () => Promise<number> } {
  const nowDate = () => (deps.now ? deps.now() : new Date());
  const nowIso = () => nowDate().toISOString();
  const col = (db: any) => db.collection("eldersWatch");

  async function guard(req: express.Request, res: express.Response) {
    const user = await deps.authenticate(req);
    if (!user?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (deps.rejectIfEmailUnverified(res, user)) return null;
    const db = deps.getDb();
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    return { user, db };
  }

  async function notify(db: any, rid: string, id: string, title: string, body: string) {
    try {
      await db.collection("users").doc(rid).collection("notifications").doc(id).set({
        id, title, message: body, type: "alert", severity: "eleve", iconName: "HeartPulse", read: false, createdAt: nowIso(),
        metadata: { kind: "elder_checkin" }
      }, { merge: true });
    } catch { /* non bloquant */ }
    try { await deps.sendPush(rid, { title, body, tag: `afrisos_elder_${id}`, url: "/?route=notifications&filter=family" }); } catch { /* non bloquant */ }
  }

  // Mon état : comme parent (invitation / accord / dernier signal) et comme abonné (parents suivis).
  app.get("/api/elders/mine", async (req, res) => {
    try {
      const g = await guard(req, res); if (!g) return;
      const { user, db } = g;
      const nowMs = nowDate().getTime();
      const asElderSnap = await col(db).doc(user.uid).get();
      const asBuyerSnap = await col(db).where("buyerUid", "==", user.uid).limit(10).get();
      const e: any = asElderSnap.exists ? asElderSnap.data() : null;
      res.json({
        success: true,
        packActive: await packActive(db, user.uid, nowMs),
        asElder: e && e.active === true ? { buyerName: e.buyerName || "Un proche", consent: e.consent === true, deadlineHour: e.deadlineHour ?? null, lastCheckinAt: e.lastCheckinAt || null } : null,
        asBuyer: asBuyerSnap.docs.map((d: any) => { const x = d.data(); return { elderUid: d.id, elderName: x.elderName || "Parent", consent: x.consent === true, active: x.active === true, deadlineHour: x.deadlineHour ?? null, lastCheckinAt: x.lastCheckinAt || null }; }).filter((x: any) => x.active)
      });
    } catch (err: any) {
      console.error("[Aînés mine]", err?.message || err);
      res.status(500).json({ success: false, error: "Chargement impossible." });
    }
  });

  // L'abonné invite un membre de son cercle.
  app.post("/api/elders/invite", async (req, res) => {
    try {
      const g = await guard(req, res); if (!g) return;
      const { user, db } = g;
      if (!(await deps.rateLimit("elders_invite", user.uid, 20, 3600_000))) return res.status(429).json({ success: false, error: "Trop de demandes. Réessaie plus tard." });
      const circleId = String(req.body?.circleId || "").slice(0, 128);
      const elderUid = String(req.body?.elderUid || "").slice(0, 128);
      if (!circleId || !elderUid || elderUid === user.uid) return res.status(400).json({ success: false, error: "Requête invalide." });
      if (!(await packActive(db, user.uid, nowDate().getTime()))) return res.status(403).json({ success: false, error: "Il faut un Pack Aînés actif." });
      const cs = await db.collection("familyCircles").doc(circleId).get();
      if (!cs.exists) return res.status(404).json({ success: false, error: "Cercle introuvable." });
      const circle: any = cs.data();
      if (circle.ownerId !== user.uid) return res.status(403).json({ success: false, error: "Seul le responsable du cercle peut inviter." });
      const members: any[] = Array.isArray(circle.members) ? circle.members : [];
      const elder = members.find((m) => m.userId === elderUid);
      if (!elder) return res.status(400).json({ success: false, error: "Ce parent ne fait pas partie de ton cercle." });
      const mine = await col(db).where("buyerUid", "==", user.uid).limit(20).get();
      const activeCount = mine.docs.filter((d: any) => d.data()?.active === true && d.id !== elderUid).length;
      if (activeCount >= MAX_ELDERS) return res.status(400).json({ success: false, error: `Tu peux suivre ${MAX_ELDERS} parents au maximum.` });
      const me = members.find((m) => m.userId === user.uid);
      const buyerName = String(me?.name || "Un proche").split(" ")[0].slice(0, 40);
      const existing = await col(db).doc(elderUid).get();
      if (existing.exists && existing.data()?.active === true && existing.data()?.buyerUid !== user.uid) {
        return res.status(409).json({ success: false, error: "Ce parent est déjà suivi par un autre abonné." });
      }
      await col(db).doc(elderUid).set({
        elderUid, buyerUid: user.uid, circleId, buyerName, elderName: String(elder.name || "Parent").split(" ")[0].slice(0, 40),
        active: true, consent: false, deadlineHour: null, lastCheckinAt: null, alertedDay: null, acceptedAt: null, invitedAt: nowIso()
      });
      await notify(db, elderUid, `elder_invite_${user.uid}`, `${buyerName} aimerait te rassurer`, "Ouvre AfriSOS Famille pour accepter ou refuser : un simple « Je vais bien » par jour.");
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Aînés invite]", err?.message || err);
      res.status(500).json({ success: false, error: "Invitation impossible." });
    }
  });

  // Le parent accepte (avec son heure limite) ou refuse.
  app.post("/api/elders/respond", async (req, res) => {
    try {
      const g = await guard(req, res); if (!g) return;
      const { user, db } = g;
      const ref = col(db).doc(user.uid);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.active !== true) return res.status(404).json({ success: false, error: "Aucune invitation." });
      if (req.body?.accept !== true) { await ref.update({ active: false, consent: false, endedAt: nowIso() }); return res.json({ success: true }); }
      const hour = Number(req.body?.deadlineHour);
      if (!Number.isInteger(hour) || hour < 6 || hour > 22) return res.status(400).json({ success: false, error: "Choisis une heure entre 6 h et 22 h." });
      await ref.update({ consent: true, deadlineHour: hour, acceptedAt: nowIso(), lastCheckinAt: null, alertedDay: null });
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Aînés respond]", err?.message || err);
      res.status(500).json({ success: false, error: "Réponse impossible." });
    }
  });

  // « Je vais bien » (un geste, une fois par jour suffit).
  app.post("/api/elders/checkin", async (req, res) => {
    try {
      const g = await guard(req, res); if (!g) return;
      const { user, db } = g;
      if (!(await deps.rateLimit("elders_checkin", user.uid, 30, 3600_000))) return res.status(429).json({ success: false, error: "Trop d'appuis. Réessaie plus tard." });
      const ref = col(db).doc(user.uid);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.active !== true || snap.data()?.consent !== true) return res.status(404).json({ success: false, error: "Le suivi n'est pas actif." });
      await ref.update({ lastCheckinAt: nowIso() });
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Aînés checkin]", err?.message || err);
      res.status(500).json({ success: false, error: "Confirmation impossible." });
    }
  });

  // Arrêter le suivi : l'abonné OU le parent.
  app.post("/api/elders/stop", async (req, res) => {
    try {
      const g = await guard(req, res); if (!g) return;
      const { user, db } = g;
      const elderUid = String(req.body?.elderUid || user.uid).slice(0, 128);
      const ref = col(db).doc(elderUid);
      const snap = await ref.get();
      const d: any = snap.exists ? snap.data() : null;
      if (!d || (d.buyerUid !== user.uid && elderUid !== user.uid)) return res.status(404).json({ success: false, error: "Introuvable." });
      await ref.update({ active: false, consent: false, endedAt: nowIso() });
      res.json({ success: true });
    } catch (err: any) {
      console.error("[Aînés stop]", err?.message || err);
      res.status(500).json({ success: false, error: "Arrêt impossible." });
    }
  });

  async function checkElders(): Promise<number> {
    const db = deps.getDb();
    if (!db) return 0;
    const nowMs = nowDate().getTime();
    let sent = 0;
    const snap = await col(db).where("active", "==", true).limit(500).get();
    for (const doc of snap.docs) {
      const d: any = doc.data();
      const active = await packActive(db, String(d.buyerUid || ""), nowMs);
      if (!elderAlertDecision(d, active, nowMs)) continue;
      const first = await db.runTransaction(async (tx: any) => {
        const cur = await tx.get(doc.ref);
        const c: any = cur.data();
        if (!cur.exists || c?.active !== true || c?.alertedDay === dayKey(nowMs)) return false;
        tx.update(doc.ref, { alertedDay: dayKey(nowMs) });
        return true;
      });
      if (!first) continue;
      const cs = await db.collection("familyCircles").doc(String(d.circleId || "")).get().catch(() => null);
      const memberIds: string[] = (cs?.exists ? cs.data()?.memberIds : []) || [];
      const targets = Array.from(new Set([String(d.buyerUid), ...memberIds])).filter((u) => u && u !== doc.id);
      const title = `💛 ${d.elderName || "Ton parent"} n'a pas encore dit « Je vais bien »`;
      const body = `${d.elderName || "Ton parent"} n'a pas confirmé aujourd'hui. Appelle pour prendre des nouvelles.`;
      for (const rid of targets) await notify(db, rid, `elder_${doc.id}_${dayKey(nowMs)}`, title, body);
      sent++;
    }
    return sent;
  }

  return { checkElders };
}
