/**
 * Choix payant du prestataire (jetons) + messagerie client ↔ prestataire.
 * Tout se décide ici, côté serveur : prix, délai, solde, numéros.
 */
import express from "express";
import { proximity } from "../../src/shared/partnerMatching";
import { computeReputation } from "../../src/shared/partnerDossier";
import {
  PartnerChoiceSettings,
  normalizeChoiceSettings,
  choicePriceFor,
  choiceWindowMs,
} from "../../src/shared/partnerChoice";
import type { PartnerRoutesDeps } from "./partnerRoutes";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const FOUNDER_NOTIFY_UID = "kdeTDfUnE9PlbxzXAA4o5d4gcVw2";
const SETTINGS_PATH = ["systemSettings", "partnerChoiceSettings"] as const;

export async function loadChoiceSettings(db: any): Promise<PartnerChoiceSettings> {
  try {
    const s = await db.collection(SETTINGS_PATH[0]).doc(SETTINGS_PATH[1]).get();
    return normalizeChoiceSettings(s.exists ? s.data() : null);
  } catch {
    return normalizeChoiceSettings(null);
  }
}

async function pushNotification(db: any, uid: string, title: string, message: string, metadata: Record<string, unknown>) {
  try {
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await db.collection("users").doc(uid).collection("notifications").doc(id).set({
      id, title, message, type: "system", read: false, createdAt: new Date().toISOString(), metadata,
    });
  } catch { /* meilleur effort */ }
}

/** Envoie la demande à tous les prestataires proches, actifs et disponibles (sauf un éventuel exclu). */
export async function notifyNearbyPartners(db: any, request: any, requestId: string, opts: { excludePartnerId?: string } = {}) {
  try {
    const ps = await db.collection("partners").where("status", "==", "ACTIVE").where("serviceCategories", "array-contains", String(request.category)).limit(200).get();
    await Promise.all(ps.docs.map(async (p: any) => {
      const d = p.data();
      if (!d.userId || d.userId === request.userId || d.availability === "OFFLINE" || d.isDemo === true) return;
      if (opts.excludePartnerId && p.id === opts.excludePartnerId) return;
      if (!proximity(d.location, request.location).inRange) return;
      await pushNotification(db, d.userId, "Nouvelle demande de service",
        `Un citoyen près de vous cherche un prestataire (${String(request.category)}). Ouvrez votre espace prestataire pour répondre.`,
        { kind: "partner_new_request", requestId });
    }));
  } catch (e: any) {
    console.warn("[services/request] notification prestataires:", e?.message || e);
  }
}

export interface ApplyChoiceArgs {
  db: any;
  uid: string;
  request: any;
  requestId: string;
  chosenPartnerId: string;
  rulesAccepted: boolean;
  isFounder: boolean;
}

