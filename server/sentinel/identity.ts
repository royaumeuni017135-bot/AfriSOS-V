import type { Express, Request, Response } from "express";
import {
  allFavoriteSentinelNumbers, classifySentinelNumber, formatSentinelPublicName, isForbiddenSentinelNumber,
  normalizeSentinelName, normalizeSentinelNumber, sentinelPriceTokens, sentinelPriceXof,
} from "../../src/config/sentinelNumbersConfig";
import { DEFAULT_NEUTRAL_PUBLIC_AVATAR, PUBLIC_ROBOT_AVATARS } from "../../src/utils/publicIdentity";

/**
 * Espace Sentinelle : identité publique « S-<nom>-<NNN> ».
 * - le NOM se change librement ; le NUMÉRO ne change qu'en payant (jetons) ;
 * - numéro ordinaire attribué au hasard, gratuit ; numéros favoris payants (prix Veilleur + 30 %) ;
 * - l'espace est lié au module « sentinel » : actif dès que le Fondateur active la page Sentinelle.
 */
interface Deps {
  getAdminDb: () => any;
  authenticate: (req: Request) => Promise<{ uid?: string } | null>;
  verifyFounderAuth: (req: Request) => Promise<{ authorized: boolean }>;
  isModuleActive?: (db: any, moduleId: string) => Promise<boolean>;
}

const rate = new Map<string, number[]>();
function limited(uid: string, max: number): boolean {
  const now = Date.now();
  const l = (rate.get(uid) || []).filter(t => now - t < 3600_000);
  if (l.length >= max) { rate.set(uid, l); return true; }
  l.push(now); rate.set(uid, l); return false;
}

async function defaultModuleActive(db: any, id: string): Promise<boolean> {
  try {
    const [a, b] = await Promise.all([db.collection("systemModules").doc(id).get(), db.collection("system_modules").doc(id).get()]);
    const d = a?.exists ? a.data() : b?.exists ? b.data() : null;
    return !!d && String(d.status || "").toUpperCase() === "ACTIVE" && d.isCitizenVisible !== false;
  } catch { return false; }
}

async function categoryPrices(db: any): Promise<any> {
  try { const s = await db.collection("watcherNumberSettings").doc("categories").get(); return s.exists ? (s.data()?.prices || {}) : {}; } catch { return {}; }
}

async function readBalance(db: any, uid: string): Promise<number> {
  const main = await db.collection("users").doc(uid).collection("tokenWallet").doc("main").get();
  if (main.exists) return Number(main.data()?.balance ?? 0);
  const cur = await db.collection("users").doc(uid).collection("tokenWallet").doc("current").get();
  return cur.exists ? Number(cur.data()?.balance ?? 0) : 0;
}

/** Attribue un numéro ordinaire au hasard (jamais un favori, jamais un numéro pris). */
export async function assignRandomSentinelNumber(db: any, uid: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const n = String(Math.floor(Math.random() * 1000)).padStart(3, "0");
    if (isForbiddenSentinelNumber(n) || classifySentinelNumber(n)) continue;
    const ref = db.collection("sentinelNumbers").doc(n);
    try {
      const ok = await db.runTransaction(async (tx: any) => {
        const s = await tx.get(ref);
        if (s.exists) return false;
        tx.set(ref, { uid, number: n, source: "random_free", assignedAt: new Date().toISOString() });
        return true;
      });
      if (ok) return n;
    } catch { /* on réessaie un autre numéro */ }
  }
  throw new Error("NO_FREE_NUMBER");
}

