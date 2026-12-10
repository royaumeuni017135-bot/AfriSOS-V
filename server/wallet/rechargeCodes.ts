import crypto from "crypto";
import type { Express, Request, Response } from "express";
import { capBalance } from "./balanceCap";

/**
 * Codes de recharge de jetons.
 * - Une personne qui a l'application « achète » un code avec ses propres jetons (valeur identique, aucun frais).
 * - Elle le donne à quelqu'un qui n'a pas l'application : cette personne le tape dans le USSD (ou dans l'app).
 * - Le code (12 chiffres, saisissable au clavier USSD) n'est montré qu'UNE fois ; seule son empreinte (HMAC) est gardée.
 * - Un code ne sert qu'une fois, expire après 90 jours, peut être annulé (remboursé) tant qu'il n'est pas utilisé.
 */
export const RECHARGE_MIN_TOKENS = 5;
export const RECHARGE_MAX_TOKENS = 1000;
const EXPIRY_DAYS = 90;
const MAX_ACTIVE_PER_USER = 20;

export class RechargeError extends Error {
  constructor(public code: string, message: string, public extra: Record<string, any> = {}) { super(message); }
}

function pepper(): string {
  if (process.env.RECHARGE_CODE_PEPPER) return process.env.RECHARGE_CODE_PEPPER;
  // Sans secret dédié, on dérive une clé du compte de service (jamais publique) :
  // jamais de valeur par défaut connue en production, sinon les codes à 12 chiffres
  // pourraient être retrouvés hors-ligne si la base fuyait.
  const secret = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.ENGINE_ENCRYPTION_SECRET;
  if (secret) return crypto.createHmac("sha256", "afrisos-recharge-v1").update(secret).digest("hex");
  return "afrisos-recharge-default-pepper"; // développement et tests uniquement
}

export function normalizeRechargeCode(raw: unknown): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return /^\d{12}$/.test(digits) ? digits : null;
}

export function hashRechargeCode(code: string): string {
  return crypto.createHmac("sha256", pepper()).update(code).digest("hex");
}

export function formatRechargeCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

function generateCode(): string {
  let s = "";
  for (let i = 0; i < 12; i++) s += crypto.randomInt(0, 10).toString();
  return s;
}

// Limiteur d'essais ratés (par clé : numéro de téléphone empreinte ou uid)
const failures = new Map<string, number[]>();
const MAX_FAILS_PER_HOUR = 5;
function failCount(key: string): number {
  const now = Date.now();
  const l = (failures.get(key) || []).filter(t => now - t < 3600_000);
  failures.set(key, l);
  return l.length;
}
function addFail(key: string) { const l = failures.get(key) || []; l.push(Date.now()); failures.set(key, l); }
export function _resetRechargeLimiter() { failures.clear(); }

function readBal(main: any, cur: any): number {
  if (main?.exists) return Number(main.data()?.balance ?? 0);
  if (cur?.exists) return Number(cur.data()?.balance ?? 0);
  return 0;
}