/** Vérifie, débite les jetons et écrit la demande dans UNE transaction. */
export async function applyChoiceAndCreate(a: ApplyChoiceArgs): Promise<{ ok: true; request: any } | { ok: false; status: number; error: string; code?: string }> {
  const { db, uid, request, requestId, chosenPartnerId, rulesAccepted, isFounder } = a;
  const settings = await loadChoiceSettings(db);
  if (!settings.enabled && !isFounder) return { ok: false, status: 403, error: "Le choix du prestataire n'est pas encore disponible.", code: "CHOICE_DISABLED" };
  if (rulesAccepted !== true) return { ok: false, status: 400, error: "Vous devez lire et accepter les règles avant de choisir.", code: "RULES_REQUIRED" };

  const partnerSnap = await db.collection("partners").doc(chosenPartnerId).get();
  if (!partnerSnap.exists) return { ok: false, status: 404, error: "Prestataire introuvable.", code: "PARTNER_NOT_FOUND" };
  const p: any = partnerSnap.data();
  if (p.status !== "ACTIVE" || p.isDemo === true || p.userId === uid) return { ok: false, status: 409, error: "Ce prestataire n'est pas disponible.", code: "PARTNER_UNAVAILABLE" };
  if (p.availability !== "AVAILABLE") return { ok: false, status: 409, error: "Ce prestataire n'est pas disponible en ce moment.", code: "PARTNER_UNAVAILABLE" };
  if (!(p.serviceCategories || []).includes(request.category)) return { ok: false, status: 409, error: "Ce prestataire ne propose pas ce service.", code: "PARTNER_CATEGORY" };
  if (!proximity(p.location, request.location).inRange) return { ok: false, status: 409, error: "Ce prestataire est trop loin de votre position.", code: "PARTNER_FAR" };

  const rep = computeReputation(p);
  const price = choicePriceFor(rep.level, settings).tokens;
  const windowMs = choiceWindowMs(request.urgency, settings);

  let phone = "";
  try {
    const cs = await db.collection("partners").doc(chosenPartnerId).collection("private").doc("contact").get();
    phone = cs.exists ? clean((cs.data() as any)?.contactPhone, 24) : "";
  } catch { /* sans numéro */ }

  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + windowMs).toISOString();
  const main = db.collection("users").doc(uid).collection("tokenWallet").doc("main");
  const cur = db.collection("users").doc(uid).collection("tokenWallet").doc("current");
  const ledgerRef = db.collection("tokenLedger").doc(`choice_${requestId}`);
  const reqRef = db.collection("serviceRequests").doc(requestId);

  const fields = {
    chosenPartnerId,
    chosenPartnerName: clean(p.displayName || p.businessName, 80),
    choiceStatus: "PENDING",
    choiceExpiresAt: expiresIso,
    choiceTokens: price,
    ...(phone ? { partnerPhone: phone, phoneRevealedAt: nowIso } : {}),
  };
  const full = { ...request, ...fields };

  try {
    await db.runTransaction(async (tx: any) => {
      const [ms, cs, ls] = await Promise.all([tx.get(main), tx.get(cur), tx.get(ledgerRef)]);
      if (ls.exists) throw new Error("ALREADY_DONE");
      const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : cs.exists ? cs.data()?.balance : 0)) || 0;
      if (bal < price) {
        const e: any = new Error("INSUFFICIENT_TOKENS");
        e.needed = price; e.balance = bal;
        throw e;
      }
      const nb = bal - price;
      tx.set(main, { balance: nb, updatedAt: nowIso }, { merge: true });
      tx.set(cur, { balance: nb, updatedAt: nowIso }, { merge: true });
      tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "partner_choice", amount: -price, balanceAfter: nb, note: `Choix du prestataire (${fields.chosenPartnerName || chosenPartnerId})`, createdAt: nowIso, requestId });
      tx.set(reqRef, full);
    });
  } catch (e: any) {
    if (e?.message === "INSUFFICIENT_TOKENS") return { ok: false, status: 402, error: `Il vous faut ${e.needed} jetons (vous en avez ${e.balance}).`, code: "INSUFFICIENT_TOKENS" };
    if (e?.message === "ALREADY_DONE") return { ok: false, status: 409, error: "Demande déjà enregistrée.", code: "ALREADY_DONE" };
    console.error("[partnerChoice] transaction:", e?.message || e);
    return { ok: false, status: 500, error: "Impossible d'enregistrer votre choix pour le moment. Aucun jeton n'a été prélevé." };
  }

  // Le prestataire choisi est prévenu ; les autres le seront à la fin du délai, s'il n'a pas pris la demande.
  void pushNotification(db, p.userId, "⭐ Un client vous a choisi",
    `Un citoyen vous a choisi (${String(request.category)}). Vous avez ${Math.round(windowMs / 60000)} min pour répondre : ouvrez votre espace prestataire.`,
    { kind: "partner_chosen", requestId });
  // Le Fondateur suit les revenus en jetons.
  void pushNotification(db, FOUNDER_NOTIFY_UID, "Choix payant du prestataire",
    `Un citoyen a payé ${price} jetons pour choisir ${fields.chosenPartnerName || "un prestataire"} (${String(request.category)}).`,
    { kind: "partner_choice_paid", requestId, tokens: price });
  setTimeout(() => {
    void (async () => {
      try {
        const cur2 = await reqRef.get();
        const d: any = cur2.exists ? cur2.data() : null;
        if (d && d.status === "SEARCHING" && d.choiceStatus === "PENDING") {
          await reqRef.update({ choiceStatus: "EXPIRED", updatedAt: new Date().toISOString() });
          await pushNotification(db, d.userId, "Le prestataire n'a pas répondu",
            "Votre demande est maintenant envoyée à tous les prestataires proches : le premier qui accepte la prend.", { kind: "choice_expired", requestId });
          await notifyNearbyPartners(db, d, requestId);
        }
      } catch { /* la liste s'ouvre d'elle-même à la fin du délai */ }
    })();
  }, windowMs + 1500);
  return { ok: true, request: full };
}

