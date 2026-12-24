// Cadeau de protection : codes cadeau à usage unique.
// - « tokens » : un citoyen transforme une partie de ses jetons en code à offrir (les jetons sont retirés tout de suite, rendus s'il annule).
// - « family_plan » : créé par le Fondateur seulement (offrir un Cercle familial pour 1, 3 ou 12 mois). Le proche ne paie rien.
// Le code n'est montré qu'UNE fois à sa création ; seule son empreinte (SHA-256) est conservée. Les clients n'ont aucun accès direct à giftCodes.
import type express from "express";
import { createHash, randomInt } from "node:crypto";
import { capBalance } from "../wallet/balanceCap";

export const GIFT_MIN_TOKENS = 20;
export const GIFT_MAX_TOKENS = 2000;
export const GIFT_TOKEN_EXPIRY_DAYS = 30;
export const GIFT_FAMILY_EXPIRY_DAYS = 90;
export const GIFT_FAMILY_PLANS = ["PLUS", "PRO", "MAX"] as const;
export const GIFT_FAMILY_MONTHS = [1, 3, 12] as const;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface ProtectionGiftDeps {
  getDb: () => any;
  authenticate: (req: express.Request) => Promise<any>;
  rejectIfEmailUnverified: (res: express.Response, user: any) => boolean;
  moduleAllowed: (req: express.Request) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  rateLimit: (scope: string, subject: string, max: number, windowMs: number) => Promise<boolean>;
  verifyFounder: (req: express.Request) => Promise<{ authorized: boolean; uid?: string }>;
  /** Nombre de membres du plan Famille (selon la configuration) */
  familyPlanMaxMembers: (plan: string) => Promise<number>;
  now?: () => Date;
  randomCode?: () => string;
}