/** Achat d'un code avec ses propres jetons. Retourne le code EN CLAIR (une seule fois). */
export async function createRechargeCode(db: any, uid: string, amountTokens: number, idempotencyKey: string) {
  const amount = Math.floor(Number(amountTokens));
  if (!Number.isFinite(amount) || amount < RECHARGE_MIN_TOKENS || amount > RECHARGE_MAX_TOKENS) {
    throw new RechargeError("BAD_AMOUNT", `Montant entre ${RECHARGE_MIN_TOKENS} et ${RECHARGE_MAX_TOKENS} jetons.`);
  }
  const key = String(idempotencyKey || "").trim().slice(0, 100);
  if (!key) throw new RechargeError("NO_KEY", "Clé d'idempotence obligatoire.");

  const active = await db.collection("rechargeCodes").where("createdBy", "==", uid).where("status", "==", "ACTIVE").get();
  if (active.size >= MAX_ACTIVE_PER_USER) {
    throw new RechargeError("TOO_MANY", `Maximum ${MAX_ACTIVE_PER_USER} codes actifs. Annule ou attends l'utilisation des autres.`);
  }

  const code = generateCode();
  const hash = hashRechargeCode(code);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + EXPIRY_DAYS * 86400_000).toISOString();
  const userRef = db.collection("users").doc(uid);
  const mainRef = userRef.collection("tokenWallet").doc("main");
  const curRef = userRef.collection("tokenWallet").doc("current");
  const idemRef = db.collection("idempotencyKeys").doc(`recharge_create_${uid}_${key}`);
  const codeRef = db.collection("rechargeCodes").doc(hash);
  const ledgerRef = db.collection("tokenLedger").doc();

  await db.runTransaction(async (tx: any) => {
    const [idem, mainS, curS] = await Promise.all([tx.get(idemRef), tx.get(mainRef), tx.get(curRef)]);
    if (idem.exists) throw new RechargeError("REPLAY", "Cette demande a déjà été traitée.");
    const bal = readBal(mainS, curS);
    if (bal < amount) throw new RechargeError("FUNDS", "Jetons insuffisants.", { missingTokens: amount - bal });
    const after = bal - amount;
    tx.set(mainRef, { balance: after, updatedAt: nowIso }, { merge: true });
    tx.set(curRef, { balance: after, updatedAt: nowIso }, { merge: true });
    tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "recharge_code_create", amount: -amount, balanceAfter: after, idempotencyKey: key, createdAt: nowIso });
    tx.set(codeRef, { amountTokens: amount, createdBy: uid, createdAt: nowIso, expiresAt, status: "ACTIVE", last3: code.slice(-3) });
    tx.set(idemRef, { createdAt: nowIso, kind: "recharge_create" });
  });

  return { code, display: formatRechargeCode(code), amountTokens: amount, expiresAt, id: hash };
}

/** Utilisation d'un code : crédite les jetons du compte `uid`. `attemptKey` limite les essais ratés. */
export async function redeemRechargeCode(db: any, uid: string, rawCode: unknown, attemptKey: string) {
  if (failCount(attemptKey) >= MAX_FAILS_PER_HOUR) {
    throw new RechargeError("LOCKED", "Trop d'essais. Réessayez dans une heure.");
  }
  const code = normalizeRechargeCode(rawCode);
  if (!code) { addFail(attemptKey); throw new RechargeError("INVALID", "Code invalide : 12 chiffres attendus."); }

  const hash = hashRechargeCode(code);
  const nowIso = new Date().toISOString();
  const userRef = db.collection("users").doc(uid);
  const mainRef = userRef.collection("tokenWallet").doc("main");
  const curRef = userRef.collection("tokenWallet").doc("current");
  const codeRef = db.collection("rechargeCodes").doc(hash);
  const ledgerRef = db.collection("tokenLedger").doc();

  try {
    return await db.runTransaction(async (tx: any) => {
      const [codeS, mainS, curS] = await Promise.all([tx.get(codeRef), tx.get(mainRef), tx.get(curRef)]);
      if (!codeS.exists) throw new RechargeError("INVALID", "Code inconnu.");
      const c = codeS.data() || {};
      if (c.status === "REDEEMED") throw new RechargeError("USED", "Ce code a déjà été utilisé.");
      if (c.status !== "ACTIVE") throw new RechargeError("INVALID", "Code annulé.");
      if (c.expiresAt && String(c.expiresAt) < nowIso) throw new RechargeError("EXPIRED", "Ce code a expiré.");
      const amount = Number(c.amountTokens || 0);
      const after = capBalance(readBal(mainS, curS) + amount);
      tx.set(mainRef, { balance: after, updatedAt: nowIso }, { merge: true });
      tx.set(curRef, { balance: after, updatedAt: nowIso }, { merge: true });
      tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "recharge_code_redeem", amount, balanceAfter: after, codeRef: hash.slice(0, 12), createdAt: nowIso });
      tx.update(codeRef, { status: "REDEEMED", redeemedBy: uid, redeemedAt: nowIso });
      return { amountTokens: amount, balance: after };
    });
  } catch (e: any) {
    if (e instanceof RechargeError && (e.code === "INVALID" || e.code === "USED" || e.code === "EXPIRED")) addFail(attemptKey);
    throw e;
  }
}