export function registerSentinelIdentityRoutes(app: Express, deps: Deps) {
  const moduleActive = deps.isModuleActive || defaultModuleActive;

  /** Retourne { uid, isFounder } si l'appelant a le droit d'utiliser l'espace, sinon répond lui-même. */
  async function gate(req: Request, res: Response): Promise<{ uid: string; isFounder: boolean; db: any } | null> {
    const db = deps.getAdminDb();
    const user = (req as any)._testAuthUser || (await deps.authenticate(req).catch(() => null));
    if (!user?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    const isFounder = !!(await deps.verifyFounderAuth(req).catch(() => ({ authorized: false }))).authorized;
    if (isFounder) return { uid: user.uid, isFounder, db };
    if (!(await moduleActive(db, "sentinel"))) { res.status(403).json({ success: false, error: "L'espace Sentinelle n'est pas encore ouvert." }); return null; }
    const p = await db.collection("sentinelProfiles").doc(user.uid).get();
    if (!p.exists || String(p.data()?.status || "") !== "ACTIVE") { res.status(403).json({ success: false, error: "Réservé aux Sentinelles actives." }); return null; }
    return { uid: user.uid, isFounder, db };
  }

  async function identityOf(db: any, uid: string, isFounder = false) {
    const u = await db.collection("users").doc(uid).get();
    const d = u.exists ? u.data() || {} : {};
    let number = String(d.sentinelNumber || "");
    if (isFounder && number !== "001") {
      // Le Fondateur a toujours le numéro 001
      number = "001";
      await db.collection("sentinelNumbers").doc("001").set({ uid, number, source: "founder", assignedAt: new Date().toISOString() }, { merge: true });
      await db.collection("users").doc(uid).set({ sentinelNumber: number }, { merge: true });
    } else if (!/^\d{3}$/.test(number)) {
      number = await assignRandomSentinelNumber(db, uid);
      await db.collection("users").doc(uid).set({ sentinelNumber: number }, { merge: true });
    }
    const name = String(d.sentinelName || "");
    return { name, number, publicName: name ? formatSentinelPublicName(name, number) : "" };
  }

  async function syncProfile(db: any, uid: string, publicName: string, number: string, isFounder = false) {
    const nowIso = new Date().toISOString();
    const patch: Record<string, any> = { sentinelPublicName: publicName, sentinelNumber: number, updatedAt: nowIso };
    if (!isFounder && publicName) {
      // Une Sentinelle publie sous « S-nom-NNN » : on garde son ancien nom Veilleur de côté.
      const u = await db.collection("users").doc(uid).get();
      const cur = String(u.data()?.publicPseudo || "");
      if (/^Veilleur[\s-]\d+/i.test(cur) && !u.data()?.veilleurPseudo) patch.veilleurPseudo = cur;
      patch.publicPseudo = publicName;
    }
    await db.collection("users").doc(uid).set(patch, { merge: true });
    const pr = db.collection("sentinelProfiles").doc(uid);
    const ps = await pr.get();
    if (ps.exists) await pr.set({ userName: publicName, sentinelNumber: number, updatedAt: nowIso }, { merge: true });
  }

  app.get("/api/sentinel/identity", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      const id = await identityOf(g.db, g.uid, g.isFounder);
      if (id.publicName && !g.isFounder) {
        const cur = String((await g.db.collection("users").doc(g.uid).get()).data()?.publicPseudo || "");
        if (cur !== id.publicName) await syncProfile(g.db, g.uid, id.publicName, id.number, false);
      }
      res.json({ success: true, ...id, isFounder: g.isFounder, balance: await readBalance(g.db, g.uid) });
    } catch (e: any) { console.error("[sentinel identity]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.post("/api/sentinel/identity/name", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      if (limited(g.uid, 20)) return res.status(429).json({ success: false, error: "Trop de changements. Réessaie plus tard." });
      const v = normalizeSentinelName(req.body?.name, g.isFounder);
      if (v.ok === false) return res.status(400).json({ success: false, error: v.error });
      const id = await identityOf(g.db, g.uid, g.isFounder);
      const publicName = formatSentinelPublicName(v.name, id.number);
      await g.db.collection("users").doc(g.uid).set({ sentinelName: v.name }, { merge: true });
      await syncProfile(g.db, g.uid, publicName, id.number, g.isFounder);
      res.json({ success: true, name: v.name, number: id.number, publicName });
    } catch (e: any) { console.error("[sentinel name]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.get("/api/sentinel/numbers/shop", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      const prices = await categoryPrices(g.db);
      const taken = new Set<string>((await g.db.collection("sentinelNumbers").get()).docs.map((d: any) => d.id));
      // Numéros réservés (demande acceptée par le Fondateur, 48 h) : visibles mais non achetables par les autres
      const nowIsoShop = new Date().toISOString();
      const reservedFor = new Map<string, string>();
      try {
        const acc = await g.db.collection("sentinelNumberRequests").where("status", "==", "ACCEPTED").get();
        acc.docs.forEach((d: any) => { const x = d.data() || {}; if (String(x.expirationDate || "") > nowIsoShop) reservedFor.set(String(x.requestedNumber), String(x.applicantUid)); });
      } catch { /* sans réservation connue, la boutique reste utilisable */ }
      const items = allFavoriteSentinelNumbers().filter(i => !taken.has(i.number)).map(i => {
        const priceXof = sentinelPriceXof(i.category, prices);
        const holder = reservedFor.get(i.number);
        return { number: i.number, category: i.category, priceXof, priceTokens: sentinelPriceTokens(priceXof), reserved: !!holder && holder !== g.uid };
      });
      res.json({ success: true, items, balance: await readBalance(g.db, g.uid) });
    } catch (e: any) { console.error("[sentinel shop]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.post("/api/sentinel/numbers/purchase", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      if (g.isFounder) return res.status(403).json({ success: false, error: "Ton numéro de Fondateur est le 001. Il ne change pas." });
      if (limited(g.uid, 10)) return res.status(429).json({ success: false, error: "Limite d'achats atteinte. Réessaie plus tard." });
      const number = normalizeSentinelNumber(req.body?.number);
      const key = String(req.body?.idempotencyKey || "").trim().slice(0, 100);
      if (!key) return res.status(400).json({ success: false, error: "Clé d'idempotence obligatoire." });
      if (!number || isForbiddenSentinelNumber(number)) return res.status(400).json({ success: false, error: "Numéro indisponible." });
      const category = classifySentinelNumber(number);
      if (!category) return res.status(400).json({ success: false, error: "Ce numéro est gratuit et attribué au hasard : il ne s'achète pas." });
      const prices = await categoryPrices(g.db);
      const priceXof = sentinelPriceXof(category, prices);
      const priceTokens = sentinelPriceTokens(priceXof);
      if (req.body?.expectedPriceTokens !== undefined && Number(req.body.expectedPriceTokens) !== priceTokens) {
        return res.status(409).json({ success: false, error: "Le prix a changé.", priceTokens });
      }
      const db = g.db, uid = g.uid, nowIso = new Date().toISOString();
      // Un numéro réservé pour quelqu'un d'autre (demande acceptée, 48 h) ne peut pas être acheté en passant par la boutique
      const resSnap = await db.collection("sentinelNumberRequests").where("requestedNumber", "==", number).get();
      if (resSnap.docs.some((d: any) => { const x = d.data() || {}; return x.status === "ACCEPTED" && x.applicantUid !== uid && String(x.expirationDate || "") > nowIso; })) {
        return res.status(409).json({ success: false, error: "Ce numéro est réservé pour quelqu'un d'autre pour le moment." });
      }
      const idemRef = db.collection("idempotencyKeys").doc(`sentinel_num_buy_${uid}_${key}`);
      const numRef = db.collection("sentinelNumbers").doc(number);
      const userRef = db.collection("users").doc(uid);
      const mainRef = userRef.collection("tokenWallet").doc("main");
      const curRef = userRef.collection("tokenWallet").doc("current");
      const ledgerRef = db.collection("tokenLedger").doc();
      let payload: any = {};
      try {
        await db.runTransaction(async (tx: any) => {
          const [idem, numSnap, mainS, curS, userS] = await Promise.all([tx.get(idemRef), tx.get(numRef), tx.get(mainRef), tx.get(curRef), tx.get(userRef)]);
          if (idem.exists) { const e: any = new Error("REPLAY"); e.saved = idem.data()?.response; throw e; }
          if (numSnap.exists) throw new Error(numSnap.data()?.uid === uid ? "OWN" : "TAKEN");
          const u = userS.exists ? userS.data() || {} : {};
          const oldNumber = String(u.sentinelNumber || "");
          let oldSnap: any = null;
          const oldRef = /^\d{3}$/.test(oldNumber) ? db.collection("sentinelNumbers").doc(oldNumber) : null;
          if (oldRef) oldSnap = await tx.get(oldRef);
          const bal = mainS.exists ? Number(mainS.data()?.balance ?? 0) : curS.exists ? Number(curS.data()?.balance ?? 0) : 0;
          if (bal < priceTokens) { const e: any = new Error("FUNDS"); e.missing = priceTokens - bal; throw e; }
          const after = bal - priceTokens;
          const name = String(u.sentinelName || "");
          const publicName = name ? formatSentinelPublicName(name, number) : "";
          tx.set(mainRef, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(curRef, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "sentinel_number_purchase", amount: -priceTokens, number, category, priceXof, balanceAfter: after, idempotencyKey: key, createdAt: nowIso });
          tx.set(numRef, { uid, number, source: "purchase", category, assignedAt: nowIso });
          tx.set(userRef, { sentinelNumber: number, ...(publicName ? { sentinelPublicName: publicName, ...(g.isFounder ? {} : { publicPseudo: publicName }) } : {}), updatedAt: nowIso }, { merge: true });
          if (oldRef && oldSnap?.exists && oldSnap.data()?.uid === uid) tx.delete(oldRef);
          payload = { success: true, number, publicName, priceTokens, balance: after };
          tx.set(idemRef, { response: payload, createdAt: nowIso });
        });
      } catch (e: any) {
        if (e?.message === "REPLAY") return res.json(e.saved || { success: true });
        if (e?.message === "TAKEN") return res.status(409).json({ success: false, error: "Ce numéro vient d'être pris." });
        if (e?.message === "OWN") return res.status(409).json({ success: false, error: "Ce numéro est déjà le tien." });
        if (e?.message === "FUNDS") return res.status(402).json({ success: false, error: "Jetons insuffisants.", missingTokens: e.missing, priceTokens });
        throw e;
      }
      if (payload.publicName) {
        const pr = db.collection("sentinelProfiles").doc(uid);
        if ((await pr.get()).exists) await pr.set({ userName: payload.publicName, sentinelNumber: number, updatedAt: nowIso }, { merge: true });
      }
      res.json(payload);
    } catch (e: any) { console.error("[sentinel purchase]", e); res.status(500).json({ success: false, error: "Erreur lors de l'achat." }); }
  });

  // ─── Demandes de numéro de Sentinelle (même processus que les Veilleurs) ───
  // Le citoyen demande le numéro qu'il veut ; le Fondateur accepte (prix en JETONS, réservation 48 h) ou refuse ;
  // le citoyen paie ensuite en jetons. Collection « sentinelNumberRequests » : accès serveur uniquement.
  const RESERVATION_MS = 48 * 3600 * 1000;
  const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

  async function notifyUser(db: any, uid: string, title: string, message: string, requestId: string) {
    try {
      const id = `notif_snr_${requestId}_${Date.now()}`;
      await db.collection("notifications").doc(id).set({ id, userId: uid, title, message, type: "SENTINEL_NUMBER", requestId, read: false, createdAt: new Date().toISOString() });
    } catch { /* la notification n'est jamais bloquante */ }
  }

  app.post("/api/sentinel/numbers/request", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      if (g.isFounder) return res.status(403).json({ success: false, error: "Ton numéro de Fondateur est le 001. Il ne change pas." });
      if (limited(g.uid + ":snreq", 10)) return res.status(429).json({ success: false, error: "Trop de demandes. Réessaie plus tard." });
      const number = normalizeSentinelNumber(req.body?.number);
      if (!number || isForbiddenSentinelNumber(number)) return res.status(400).json({ success: false, error: "Ce numéro n'est pas disponible. Choisis-en un autre (3 chiffres)." });
      const db = g.db;
      const taken = await db.collection("sentinelNumbers").doc(number).get();
      if (taken.exists) return res.status(409).json({ success: false, error: taken.data()?.uid === g.uid ? "Ce numéro est déjà le tien." : "Ce numéro est déjà pris." });
      const mine = await db.collection("sentinelNumberRequests").where("applicantUid", "==", g.uid).get();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      if (mine.docs.some((d: any) => d.data()?.status === "PENDING")) return res.status(400).json({ success: false, error: "Tu as déjà une demande en attente de réponse du Fondateur." });
      const oneDayAgo = new Date(nowMs - 24 * 3600 * 1000).toISOString();
      if (mine.docs.filter((d: any) => String(d.data()?.createdAt || "") >= oneDayAgo).length >= 3) return res.status(429).json({ success: false, error: "Limite de 3 demandes par 24 heures atteinte." });
      const others = await db.collection("sentinelNumberRequests").where("requestedNumber", "==", number).get();
      if (others.docs.some((d: any) => { const x = d.data() || {}; return x.status === "ACCEPTED" && x.applicantUid !== g.uid && String(x.expirationDate || "") > nowIso; })) {
        return res.status(409).json({ success: false, error: "Ce numéro est réservé pour quelqu'un d'autre pour le moment." });
      }
      const category = classifySentinelNumber(number);
      const prices = await categoryPrices(db);
      const proposedPriceTokens = sentinelPriceTokens(sentinelPriceXof(category || "doublons", prices));
      const ref = db.collection("sentinelNumberRequests").doc();
      await ref.set({
        id: ref.id, applicantUid: g.uid, requestedNumber: number, category: category || null,
        message: cleanText(req.body?.message, 200), status: "PENDING", proposedPriceTokens, createdAt: nowIso, updatedAt: nowIso,
      });
      try {
        const nid = `notif_snr_new_${ref.id}`;
        await db.collection("notifications").doc(nid).set({ id: nid, userId: "FOUNDER_BROADCAST", title: "Demande de numéro de Sentinelle", message: `Une Sentinelle demande le numéro ${number}.`, type: "SENTINEL_NUMBER_REQUEST", requestId: ref.id, read: false, createdAt: nowIso });
      } catch { /* non bloquant */ }
      res.json({ success: true, id: ref.id, number, proposedPriceTokens });
    } catch (e: any) { console.error("[sentinel number request]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.get("/api/sentinel/numbers/my-requests", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      const snap = await g.db.collection("sentinelNumberRequests").where("applicantUid", "==", g.uid).get();
      const nowIso = new Date().toISOString();
      const items = snap.docs.map((d: any) => d.data() || {}).map((x: any) => ({
        id: x.id, number: x.requestedNumber, status: x.status === "ACCEPTED" && String(x.expirationDate || "") <= nowIso ? "EXPIRED" : x.status,
        priceTokens: x.priceTokens ?? null, expirationDate: x.expirationDate ?? null, reason: x.reason ?? null, createdAt: x.createdAt,
      })).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 10);
      res.json({ success: true, items });
    } catch (e: any) { console.error("[sentinel my requests]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  /** Paiement (en jetons) d'une demande acceptée par le Fondateur. */
  app.post("/api/sentinel/numbers/claim", async (req, res) => {
    try {
      const g = await gate(req, res); if (!g) return;
      if (g.isFounder) return res.status(403).json({ success: false, error: "Ton numéro de Fondateur est le 001. Il ne change pas." });
      if (limited(g.uid + ":snclaim", 10)) return res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie plus tard." });
      const requestId = String(req.body?.requestId || "").trim().slice(0, 100);
      const key = String(req.body?.idempotencyKey || "").trim().slice(0, 100);
      if (!requestId || !key) return res.status(400).json({ success: false, error: "Requête incomplète." });
      const db = g.db, uid = g.uid, nowIso = new Date().toISOString();
      const reqRef = db.collection("sentinelNumberRequests").doc(requestId);
      const idemRef = db.collection("idempotencyKeys").doc(`sentinel_num_claim_${uid}_${key}`);
      const userRef = db.collection("users").doc(uid);
      const mainRef = userRef.collection("tokenWallet").doc("main");
      const curRef = userRef.collection("tokenWallet").doc("current");
      const ledgerRef = db.collection("tokenLedger").doc();
      let payload: any = {};
      try {
        await db.runTransaction(async (tx: any) => {
          const [idem, rq, mainS, curS, userS] = await Promise.all([tx.get(idemRef), tx.get(reqRef), tx.get(mainRef), tx.get(curRef), tx.get(userRef)]);
          if (idem.exists) { const e: any = new Error("REPLAY"); e.saved = idem.data()?.response; throw e; }
          if (!rq.exists || rq.data()?.applicantUid !== uid) throw new Error("NOREQ");
          const r = rq.data() || {};
          if (r.status !== "ACCEPTED") throw new Error("NOTACCEPTED");
          if (String(r.expirationDate || "") <= nowIso) throw new Error("EXPIRED");
          const number = String(r.requestedNumber);
          const priceTokens = Math.max(0, Math.round(Number(r.priceTokens ?? 0)));
          const numRef = db.collection("sentinelNumbers").doc(number);
          const numSnap = await tx.get(numRef);
          if (numSnap.exists) throw new Error(numSnap.data()?.uid === uid ? "OWN" : "TAKEN");
          const u = userS.exists ? userS.data() || {} : {};
          const oldNumber = String(u.sentinelNumber || "");
          const oldRef = /^\d{3}$/.test(oldNumber) ? db.collection("sentinelNumbers").doc(oldNumber) : null;
          const oldSnap = oldRef ? await tx.get(oldRef) : null;
          const bal = mainS.exists ? Number(mainS.data()?.balance ?? 0) : curS.exists ? Number(curS.data()?.balance ?? 0) : 0;
          if (bal < priceTokens) { const e: any = new Error("FUNDS"); e.missing = priceTokens - bal; e.price = priceTokens; throw e; }
          const after = bal - priceTokens;
          const name = String(u.sentinelName || "");
          const publicName = name ? formatSentinelPublicName(name, number) : "";
          tx.set(mainRef, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(curRef, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "sentinel_number_request_purchase", amount: -priceTokens, number, requestId, balanceAfter: after, idempotencyKey: key, createdAt: nowIso });
          tx.set(numRef, { uid, number, source: "request", assignedAt: nowIso });
          tx.set(userRef, { sentinelNumber: number, ...(publicName ? { sentinelPublicName: publicName, publicPseudo: publicName } : {}), updatedAt: nowIso }, { merge: true });
          if (oldRef && oldSnap?.exists && oldSnap.data()?.uid === uid) tx.delete(oldRef);
          tx.update(reqRef, { status: "COMPLETED", completedAt: nowIso, updatedAt: nowIso });
          payload = { success: true, number, publicName, priceTokens, balance: after };
          tx.set(idemRef, { response: payload, createdAt: nowIso });
        });
      } catch (e: any) {
        const m = e?.message;
        if (m === "REPLAY") return res.json(e.saved || { success: true });
        if (m === "NOREQ") return res.status(404).json({ success: false, error: "Demande introuvable." });
        if (m === "NOTACCEPTED") return res.status(409).json({ success: false, error: "Cette demande n'est pas acceptée." });
        if (m === "EXPIRED") return res.status(409).json({ success: false, error: "La réservation de 48 h est terminée. Fais une nouvelle demande." });
        if (m === "TAKEN") return res.status(409).json({ success: false, error: "Ce numéro vient d'être pris." });
        if (m === "OWN") return res.status(409).json({ success: false, error: "Ce numéro est déjà le tien." });
        if (m === "FUNDS") return res.status(402).json({ success: false, error: "Jetons insuffisants.", missingTokens: e.missing, priceTokens: e.price });
        throw e;
      }
      if (payload.publicName) {
        const pr = db.collection("sentinelProfiles").doc(uid);
        if ((await pr.get()).exists) await pr.set({ userName: payload.publicName, sentinelNumber: payload.number, updatedAt: nowIso }, { merge: true });
      }
      res.json(payload);
    } catch (e: any) { console.error("[sentinel claim]", e); res.status(500).json({ success: false, error: "Erreur lors du paiement." }); }
  });

  // ── Espace Fondateur : numéros de Sentinelle attribués + demandes ──
  async function founderGate(req: Request, res: Response): Promise<{ db: any; uid: string } | null> {
    const db = deps.getAdminDb();
    const f = await deps.verifyFounderAuth(req).catch(() => ({ authorized: false } as any));
    if (!f?.authorized) { res.status(403).json({ success: false, error: "Réservé au Fondateur." }); return null; }
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    return { db, uid: String((f as any).uid || "") };
  }

  app.get("/api/admin/sentinel-numbers/overview", async (req, res) => {
    try {
      const g = await founderGate(req, res); if (!g) return;
      const [nums, reqs] = await Promise.all([
        g.db.collection("sentinelNumbers").limit(1200).get(),
        g.db.collection("sentinelNumberRequests").limit(500).get(),
      ]);
      const owners = nums.docs.map((d: any) => { const x = d.data() || {}; return { number: d.id, uid: x.uid || null, source: x.source || "", category: x.category || null, assignedAt: x.assignedAt || null }; })
        .sort((a: any, b: any) => a.number.localeCompare(b.number));
      const requests = reqs.docs.map((d: any) => d.data() || {}).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
      res.json({ success: true, owners, requests, tokenRate: 5, favoriteCount: allFavoriteSentinelNumbers().length });
    } catch (e: any) { console.error("[admin sentinel numbers]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.post("/api/admin/sentinel-numbers/process-request", async (req, res) => {
    try {
      const g = await founderGate(req, res); if (!g) return;
      const requestId = String(req.body?.requestId || "").trim().slice(0, 100);
      const action = String(req.body?.action || "");
      if (!requestId || (action !== "ACCEPT" && action !== "REJECT")) return res.status(400).json({ success: false, error: "Requête invalide." });
      const ref = g.db.collection("sentinelNumberRequests").doc(requestId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Demande introuvable." });
      const r: any = snap.data() || {};
      if (r.status !== "PENDING") return res.status(409).json({ success: false, error: "Cette demande a déjà été traitée." });
      const nowMs = Date.now(), nowIso = new Date(nowMs).toISOString();
      if (action === "REJECT") {
        const reason = cleanText(req.body?.reason, 200);
        await ref.set({ status: "REJECTED", reason, processedAt: nowIso, updatedAt: nowIso }, { merge: true });
        await notifyUser(g.db, r.applicantUid, "Numéro de Sentinelle refusé", reason ? `Ta demande du ${r.requestedNumber} a été refusée : ${reason}` : `Ta demande du ${r.requestedNumber} a été refusée.`, requestId);
        return res.json({ success: true, status: "REJECTED" });
      }
      const priceTokens = Math.round(Number(req.body?.priceTokens));
      if (!Number.isFinite(priceTokens) || priceTokens < 0 || priceTokens > 100000) return res.status(400).json({ success: false, error: "Prix en jetons invalide (0 à 100 000)." });
      const taken = await g.db.collection("sentinelNumbers").doc(String(r.requestedNumber)).get();
      if (taken.exists) return res.status(409).json({ success: false, error: "Ce numéro est déjà attribué." });
      const same = await g.db.collection("sentinelNumberRequests").where("requestedNumber", "==", r.requestedNumber).get();
      if (same.docs.some((d: any) => { const x = d.data() || {}; return d.id !== requestId && x.status === "ACCEPTED" && String(x.expirationDate || "") > nowIso; })) {
        return res.status(409).json({ success: false, error: "Une réservation active existe déjà pour ce numéro." });
      }
      const expirationDate = new Date(nowMs + RESERVATION_MS).toISOString();
      await ref.set({ status: "ACCEPTED", priceTokens, expirationDate, processedAt: nowIso, updatedAt: nowIso }, { merge: true });
      await notifyUser(g.db, r.applicantUid, "Numéro de Sentinelle accepté", `Le ${r.requestedNumber} est réservé pour toi 48 h au prix de ${priceTokens} jetons. Paie-le dans ton espace Sentinelle.`, requestId);
      res.json({ success: true, status: "ACCEPTED", priceTokens, expirationDate });
    } catch (e: any) { console.error("[admin sentinel process]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  // Avatar public : jamais de vraie photo. Robots gratuits, ou avatars premium déjà achetés (boutique commune).
  // Même logique pour l'anonymat (tous les citoyens) et pour l'espace Sentinelle.
  type GateFn = (req: Request, res: Response) => Promise<{ uid: string; isFounder: boolean; db: any } | null>;

  /** Accès simple : citoyen connecté (anonymat). */
  const citizenGate: GateFn = async (req, res) => {
    const db = deps.getAdminDb();
    const user = (req as any)._testAuthUser || (await deps.authenticate(req).catch(() => null));
    if (!user?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    return { uid: user.uid, isFounder: false, db };
  };

  const listHandler = (gateFn: GateFn, sentinel: boolean) => async (req: Request, res: Response) => {
    try {
      const g = await gateFn(req, res); if (!g) return;
      const inv = await g.db.collection("users").doc(g.uid).collection("avatarInventory").get();
      const owned: any[] = [];
      for (const d of inv.docs) {
        const c = await g.db.collection("avatarCatalog").doc(d.id).get();
        const cd = c.exists ? c.data() || {} : null;
        if (!cd || (cd.type && String(cd.type).toUpperCase() !== "AVATAR") || !cd.previewUrl) continue;
        if (cd.sentinelOnly && !sentinel) continue;
        owned.push({ id: d.id, name: String(cd.name || d.id), previewUrl: String(cd.previewUrl) });
      }
      const u = await g.db.collection("users").doc(g.uid).get();
      res.json({
        success: true,
        robots: PUBLIC_ROBOT_AVATARS.map(r => ({ id: r.id, label: r.label, url: r.url })),
        owned,
        currentId: String((sentinel ? u.data()?.sentinelAvatarId : u.data()?.anonymousAvatarId) || "none"),
      });
    } catch (e: any) { console.error("[avatars]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  };

  const equipHandler = (gateFn: GateFn, sentinel: boolean) => async (req: Request, res: Response) => {
    try {
      const g = await gateFn(req, res); if (!g) return;
      if (limited(g.uid + (sentinel ? ":sav" : ":aav"), 60)) return res.status(429).json({ success: false, error: "Trop de changements. Réessaie plus tard." });
      const avatarId = String(req.body?.avatarId ?? "").trim();
      if (!avatarId || avatarId.length > 100 || /[\\/:]/.test(avatarId)) return res.status(400).json({ success: false, error: "Avatar invalide." });
      let value = "";
      if (avatarId === "none") value = DEFAULT_NEUTRAL_PUBLIC_AVATAR;
      else {
        const robot = PUBLIC_ROBOT_AVATARS.find(r => r.id === avatarId);
        if (robot) value = robot.url;
        else {
          const inv = await g.db.collection("users").doc(g.uid).collection("avatarInventory").doc(avatarId).get();
          if (!inv.exists) return res.status(403).json({ success: false, error: "Tu ne possèdes pas cet avatar. Achète-le d'abord dans la boutique." });
          const cat = await g.db.collection("avatarCatalog").doc(avatarId).get();
          if (cat.exists && cat.data()?.sentinelOnly && !sentinel) return res.status(403).json({ success: false, error: "Cet avatar est réservé aux Sentinelles." });
          const asset = await g.db.collection("avatarPremiumAssets").doc(avatarId).get();
          const svg = asset.exists ? String(asset.data()?.svg || "") : "";
          if (!svg) return res.status(500).json({ success: false, error: "Ressource de l'avatar introuvable." });
          const tag = `<desc>afrisos-premium:${avatarId}</desc>`;
          const marked = svg.includes(tag) ? svg : svg.replace(/<svg[^>]*>/i, `$&\n  ${tag}`);
          value = "data:image/svg+xml;utf8," + encodeURIComponent(marked);
        }
      }
      const nowIso = new Date().toISOString();
      const patch: Record<string, any> = sentinel
        ? { sentinelAvatar: value, sentinelAvatarId: avatarId, publicAvatar: value, updatedAt: nowIso }
        : { anonymousAvatar: value, anonymousAvatarId: avatarId, publicAvatar: value, updatedAt: nowIso };
      if (sentinel && !g.isFounder) {
        // On garde l'avatar d'anonymat de côté pour pouvoir le réafficher dans l'application
        const cur = (await g.db.collection("users").doc(g.uid).get()).data() || {};
        if (!cur.anonymousAvatar && cur.publicAvatar && cur.publicAvatar !== value) patch.anonymousAvatar = cur.publicAvatar;
      }
      if (!sentinel) {
        // Une Sentinelle active publie avec son avatar de Sentinelle : l'avatar d'anonymat ne le remplace pas
        const cur = (await g.db.collection("users").doc(g.uid).get()).data() || {};
        if (cur.sentinelAvatar) delete patch.publicAvatar;
      }
      await g.db.collection("users").doc(g.uid).set(patch, { merge: true });
      if (sentinel) {
        const pr = g.db.collection("sentinelProfiles").doc(g.uid);
        if ((await pr.get()).exists) await pr.set({ avatar: value, updatedAt: nowIso }, { merge: true });
      }
      res.json({ success: true, avatarId, avatar: value });
    } catch (e: any) { console.error("[avatar equip]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  };

  // Photo affichée dans l'application, pour la personne seule (jamais sur les publications)
  app.post("/api/avatar-display-mode", async (req, res) => {
    try {
      const g = await citizenGate(req, res); if (!g) return;
      const mode = String(req.body?.mode ?? "");
      if (!["profile", "sentinel", "anonymity"].includes(mode)) return res.status(400).json({ success: false, error: "Choix invalide." });
      if (mode === "sentinel") {
        const u = (await g.db.collection("users").doc(g.uid).get()).data() || {};
        if (!u.sentinelAvatar) return res.status(400).json({ success: false, error: "Choisis d'abord un avatar dans ton espace Sentinelle." });
      }
      await g.db.collection("users").doc(g.uid).set({ avatarDisplayMode: mode, updatedAt: new Date().toISOString() }, { merge: true });
      res.json({ success: true, mode });
    } catch (e: any) { console.error("[display mode]", e); res.status(500).json({ success: false, error: "Erreur serveur." }); }
  });

  app.get("/api/sentinel/avatars", listHandler(gate, true));
  app.post("/api/sentinel/avatar", equipHandler(gate, true));
  app.get("/api/anonymity/avatars", listHandler(citizenGate, false));
  app.post("/api/anonymity/avatar", equipHandler(citizenGate, false));
}