export function generateGiftCode(): string {
  let raw = "";
  for (let i = 0; i < 12; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function normalizeGiftCode(input: unknown): string {
  return String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32);
}

export function hashGiftCode(input: unknown): string {
  return createHash("sha256").update(normalizeGiftCode(input)).digest("hex");
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function registerProtectionGiftRoutes(app: express.Express, deps: ProtectionGiftDeps) {
  const nowDate = () => (deps.now ? deps.now() : new Date());
  const newCode = () => (deps.randomCode ? deps.randomCode() : generateGiftCode());

  async function citizenGate(req: express.Request, res: express.Response) {
    const user = await deps.authenticate(req);
    if (!user?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (deps.rejectIfEmailUnverified(res, user)) return null;
    const db = deps.getDb();
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    const mod = await deps.moduleAllowed(req);
    if (!mod.allowed) { res.status(mod.status || 403).json({ success: false, error: mod.error || "Cette fonction n'est pas disponible." }); return null; }
    return { user, db };
  }

  const walletRefs = (db: any, uid: string) => ({
    main: db.collection("users").doc(uid).collection("tokenWallet").doc("main"),
    current: db.collection("users").doc(uid).collection("tokenWallet").doc("current")
  });
  const balanceOf = (mainSnap: any, curSnap: any) =>
    mainSnap?.exists ? Number(mainSnap.data()?.balance ?? 0) : curSnap?.exists ? Number(curSnap.data()?.balance ?? 0) : 0;

  // 1. Offrir des jetons : crée un code (les jetons sont retirés du portefeuille immédiatement)
  app.post("/api/gifts/tokens/create", async (req, res) => {
    try {
      const g = await citizenGate(req, res);
      if (!g) return;
      const uid: string = g.user.uid;
      const tokens = Number(req.body?.tokens);
      if (!Number.isInteger(tokens) || tokens < GIFT_MIN_TOKENS || tokens > GIFT_MAX_TOKENS) {
        return res.status(400).json({ success: false, error: `Choisis entre ${GIFT_MIN_TOKENS} et ${GIFT_MAX_TOKENS} jetons.` });
      }
      if (!(await deps.rateLimit("gift_create", uid, 5, HOUR)) || !(await deps.rateLimit("gift_create_day", uid, 10, DAY))) {
        return res.status(429).json({ success: false, error: "Trop de cadeaux en peu de temps. Réessaie plus tard." });
      }
      const code = newCode();
      const id = hashGiftCode(code);
      const nowIso = nowDate().toISOString();
      const expiresAt = new Date(nowDate().getTime() + GIFT_TOKEN_EXPIRY_DAYS * DAY).toISOString();
      const w = walletRefs(g.db, uid);
      const giftRef = g.db.collection("giftCodes").doc(id);
      const ledgerRef = g.db.collection("tokenLedger").doc();
      const out = await g.db.runTransaction(async (tx: any) => {
        const [mainSnap, curSnap, giftSnap] = await Promise.all([tx.get(w.main), tx.get(w.current), tx.get(giftRef)]);
        if (giftSnap.exists) return { status: 500, body: { success: false, error: "Réessaie dans un instant." } };
        const balance = balanceOf(mainSnap, curSnap);
        if (balance < tokens) return { status: 402, body: { success: false, error: "Tu n'as pas assez de jetons.", missingTokens: tokens - balance } };
        const after = balance - tokens;
        tx.set(w.main, { balance: after, updatedAt: nowIso }, { merge: true });
        tx.set(w.current, { balance: after, updatedAt: nowIso }, { merge: true });
        tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "gift_create", amount: -tokens, giftId: id, balanceAfter: after, createdAt: nowIso });
        tx.set(giftRef, { id, kind: "tokens", tokens, createdBy: uid, createdAt: nowIso, expiresAt, status: "ACTIVE" });
        return { status: 200, body: { success: true, code, giftId: id, tokens, expiresAt, balanceAfter: after } };
      });
      return res.status(out.status).json(out.body);
    } catch (err) {
      console.error("[Gift create]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la création du cadeau." });
    }
  });

  // 2. Utiliser un code cadeau (jetons OU Cercle familial)
  app.post("/api/gifts/redeem", async (req, res) => {
    try {
      const g = await citizenGate(req, res);
      if (!g) return;
      const uid: string = g.user.uid;
      if (!(await deps.rateLimit("gift_redeem", uid, 10, HOUR))) {
        return res.status(429).json({ success: false, error: "Trop d'essais. Réessaie plus tard." });
      }
      const norm = normalizeGiftCode(req.body?.code);
      if (norm.length !== 12) return res.status(400).json({ success: false, error: "Code non valide." });
      const id = hashGiftCode(norm);
      const giftRef = g.db.collection("giftCodes").doc(id);

      // Cercle de la personne (pour un cadeau « Cercle familial »)
      let circleId = String(req.body?.circleId || "").slice(0, 128);
      const pre = await giftRef.get();
      if (pre.exists && pre.data()?.kind === "family_plan" && !circleId) {
        const q = await g.db.collection("familyCircles").where("ownerId", "==", uid).limit(1).get();
        if (!q.empty) circleId = q.docs[0].id;
      }
      let planMax = 0;
      if (pre.exists && pre.data()?.kind === "family_plan") planMax = await deps.familyPlanMaxMembers(String(pre.data()?.plan || ""));

      const nowMs = nowDate().getTime();
      const nowIso = nowDate().toISOString();
      const w = walletRefs(g.db, uid);
      const ledgerRef = g.db.collection("tokenLedger").doc();
      const circleRef = circleId ? g.db.collection("familyCircles").doc(circleId) : null;

      const out = await g.db.runTransaction(async (tx: any) => {
        const giftSnap = await tx.get(giftRef);
        const mainSnap = await tx.get(w.main);
        const curSnap = await tx.get(w.current);
        const circleSnap = circleRef ? await tx.get(circleRef) : null;
        const bad = { status: 400, body: { success: false, error: "Ce code n'est pas valide ou a déjà été utilisé." } };
        if (!giftSnap.exists) return bad;
        const gift: any = giftSnap.data();
        if (gift.status !== "ACTIVE") return bad;
        if (Date.parse(gift.expiresAt) <= nowMs) return { status: 400, body: { success: false, error: "Ce code a expiré." } };

        if (gift.kind === "tokens") {
          if (gift.createdBy === uid) {
            return { status: 400, body: { success: false, error: "C'est ton propre cadeau : offre-le à quelqu'un, ou annule-le pour récupérer tes jetons." } };
          }
          const tokens = Number(gift.tokens);
          if (!Number.isInteger(tokens) || tokens < 1) return bad;
          const after = capBalance(balanceOf(mainSnap, curSnap) + tokens);
          tx.set(w.main, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(w.current, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "gift_redeem", amount: tokens, giftId: id, balanceAfter: after, createdAt: nowIso });
          tx.update(giftRef, { status: "REDEEMED", redeemedBy: uid, redeemedAt: nowIso });
          return { status: 200, body: { success: true, kind: "tokens", tokens, balanceAfter: after, message: `🎁 ${tokens} jetons ajoutés à ton portefeuille.` } };
        }

        if (gift.kind === "family_plan") {
          if (!circleRef || !circleSnap || !circleSnap.exists) {
            return { status: 409, body: { success: false, error: "Crée d'abord ton Cercle familial (c'est gratuit), puis entre ton code." } };
          }
          const c: any = circleSnap.data();
          if (c.ownerId !== uid) return { status: 403, body: { success: false, error: "Seul le propriétaire du cercle peut utiliser ce code." } };
          if (c.status === "BLOCKED") return { status: 403, body: { success: false, error: "Ce cercle familial est suspendu." } };
          const activePaid = c.plan && c.plan !== "FREE" && c.expiryDate && Date.parse(c.expiryDate) > nowMs;
          if (activePaid && c.plan !== gift.plan) {
            return { status: 409, body: { success: false, error: "Ton cercle a déjà un autre abonnement actif. Réessaie quand il sera terminé." } };
          }
          if (!planMax) return { status: 500, body: { success: false, error: "Offre indisponible." } };
          const base = activePaid ? Date.parse(c.expiryDate) : nowMs;
          const expiryDate = new Date(base + Number(gift.months) * 30 * DAY).toISOString();
          tx.update(circleRef, { plan: gift.plan, maxMembers: planMax, active: true, isTrial: false, startDate: activePaid ? c.startDate || nowIso : nowIso, expiryDate, updatedAt: nowIso });
          tx.update(giftRef, { status: "REDEEMED", redeemedBy: uid, redeemedAt: nowIso, redeemedCircleId: circleId });
          return { status: 200, body: { success: true, kind: "family_plan", plan: gift.plan, maxMembers: planMax, expiryDate, message: "🎁 Ton Cercle familial est activé. Merci à celui qui te l'offre !" } };
        }
        return bad;
      });
      return res.status(out.status).json(out.body);
    } catch (err) {
      console.error("[Gift redeem]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'utilisation du code." });
    }
  });

  // 3. Mes cadeaux (sans jamais renvoyer le code)
  app.get("/api/gifts/mine", async (req, res) => {
    try {
      const g = await citizenGate(req, res);
      if (!g) return;
      const snap = await g.db.collection("giftCodes").where("createdBy", "==", g.user.uid).limit(30).get();
      const gifts = snap.docs
        .map((d: any) => d.data())
        .map((x: any) => ({ id: x.id, kind: x.kind, tokens: x.tokens ?? null, plan: x.plan ?? null, months: x.months ?? null, status: x.status, createdAt: x.createdAt, expiresAt: x.expiresAt }))
        .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.json({ success: true, gifts });
    } catch (err) {
      console.error("[Gift mine]", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement." });
    }
  });

  // 4. Annuler un cadeau pas encore utilisé : les jetons reviennent
  app.post("/api/gifts/cancel", async (req, res) => {
    try {
      const g = await citizenGate(req, res);
      if (!g) return;
      const uid: string = g.user.uid;
      if (!(await deps.rateLimit("gift_cancel", uid, 20, HOUR))) return res.status(429).json({ success: false, error: "Trop d'essais. Réessaie plus tard." });
      const id = String(req.body?.giftId || "").slice(0, 128);
      if (!/^[a-f0-9]{64}$/.test(id)) return res.status(400).json({ success: false, error: "Cadeau introuvable." });
      const giftRef = g.db.collection("giftCodes").doc(id);
      const w = walletRefs(g.db, uid);
      const ledgerRef = g.db.collection("tokenLedger").doc();
      const nowIso = nowDate().toISOString();
      const out = await g.db.runTransaction(async (tx: any) => {
        const giftSnap = await tx.get(giftRef);
        const mainSnap = await tx.get(w.main);
        const curSnap = await tx.get(w.current);
        if (!giftSnap.exists || giftSnap.data()?.createdBy !== uid || giftSnap.data()?.kind !== "tokens") {
          return { status: 404, body: { success: false, error: "Cadeau introuvable." } };
        }
        const gift: any = giftSnap.data();
        if (gift.status !== "ACTIVE") return { status: 409, body: { success: false, error: "Ce cadeau a déjà été utilisé ou annulé." } };
        const after = capBalance(balanceOf(mainSnap, curSnap) + Number(gift.tokens));
        tx.set(w.main, { balance: after, updatedAt: nowIso }, { merge: true });
        tx.set(w.current, { balance: after, updatedAt: nowIso }, { merge: true });
        tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "gift_refund", amount: Number(gift.tokens), giftId: id, balanceAfter: after, createdAt: nowIso });
        tx.update(giftRef, { status: "CANCELLED", cancelledAt: nowIso });
        return { status: 200, body: { success: true, refunded: Number(gift.tokens), balanceAfter: after } };
      });
      return res.status(out.status).json(out.body);
    } catch (err) {
      console.error("[Gift cancel]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de l'annulation." });
    }
  });

  // 5. Fondateur : créer un code « Cercle familial offert »
  app.post("/api/founder/gifts/family/create", async (req, res) => {
    try {
      const f = await deps.verifyFounder(req);
      if (!f.authorized || !f.uid) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const plan = String(req.body?.plan || "");
      const months = Number(req.body?.months);
      if (!(GIFT_FAMILY_PLANS as readonly string[]).includes(plan)) return res.status(400).json({ success: false, error: "Offre non valide." });
      if (!(GIFT_FAMILY_MONTHS as readonly number[]).includes(months)) return res.status(400).json({ success: false, error: "Durée non valide (1, 3 ou 12 mois)." });
      if (!(await deps.rateLimit("gift_family_create", f.uid, 30, HOUR))) return res.status(429).json({ success: false, error: "Trop de codes en peu de temps." });
      const note = String(req.body?.note ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, 80);
      const code = newCode();
      const id = hashGiftCode(code);
      const nowIso = nowDate().toISOString();
      const ref = db.collection("giftCodes").doc(id);
      if ((await ref.get()).exists) return res.status(500).json({ success: false, error: "Réessaie dans un instant." });
      await ref.set({
        id, kind: "family_plan", plan, months, note: note || null, createdBy: f.uid, createdAt: nowIso,
        expiresAt: new Date(nowDate().getTime() + GIFT_FAMILY_EXPIRY_DAYS * DAY).toISOString(), status: "ACTIVE"
      });
      return res.status(201).json({ success: true, code, giftId: id, plan, months });
    } catch (err) {
      console.error("[Gift family create]", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la création du code." });
    }
  });

  app.get("/api/founder/gifts/family/list", async (req, res) => {
    try {
      const f = await deps.verifyFounder(req);
      if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const snap = await db.collection("giftCodes").where("kind", "==", "family_plan").limit(50).get();
      const gifts = snap.docs
        .map((d: any) => d.data())
        .map((x: any) => ({ id: x.id, plan: x.plan, months: x.months, note: x.note ?? null, status: x.status, createdAt: x.createdAt, expiresAt: x.expiresAt }))
        .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return res.json({ success: true, gifts });
    } catch (err) {
      console.error("[Gift family list]", err);
      return res.status(500).json({ success: false, error: "Erreur lors du chargement." });
    }
  });
}