/** Annulation d'un code non utilisé : les jetons reviennent à l'acheteur. */
export async function cancelRechargeCode(db: any, uid: string, id: string) {
  if (!/^[0-9a-f]{64}$/.test(id)) throw new RechargeError("INVALID", "Code inconnu.");
  const nowIso = new Date().toISOString();
  const userRef = db.collection("users").doc(uid);
  const mainRef = userRef.collection("tokenWallet").doc("main");
  const curRef = userRef.collection("tokenWallet").doc("current");
  const codeRef = db.collection("rechargeCodes").doc(id);
  const ledgerRef = db.collection("tokenLedger").doc();
  return db.runTransaction(async (tx: any) => {
    const [codeS, mainS, curS] = await Promise.all([tx.get(codeRef), tx.get(mainRef), tx.get(curRef)]);
    if (!codeS.exists || codeS.data()?.createdBy !== uid) throw new RechargeError("INVALID", "Code inconnu.");
    const c = codeS.data() || {};
    if (c.status !== "ACTIVE") throw new RechargeError("NOT_ACTIVE", "Ce code n'est plus actif.");
    const amount = Number(c.amountTokens || 0);
    const after = capBalance(readBal(mainS, curS) + amount);
    tx.set(mainRef, { balance: after, updatedAt: nowIso }, { merge: true });
    tx.set(curRef, { balance: after, updatedAt: nowIso }, { merge: true });
    tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "recharge_code_cancel", amount, balanceAfter: after, codeRef: id.slice(0, 12), createdAt: nowIso });
    tx.update(codeRef, { status: "CANCELLED", cancelledAt: nowIso });
    return { refunded: amount, balance: after };
  });
}

export async function listRechargeCodes(db: any, uid: string) {
  const snap = await db.collection("rechargeCodes").where("createdBy", "==", uid).get();
  return snap.docs
    .map((d: any) => ({ id: d.id, ...d.data() }))
    .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 50)
    .map((x: any) => ({ id: x.id, amountTokens: x.amountTokens, status: x.status, last3: x.last3, createdAt: x.createdAt, expiresAt: x.expiresAt }));
}

interface Deps {
  getAdminDb: () => any;
  authenticate: (req: Request) => Promise<{ uid?: string } | null>;
}

export function registerRechargeCodeRoutes(app: Express, deps: Deps) {
  async function who(req: Request, res: Response) {
    const db = deps.getAdminDb();
    const user = (req as any)._testAuthUser || (await deps.authenticate(req).catch(() => null));
    if (!user?.uid) { res.status(401).json({ success: false, error: "Authentification requise." }); return null; }
    if (!db) { res.status(503).json({ success: false, error: "Base de données non disponible." }); return null; }
    return { db, uid: user.uid as string };
  }
  const fail = (res: Response, e: any) => {
    if (e instanceof RechargeError) {
      const status = e.code === "FUNDS" ? 402 : e.code === "LOCKED" ? 429 : e.code === "REPLAY" ? 409 : 400;
      return res.status(status).json({ success: false, error: e.message, code: e.code, ...e.extra });
    }
    console.error("[recharge]", e);
    return res.status(500).json({ success: false, error: "Erreur serveur." });
  };

  app.get("/api/wallet/recharge-codes", async (req, res) => {
    try { const w = await who(req, res); if (!w) return; res.json({ success: true, codes: await listRechargeCodes(w.db, w.uid) }); }
    catch (e) { fail(res, e); }
  });
  app.post("/api/wallet/recharge-codes", async (req, res) => {
    try {
      const w = await who(req, res); if (!w) return;
      const r = await createRechargeCode(w.db, w.uid, req.body?.amountTokens, req.body?.idempotencyKey);
      res.json({ success: true, ...r });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/wallet/recharge-codes/redeem", async (req, res) => {
    try {
      const w = await who(req, res); if (!w) return;
      const r = await redeemRechargeCode(w.db, w.uid, req.body?.code, `uid_${w.uid}`);
      res.json({ success: true, ...r });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/wallet/recharge-codes/:id/cancel", async (req, res) => {
    try {
      const w = await who(req, res); if (!w) return;
      res.json({ success: true, ...(await cancelRechargeCode(w.db, w.uid, String(req.params.id))) });
    } catch (e) { fail(res, e); }
  });
}