export function registerPartnerChoiceRoutes(app: express.Express, deps: PartnerRoutesDeps) {
  const guard = async (req: express.Request, res: express.Response) => {
    const db = deps.getAdminDb();
    if (!db) { res.status(503).json({ success: false, error: "Base de données indisponible." }); return null; }
    const authUser = (req as any)._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (deps.rejectIfEmailUnverified(res, authUser)) return null;
    return { db, authUser };
  };

  // Réglages publics (prix, délais) + solde de jetons de l'utilisateur.
  app.get("/api/services/choice/config", async (req, res) => {
    const g = await guard(req, res); if (!g) return;
    const { db, authUser } = g;
    try {
      const settings = await loadChoiceSettings(db);
      let isFounder = false;
      try { isFounder = (await deps.verifyFounderAuth(req)).authorized === true; } catch { /* non fondateur */ }
      const [ms, cs] = await Promise.all([
        db.collection("users").doc(authUser.uid).collection("tokenWallet").doc("main").get(),
        db.collection("users").doc(authUser.uid).collection("tokenWallet").doc("current").get(),
      ]);
      const balance = Math.floor(Number(ms.exists ? ms.data()?.balance : cs.exists ? cs.data()?.balance : 0)) || 0;
      return res.json({ success: true, enabled: settings.enabled || isFounder, settings, balance });
    } catch {
      return res.status(500).json({ success: false, error: "Lecture impossible." });
    }
  });

  app.get("/api/admin/services/choice/settings", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    return res.json({ success: true, settings: await loadChoiceSettings(db) });
  });

  app.post("/api/admin/services/choice/settings", async (req, res) => {
    const f = await deps.verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: f.error || "Réservé au Fondateur." });
    const db = deps.getAdminDb();
    if (!db) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const settings = normalizeChoiceSettings(req.body?.settings);
    await db.collection(SETTINGS_PATH[0]).doc(SETTINGS_PATH[1]).set({ ...settings, updatedAt: new Date().toISOString(), updatedBy: f.uid || "" });
    return res.json({ success: true, settings });
  });

  // Le prestataire choisi refuse : la demande s'ouvre tout de suite à tous les autres.
  app.post("/api/services/choice/refuse", async (req, res) => {
    const g = await guard(req, res); if (!g) return;
    const { db, authUser } = g;
    const requestId = clean(req.body?.requestId, 128);
    if (!requestId) return res.status(400).json({ success: false, error: "Demande invalide." });
    try {
      const ref = db.collection("serviceRequests").doc(requestId);
      const snap = await ref.get();
      const r: any = snap.exists ? snap.data() : null;
      if (!r || !r.chosenPartnerId) return res.status(404).json({ success: false, error: "Demande introuvable." });
      const ps = await db.collection("partners").doc(r.chosenPartnerId).get();
      if (!ps.exists || (ps.data() as any).userId !== authUser.uid) return res.status(403).json({ success: false, error: "Cette demande ne vous est pas destinée." });
      if (r.status !== "SEARCHING" || r.choiceStatus !== "PENDING") return res.json({ success: true, already: true });
      await ref.update({ choiceStatus: "DECLINED", rejectedPartnerIds: Array.from(new Set([...(r.rejectedPartnerIds || []), r.chosenPartnerId])), updatedAt: new Date().toISOString() });
      await pushNotification(db, r.userId, "Le prestataire a refusé",
        "Votre demande est maintenant envoyée à tous les prestataires proches : le premier qui accepte la prend.", { kind: "choice_declined", requestId });
      await notifyNearbyPartners(db, r, requestId, { excludePartnerId: r.chosenPartnerId });
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: "Action impossible." });
    }
  });

  // ----- Messagerie : seulement le client et le prestataire choisi / assigné -----
  const participantOf = async (db: any, requestId: string, uid: string) => {
    const snap = await db.collection("serviceRequests").doc(requestId).get();
    if (!snap.exists) return null;
    const r: any = snap.data();
    if (!r.chosenPartnerId && !r.assignedPartnerId) return null;
    if (r.userId === uid) return { r, role: "CLIENT" as const, other: "" };
    const pid = r.assignedPartnerId || r.chosenPartnerId;
    const ps = await db.collection("partners").doc(pid).get();
    if (ps.exists && (ps.data() as any).userId === uid) return { r, role: "PARTNER" as const, other: r.userId as string };
    return null;
  };

  app.get("/api/services/request/:id/messages", async (req, res) => {
    const g = await guard(req, res); if (!g) return;
    const { db, authUser } = g;
    const id = clean(req.params.id, 128);
    try {
      const me = await participantOf(db, id, authUser.uid);
      if (!me) return res.status(403).json({ success: false, error: "Messagerie non disponible pour cette demande." });
      const snap = await db.collection("serviceRequests").doc(id).collection("messages").orderBy("createdAt", "desc").limit(100).get();
      const messages = snap.docs.map((d: any) => d.data()).reverse().map((m: any) => ({ id: m.id, from: m.from, text: m.text, createdAt: m.createdAt }));
      return res.json({ success: true, role: me.role, messages });
    } catch {
      return res.status(500).json({ success: false, error: "Lecture impossible." });
    }
  });

  app.post("/api/services/request/:id/messages", async (req, res) => {
    const g = await guard(req, res); if (!g) return;
    const { db, authUser } = g;
    const id = clean(req.params.id, 128);
    const text = clean(req.body?.text, 500);
    if (!text) return res.status(400).json({ success: false, error: "Message vide." });
    try {
      if (deps.consumeFirestoreRateLimit) {
        const rl = await deps.consumeFirestoreRateLimit({ scope: "svc_message", subject: authUser.uid, max: 30, windowMs: 60_000 } as any);
        if (!rl.allowed) return res.status(429).json({ success: false, error: "Trop de messages, patientez un instant." });
      }
      const me = await participantOf(db, id, authUser.uid);
      if (!me) return res.status(403).json({ success: false, error: "Messagerie non disponible pour cette demande." });
      const ref = db.collection("serviceRequests").doc(id).collection("messages").doc();
      const nowIso = new Date().toISOString();
      await ref.set({ id: ref.id, from: me.role, uid: authUser.uid, text, createdAt: nowIso });
      // Prévenir l'autre personne, au plus une fois toutes les 2 minutes.
      const last = Date.parse(String((me.r as any)[`lastMsgNotif_${me.role}`] || ""));
      if (!Number.isFinite(last) || Date.now() - last > 120_000) {
        let target = me.other;
        if (me.role === "CLIENT") {
          const pid = me.r.assignedPartnerId || me.r.chosenPartnerId;
          const ps = await db.collection("partners").doc(pid).get();
          target = ps.exists ? (ps.data() as any).userId : "";
        }
        if (target) await pushNotification(db, target, "Nouveau message", me.role === "CLIENT" ? "Le client vous a écrit sur sa demande de service." : "Votre prestataire vous a écrit.", { kind: "service_message", requestId: id });
        await db.collection("serviceRequests").doc(id).update({ [`lastMsgNotif_${me.role}`]: nowIso }).catch(() => {});
      }
      return res.json({ success: true, message: { id: ref.id, from: me.role, text, createdAt: nowIso } });
    } catch {
      return res.status(500).json({ success: false, error: "Envoi impossible." });
    }
  });
}
