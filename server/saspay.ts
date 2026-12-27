/**
 * Encaissement SasPay (paiement de packs de jetons).
 *
 * Règles de sécurité :
 *  - La clé secrète (SASPAY_SECRET_KEY) et le secret de signature (SASPAY_WEBHOOK_SECRET) ne vivent que dans les variables d'environnement du serveur.
 *  - Les jetons ne sont JAMAIS crédités sur la parole du téléphone : le serveur demande lui-même l'état de la session de paiement à SasPay.
 *  - Le montant et le nombre de jetons viennent du pack lu en base côté serveur, jamais du client.
 *  - Une commande ne peut être créditée qu'une seule fois (transaction Firestore sur le statut de la commande).
 *  - Le webhook n'est accepté que s'il est signé correctement (HMAC SHA-256, horodatage de moins de 5 minutes). Il sert seulement de déclencheur : le serveur revérifie chaque commande auprès de SasPay.
 */
import crypto from "crypto";
import type { Express, RequestHandler } from "express";
import { capBalance } from "./wallet/balanceCap";

export const SASPAY_MODULE_ID = "saspay_payments";
export const WALLET_TOPUP_MIN_XOF = 200;
export const WALLET_TOPUP_MAX_XOF = 200000;
const WEBHOOK_TOLERANCE_SECONDS = 300;
const PENDING_MAX_AGE_MS = 48 * 3600 * 1000;
const PAID_STATUSES = new Set(["SUCCESS", "PAID", "COMPLETED", "SUCCEEDED", "SUCCESSFUL"]);

export interface SaspayConfig {
  secretKey: string;
  apiBase: string;
  webhookSecret: string;
  publicBaseUrl: string;
}

export function readSaspayConfig(env: Record<string, string | undefined> = process.env): SaspayConfig | null {
  const secretKey = String(env.SASPAY_SECRET_KEY || "").trim();
  if (!secretKey) return null;
  const override = String(env.SASPAY_API_BASE || "").trim().replace(/\/+$/, "");
  const apiBase = override || (secretKey.startsWith("sk_test_")
    ? "https://sandbox-api.saspay.me/api/v1"
    : "https://api.saspay.me/api/v1");
  return {
    secretKey,
    apiBase,
    webhookSecret: String(env.SASPAY_WEBHOOK_SECRET || "").trim(),
    publicBaseUrl: String(env.APP_PUBLIC_URL || "https://afrisos.online").trim().replace(/\/+$/, "")
  };
}

/** Vérifie la signature d'un webhook SasPay : HMAC-SHA256 de « horodatage.corps » + âge maximum 5 minutes. */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!secret || !signatureHeader || !timestampHeader) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestampHeader}.${rawBody}`).digest("hex");
  const a = Buffer.from(String(signatureHeader).trim().toLowerCase());
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isPaidStatus(status: unknown): boolean {
  return PAID_STATUSES.has(String(status ?? "").trim().toUpperCase());
}

/** Les réponses SasPay sont soit à plat, soit dans l'enveloppe { success, data, code }. */
export function unwrapSaspay(body: any): any {
  if (body && typeof body === "object" && body.data && typeof body.data === "object") return body.data;
  return body;
}

export interface SaspayDeps {
  getDb: () => any;
  authenticate: (req: any) => Promise<{ uid: string; email?: string; email_verified?: boolean; supremeFounder?: boolean } | null>;
  assertModule: (req: any) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  getEffectivePrice: (pack: any, nowMs: number) => number;
  /** Offres (Sentinelle, Family, Pro) : calcule le prix net et l'intention d'achat, côté serveur. */
  resolveOffer?: (req: any, body: any, authUser: any) => Promise<{ netXof: number; label: string; intent: any }>;
  /** Active l'offre payée (même logique que l'achat par wallet). Retourne true si activée. */
  fulfillOffer?: (order: any, orderId: string) => Promise<boolean>;
  /** Cadeau : retrouve le compte d'un proche par e-mail OU numéro de téléphone (retourne son uid ou null). */
  resolveUserByContact?: (contact: string) => Promise<string | null>;
  onCredited?: (info: { uid: string; tokens: number; priceXof: number; orderId: string; kind?: string }) => void;
  /** express.raw(...) fourni par server.ts (le module n'importe pas express lui-même). */
  rawBodyParser?: () => RequestHandler;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

export async function saspayFetch(cfg: SaspayConfig, f: typeof fetch, path: string, init?: { method?: string; body?: any }) {
  const res = await f(`${cfg.apiBase}${path}`, {
    method: init?.method || "GET",
    headers: {
      Authorization: `Bearer ${cfg.secretKey}`,
      "Content-Type": "application/json"
    },
    body: init?.body ? JSON.stringify(init.body) : undefined
  } as any);
  let json: any = null;
  try { json = await res.json(); } catch { /* corps vide */ }
  return { ok: res.ok, status: res.status, json };
}

/** Crédite une commande payée (jetons OU crédit FCFA du wallet), une seule fois (idempotent). */
export async function creditSaspayOrder(db: any, orderId: string, nowIso: string = new Date().toISOString()): Promise<{ credited: boolean; already: boolean; tokens: number; uid?: string; priceXof?: number; kind?: string }> {
  const orderRef = db.collection("saspayOrders").doc(orderId);
  return db.runTransaction(async (tx: any) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) return { credited: false, already: false, tokens: 0 };
    const order = orderSnap.data() || {};
    const kind = order.kind === "WALLET_TOPUP" ? "WALLET_TOPUP" : order.kind === "SECURITY_PACK" ? "SECURITY_PACK" : order.kind === "OFFER" ? "OFFER" : "TOKEN_PACK";
    if (order.status === "CREDITED") return { credited: false, already: true, tokens: Number(order.tokens) || 0, uid: order.uid, priceXof: Number(order.priceXof) || 0, kind };
    const uid = String(order.uid || "");
    if (!uid) return { credited: false, already: false, tokens: 0 };

    if (kind === "SECURITY_PACK") {
      const paid = Number(order.priceXof);
      const snapshot = order.packData;
      if (!Number.isInteger(paid) || paid <= 0 || !snapshot) return { credited: false, already: false, tokens: 0 };
      const { evaluateSecurityPackPurchaseTx } = await import("../src/config/securityPacks");
      const targetUid = String(order.recipientUid || uid);
      const entRef = db.collection("users").doc(targetUid).collection("entitlements").doc("securityPack");
      const entSnap = await tx.get(entRef);
      const evaluated = evaluateSecurityPackPurchaseTx({
        uid,
        packId: String(order.packId || snapshot.id || ""),
        expectedPriceXof: paid,
        idempotencyKey: orderId,
        packData: { ...snapshot, priceXof: paid, offerEndsAt: null },
        currentXofBalance: paid,
        existingEntitlement: entSnap.exists ? entSnap.data() : null,
        now: new Date(nowIso)
      });
      if (!evaluated.writes) return { credited: false, already: false, tokens: 0 };
      tx.set(entRef, evaluated.writes.entitlement);
      tx.set(orderRef, { status: "CREDITED", creditedAt: nowIso, updatedAt: nowIso }, { merge: true });
      return { credited: true, already: false, tokens: 0, uid, priceXof: paid, kind };
    }

    if (kind === "WALLET_TOPUP" || kind === "OFFER") {
      const amount = Number(order.priceXof);
      if (!Number.isInteger(amount) || amount <= 0) return { credited: false, already: false, tokens: 0 };
      const canonicalRef = db.collection("creditAccounts").doc(uid);
      const legacyRef = db.collection("users").doc(uid).collection("creditAccount").doc("main");
      const ledgerRef = db.collection("creditLedger").doc();
      const [canonSnap, legacySnap] = await Promise.all([tx.get(canonicalRef), tx.get(legacyRef)]);
      const current = canonSnap.exists
        ? Number(canonSnap.data()?.availableCredits ?? 0)
        : (legacySnap.exists ? Number(legacySnap.data()?.availableCredits ?? 0) : 0);
      const newBalance = capBalance(Math.floor(Number.isFinite(current) ? current : 0) + amount);
      tx.set(canonicalRef, { userId: uid, availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
      tx.set(legacyRef, { availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
      tx.set(ledgerRef, {
        id: ledgerRef.id,
        userId: uid,
        type: "TOPUP",
        amount,
        description: kind === "OFFER" ? `Paiement Mobile Money (SasPay) : ${String(order.label || "offre").slice(0, 80)}` : "Recharge automatique Mobile Money (SasPay)",
        balanceAfter: newBalance,
        saspayOrderId: orderId,
        createdAt: nowIso
      });
      tx.set(orderRef, { status: "CREDITED", creditedAt: nowIso, updatedAt: nowIso }, { merge: true });
      return { credited: true, already: false, tokens: 0, uid, priceXof: amount, kind };
    }

    const tokens = Number(order.tokens);
    if (!Number.isInteger(tokens) || tokens <= 0) return { credited: false, already: false, tokens: 0 };
    const mainRef = db.collection("users").doc(uid).collection("tokenWallet").doc("main");
    const currentRef = db.collection("users").doc(uid).collection("tokenWallet").doc("current");
    const ledgerRef = db.collection("tokenLedger").doc();
    const [mainSnap, currentSnap] = await Promise.all([tx.get(mainRef), tx.get(currentRef)]);
    const currentTokens = mainSnap.exists
      ? Number(mainSnap.data()?.balance ?? 0)
      : (currentSnap.exists ? Number(currentSnap.data()?.balance ?? 0) : 0);
    const newBalance = capBalance(Math.floor(Number.isFinite(currentTokens) ? currentTokens : 0) + tokens);

    tx.set(mainRef, { balance: newBalance, updatedAt: nowIso }, { merge: true });
    tx.set(currentRef, { balance: newBalance, updatedAt: nowIso }, { merge: true });
    tx.set(ledgerRef, {
      id: ledgerRef.id,
      uid,
      packId: order.packId || null,
      type: "saspay_buy",
      amount: tokens,
      priceXofPaid: Number(order.priceXof) || 0,
      balanceAfter: newBalance,
      saspayOrderId: orderId,
      createdAt: nowIso
    });
    tx.set(orderRef, { status: "CREDITED", creditedAt: nowIso, updatedAt: nowIso }, { merge: true });
    return { credited: true, already: false, tokens, uid, priceXof: Number(order.priceXof) || 0, kind };
  });
}

/** Active une offre payée (une seule fois). Si l'activation échoue, l'argent reste dans le wallet et on réessaie plus tard. */
export async function fulfillOfferIfNeeded(db: any, deps: SaspayDeps, orderId: string): Promise<boolean> {
  const ref = db.collection("saspayOrders").doc(orderId);
  const snap = await ref.get();
  const order = snap.exists ? snap.data() : null;
  if (!order || order.kind !== "OFFER" || order.status !== "CREDITED") return false;
  if (order.fulfilledAt) return true;
  if (!deps.fulfillOffer) return false;
  // Sécurité : réservation atomique. Si le webhook et la confirmation arrivent en même temps,
  // un seul des deux active l'offre (l'autre attend). Une réservation expire au bout de 2 minutes (crash en cours).
  if (typeof db.runTransaction === "function") {
    const nowMs = Date.now();
    const claimed = await db.runTransaction(async (tx: any) => {
      const cur = await tx.get(ref);
      const d = cur.exists ? cur.data() : null;
      if (!d || d.fulfilledAt) return "DONE";
      const claimMs = Number(d.fulfillClaimedAtMs) || 0;
      if (claimMs && nowMs - claimMs < 2 * 60 * 1000) return "BUSY";
      tx.set(ref, { fulfillClaimedAtMs: nowMs }, { merge: true });
      return "CLAIMED";
    });
    if (claimed === "DONE") return true;
    if (claimed === "BUSY") return false;
  }
  let ok = false;
  try { ok = await deps.fulfillOffer(order, orderId); } catch (e: any) { console.error("[SasPay offer fulfil]", e?.message || e); }
  if (ok) {
    // L'offre est activée : on note l'activation (3 essais), pour qu'elle ne soit jamais refaite.
    for (let attempt = 0; attempt < 3; attempt++) {
      try { await ref.set({ fulfilledAt: new Date().toISOString() }, { merge: true }); break; }
      catch (e: any) { if (attempt === 2) console.error("[SasPay offer fulfil] fulfilledAt non écrit", e?.message || e); }
    }
  }
  else if (typeof db.runTransaction === "function") await ref.set({ fulfillClaimedAtMs: 0 }, { merge: true });
  return ok;
}

/** Demande à SasPay l'état de la session, puis crédite si (et seulement si) elle est payée. */
export async function reconcileSaspayOrder(
  db: any,
  cfg: SaspayConfig,
  f: typeof fetch,
  orderId: string,
  order: any
): Promise<{ state: "CREDITED" | "ALREADY" | "PENDING" | "ERROR"; status?: string; tokens?: number; uid?: string; priceXof?: number; kind?: string }> {
  if (order.status === "CREDITED") return { state: "ALREADY", tokens: Number(order.tokens) || 0 };
  const sessionId = String(order.sessionId || "");
  if (!sessionId) return { state: "ERROR" };
  const r = await saspayFetch(cfg, f, `/checkout-sessions/${encodeURIComponent(sessionId)}/status/`);
  if (!r.ok) return { state: "ERROR" };
  const d = unwrapSaspay(r.json) || {};
  const status = String(d.status ?? "");
  await db.collection("saspayOrders").doc(orderId).set({ lastSaspayStatus: status, lastCheckedAt: new Date().toISOString() }, { merge: true });
  if (!isPaidStatus(status)) return { state: "PENDING", status };
  // Sécurité : si SasPay indique un montant ou une devise, ils doivent correspondre à la commande.
  if (d.amount !== undefined && d.amount !== null && Math.round(Number(d.amount)) !== Number(order.priceXof)) {
    console.error("[SasPay] Montant différent de la commande", orderId);
    return { state: "ERROR", status };
  }
  if (d.currency && String(d.currency).toUpperCase() !== "XOF") return { state: "ERROR", status };
  const res = await creditSaspayOrder(db, orderId);
  return { state: res.credited ? "CREDITED" : "ALREADY", status, tokens: res.tokens, uid: res.uid, priceXof: res.priceXof, kind: res.kind };
}

/** Le webhook doit lire le corps brut : à enregistrer AVANT express.json(). */
export function registerSaspayWebhook(app: Express, deps: SaspayDeps): void {
  app.post("/api/saspay/webhook", deps.rawBodyParser ? deps.rawBodyParser() : ((_q, _r, n) => n()), async (req, res) => {
    const cfg = readSaspayConfig(deps.env);
    const webhookSecret = String(deps.env?.SASPAY_WEBHOOK_SECRET ?? process.env.SASPAY_WEBHOOK_SECRET ?? "").trim();
    const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
    let event = "";
    try { event = String(JSON.parse(raw)?.event || ""); } catch { /* ignoré */ }
    const isTransaction = event.startsWith("transaction.");
    const ok = !!webhookSecret && verifyWebhookSignature(
      raw,
      req.headers["x-webhook-signature"] as string | undefined,
      req.headers["x-webhook-timestamp"] as string | undefined,
      webhookSecret
    );
    // Test d'adresse de SasPay (message non signé ou sans événement de paiement) : on répond OK sans rien faire.
    if (!ok && !isTransaction) return res.status(200).json({ success: true, ignored: true });
    // Un vrai événement de paiement exige la configuration complète et une signature valide.
    if (!cfg || !webhookSecret) {
      return res.status(503).json({ success: false, error: "SASPAY_WEBHOOK_NOT_CONFIGURED" });
    }
    if (!ok) return res.status(401).json({ success: false, error: "INVALID_SIGNATURE" });

    // On répond tout de suite (SasPay attend 15 s) ; la vérification se fait ensuite.
    res.status(200).json({ success: true });
    if (!isTransaction) return;

    try {
      const db = deps.getDb();
      if (!db) return;
      const f = deps.fetchImpl || fetch;
      const snap = await db.collection("saspayOrders").where("status", "==", "PENDING").limit(30).get();
      const cutoff = Date.now() - PENDING_MAX_AGE_MS;
      const docs = snap.docs.filter((d: any) => Date.parse(String(d.data()?.createdAt || "")) >= cutoff);
      await Promise.all(docs.map(async (d: any) => {
        const r = await reconcileSaspayOrder(db, cfg, f, d.id, d.data());
        if (r.kind === "OFFER" && (r.state === "CREDITED" || r.state === "ALREADY")) await fulfillOfferIfNeeded(db, deps, d.id);
        if (r.state === "CREDITED" && deps.onCredited && r.uid) {
          deps.onCredited({ uid: r.uid, tokens: r.tokens || 0, priceXof: r.priceXof || 0, orderId: d.id, kind: r.kind });
        }
      }));
    } catch (err) {
      console.error("[SasPay webhook] reconcile:", (err as any)?.message || err);
    }
  });
}

/** Routes appelées par l'application (après express.json). */
export function registerSaspayRoutes(app: Express, deps: SaspayDeps): void {
  // L'application demande si le bouton « Payer avec SasPay » doit apparaître.
  app.get("/api/saspay/status", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser) return res.status(401).json({ success: false, enabled: false });
      const cfg = readSaspayConfig(deps.env);
      if (!cfg) return res.json({ success: true, enabled: false });
      const mod = await deps.assertModule(req);
      return res.json({ success: true, enabled: Boolean(mod.allowed), sandbox: cfg.secretKey.startsWith("sk_test_") });
    } catch {
      return res.json({ success: true, enabled: false });
    }
  });

  app.post("/api/saspay/checkout", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        return res.status(403).json({ success: false, error: "EMAIL_NOT_VERIFIED", message: "Veuillez confirmer votre adresse e-mail pour acheter." });
      }
      const mod = await deps.assertModule(req);
      if (!mod.allowed) return res.status(mod.status || 403).json({ success: false, error: mod.error });
      const cfg = readSaspayConfig(deps.env);
      if (!cfg) return res.status(503).json({ success: false, error: "Le paiement SasPay n'est pas encore configuré." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      if (!authUser.email) return res.status(400).json({ success: false, error: "Une adresse e-mail est nécessaire pour payer." });

      const packId = typeof req.body?.packId === "string" ? req.body.packId.trim() : "";
      const expPrice = Number(req.body?.expectedPriceXof);
      const expTokens = Number(req.body?.expectedTokens);
      if (!packId || !Number.isInteger(expPrice) || expPrice <= 0 || !Number.isInteger(expTokens) || expTokens <= 0) {
        return res.status(400).json({ success: false, error: "Paramètres invalides." });
      }

      // Anti-abus : pas plus de 10 commandes ouvertes par heure et par personne.
      const recent = await db.collection("saspayOrders").where("uid", "==", authUser.uid).limit(40).get();
      const hourAgo = Date.now() - 3600 * 1000;
      const lastHour = recent.docs.filter((d: any) => Date.parse(String(d.data()?.createdAt || "")) >= hourAgo).length;
      if (lastHour >= 10) return res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie dans un moment." });

      const packSnap = await db.collection("tokenPacks").doc(packId).get();
      let pack: any = packSnap.exists ? (packSnap.data() || {}) : null;
      if (!pack && packId.startsWith("normal_")) {
        // Pack normal pas encore copié dans la base : on prend sa définition officielle.
        const { DEFAULT_TOKEN_PACKS } = await import("../src/config/avatarShop");
        pack = (DEFAULT_TOKEN_PACKS as any[]).find((p) => p.id === packId) || null;
      }
      if (!pack || pack.active === false) {
        return res.status(404).json({ success: false, error: "Pack de jetons introuvable ou inactif." });
      }
      const netPriceXof = deps.getEffectivePrice(pack, Date.now());
      const { addPaymentFees } = await import("../src/config/avatarShop");
      const priceXof = addPaymentFees(netPriceXof); // prix payé = net + 5 %, arrondi à la centaine supérieure
      const { packTotalTokens } = await import("../src/config/avatarShop");
      const tokens = packTotalTokens(pack as any); // jetons du pack + bonus surprise
      const bonusTokens = tokens - (Number(pack.tokens) || 0);
      if (!Number.isInteger(priceXof) || priceXof <= 0 || !Number.isInteger(tokens) || tokens <= 0) {
        return res.status(400).json({ success: false, error: "Configuration du pack invalide." });
      }
      if (priceXof !== expPrice || tokens !== expTokens) {
        return res.status(409).json({ success: false, error: "Le prix a changé, vérifiez le nouveau prix", currentPriceXof: priceXof, currentTokens: tokens });
      }

      const orderId = crypto.randomUUID();
      const f = deps.fetchImpl || fetch;
      const created = await saspayFetch(cfg, f, "/checkout-sessions/", {
        method: "POST",
        body: {
          amount: `${priceXof}.00`,
          currency: "XOF",
          country: "CI",
          description: `AfriSOS - ${tokens} jetons`,
          customer_email: authUser.email,
          customer_name: "Client AfriSOS",
          return_url: `${cfg.publicBaseUrl}/?saspay_order=${orderId}`,
          metadata: { orderId, uid: authUser.uid, packId }
        }
      });
      const session = unwrapSaspay(created.json) || {};
      if (!created.ok || !session.id || !session.checkout_url) {
        console.error("[SasPay] création de session refusée, code", created.status);
        return res.status(502).json({ success: false, error: "Le paiement n'a pas pu démarrer. Réessaie dans un instant." });
      }

      const nowIso = new Date().toISOString();
      await db.collection("saspayOrders").doc(orderId).set({
        orderId,
        uid: authUser.uid,
        packId,
        tokens,
        bonusTokens,
        netPriceXof,
        label: String(pack.label || "Pack de jetons").slice(0, 80),
        priceXof,
        sessionId: String(session.id),
        status: "PENDING",
        sandbox: cfg.secretKey.startsWith("sk_test_"),
        createdAt: nowIso,
        updatedAt: nowIso
      });
      return res.json({ success: true, orderId, checkoutUrl: String(session.checkout_url) });
    } catch (err: any) {
      console.error("[SasPay checkout]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur lors du démarrage du paiement." });
    }
  });

  // Recharge du crédit FCFA du wallet (montant choisi par la personne, borné côté serveur).
  app.post("/api/saspay/wallet-topup", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        return res.status(403).json({ success: false, error: "EMAIL_NOT_VERIFIED", message: "Veuillez confirmer votre adresse e-mail pour recharger." });
      }
      const mod = await deps.assertModule(req);
      if (!mod.allowed) return res.status(mod.status || 403).json({ success: false, error: mod.error });
      const cfg = readSaspayConfig(deps.env);
      if (!cfg) return res.status(503).json({ success: false, error: "Le paiement SasPay n'est pas encore configuré." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      if (!authUser.email) return res.status(400).json({ success: false, error: "Une adresse e-mail est nécessaire pour payer." });

      const amount = Number(req.body?.amountXof);
      if (!Number.isInteger(amount) || amount < WALLET_TOPUP_MIN_XOF || amount > WALLET_TOPUP_MAX_XOF) {
        return res.status(400).json({ success: false, error: `Montant invalide (entre ${WALLET_TOPUP_MIN_XOF} et ${WALLET_TOPUP_MAX_XOF.toLocaleString("fr-FR")} FCFA).` });
      }

      const recent = await db.collection("saspayOrders").where("uid", "==", authUser.uid).limit(40).get();
      const hourAgo = Date.now() - 3600 * 1000;
      const lastHour = recent.docs.filter((d: any) => Date.parse(String(d.data()?.createdAt || "")) >= hourAgo).length;
      if (lastHour >= 10) return res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie dans un moment." });

      const orderId = crypto.randomUUID();
      const f = deps.fetchImpl || fetch;
      const created = await saspayFetch(cfg, f, "/checkout-sessions/", {
        method: "POST",
        body: {
          amount: `${amount}.00`,
          currency: "XOF",
          country: "CI",
          description: `AfriSOS - recharge de ${amount} FCFA`,
          customer_email: authUser.email,
          customer_name: "Client AfriSOS",
          return_url: `${cfg.publicBaseUrl}/?saspay_order=${orderId}`,
          metadata: { orderId, uid: authUser.uid, kind: "WALLET_TOPUP" }
        }
      });
      const session = unwrapSaspay(created.json) || {};
      if (!created.ok || !session.id || !session.checkout_url) {
        console.error("[SasPay] création de session (recharge) refusée, code", created.status);
        return res.status(502).json({ success: false, error: "Le paiement n'a pas pu démarrer. Réessaie dans un instant." });
      }
      const nowIso = new Date().toISOString();
      await db.collection("saspayOrders").doc(orderId).set({
        orderId,
        uid: authUser.uid,
        kind: "WALLET_TOPUP",
        tokens: 0,
        priceXof: amount,
        sessionId: String(session.id),
        status: "PENDING",
        sandbox: cfg.secretKey.startsWith("sk_test_"),
        createdAt: nowIso,
        updatedAt: nowIso
      });
      return res.json({ success: true, orderId, checkoutUrl: String(session.checkout_url) });
    } catch (err: any) {
      console.error("[SasPay wallet-topup]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur lors du démarrage du paiement." });
    }
  });

  /** Achat direct d'un Pack Sécurité par Mobile Money (SasPay) : le prix est recalculé ici, jamais pris du téléphone. */
  app.post("/api/saspay/pack-checkout", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        return res.status(403).json({ success: false, error: "EMAIL_NOT_VERIFIED", message: "Veuillez confirmer votre adresse e-mail pour payer." });
      }
      const mod = await deps.assertModule(req);
      if (!mod.allowed) return res.status(mod.status || 403).json({ success: false, error: mod.error });
      const cfg = readSaspayConfig(deps.env);
      if (!cfg) return res.status(503).json({ success: false, error: "Le paiement SasPay n'est pas encore configuré." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      if (!authUser.email) return res.status(400).json({ success: false, error: "Une adresse e-mail est nécessaire pour payer." });

      const sp = await import("../src/config/securityPacks");
      const packId = typeof req.body?.packId === "string" ? req.body.packId.trim() : "";
      if (!packId) return res.status(400).json({ success: false, error: "Pack manquant." });

      let packData: any = null;
      if (packId === sp.CUSTOM_SMS_PACK_ID) {
        const smsCount = Math.floor(Number(req.body?.customSms?.smsCount));
        const days = Math.floor(Number(req.body?.customSms?.days));
        if (!Number.isInteger(smsCount) || smsCount < sp.CUSTOM_SMS_MIN || smsCount > sp.CUSTOM_SMS_MAX) {
          return res.status(400).json({ success: false, error: `Nombre de SMS : entre ${sp.CUSTOM_SMS_MIN} et ${sp.CUSTOM_SMS_MAX}.` });
        }
        if (!Number.isInteger(days) || days < sp.CUSTOM_SMS_MIN_DAYS || days > sp.CUSTOM_SMS_MAX_DAYS) {
          return res.status(400).json({ success: false, error: `Durée : entre ${sp.CUSTOM_SMS_MIN_DAYS} et ${sp.CUSTOM_SMS_MAX_DAYS} jours.` });
        }
        const unitSnap = await db.collection("securitySettings").doc("main").get().catch(() => null);
        const unitPrice = Number(unitSnap && unitSnap.exists ? unitSnap.data()?.smsUnitPriceXof : 0) || sp.SMS_REF_UNIT_PRICE_XOF;
        const quote = sp.quoteCustomSmsPack(smsCount, unitPrice, days);
        packData = {
          id: sp.CUSTOM_SMS_PACK_ID,
          label: `Pack SMS sur mesure (${smsCount} SMS)`,
          priceXof: quote.priceXof,
          durationDays: days,
          dailySosSmsLimit: sp.customSmsDailyLimit(smsCount, days),
          maxAutoContacts: 5,
          totalSmsCap: smsCount,
          active: true,
          sortOrder: 99
        };
      } else {
        const packSnap = await db.collection("securityPacks").doc(packId).get();
        if (!packSnap.exists) return res.status(404).json({ success: false, error: "Pack Sécurité introuvable." });
        packData = { id: packSnap.id, ...(packSnap.data() as any) };
        if (packData.active === false) return res.status(404).json({ success: false, error: "Pack Sécurité inactif." });
      }

      // Cadeau : le pack est activé sur le compte du proche (retrouvé par e-mail), jamais sur un identifiant envoyé par le téléphone.
      let recipientUid: string | null = null;
      const giftTo = String(req.body?.giftTo ?? req.body?.giftToEmail ?? "").trim().slice(0, 120);
      if (giftTo) {
        const isEmail = giftTo.includes("@");
        const digits = giftTo.replace(/[^0-9]/g, "");
        const valid = isEmail
          ? /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(giftTo)
          : digits.length >= 8 && digits.length <= 15;
        if (!valid || !deps.resolveUserByContact) {
          return res.status(400).json({ success: false, error: "E-mail ou numéro de téléphone du proche invalide." });
        }
        recipientUid = await deps.resolveUserByContact(isEmail ? giftTo.toLowerCase() : giftTo);
        if (!recipientUid) {
          return res.status(404).json({ success: false, error: "Aucun compte AfriSOS trouvé pour ce contact. Invite ton proche à s'inscrire d'abord." });
        }
      }

      const net = sp.getSecurityPackEffectivePriceXof(packData);
      const payable = sp.priceWithFees(net);
      if (!Number.isInteger(payable) || payable < 200) {
        return res.status(400).json({ success: false, error: "Prix du pack invalide." });
      }
      const expected = Number(req.body?.expectedPriceXof);
      if (Number.isInteger(expected) && expected > 0 && expected !== payable) {
        return res.status(409).json({ success: false, error: "Le prix a changé, vérifie le nouveau prix.", currentPriceXof: payable });
      }

      const recent = await db.collection("saspayOrders").where("uid", "==", authUser.uid).limit(40).get();
      const hourAgo = Date.now() - 3600 * 1000;
      const lastHour = recent.docs.filter((d: any) => Date.parse(String(d.data()?.createdAt || "")) >= hourAgo).length;
      if (lastHour >= 10) return res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie dans un moment." });

      const orderId = crypto.randomUUID();
      const f = deps.fetchImpl || fetch;
      const created = await saspayFetch(cfg, f, "/checkout-sessions/", {
        method: "POST",
        body: {
          amount: `${payable}.00`,
          currency: "XOF",
          country: "CI",
          description: `AfriSOS - ${String(packData.label || "Pack Sécurité").slice(0, 80)}`,
          customer_email: authUser.email,
          customer_name: "Client AfriSOS",
          return_url: `${cfg.publicBaseUrl}/?saspay_order=${orderId}`,
          metadata: { orderId, uid: authUser.uid, kind: "SECURITY_PACK", packId }
        }
      });
      const session = unwrapSaspay(created.json) || {};
      if (!created.ok || !session.id || !session.checkout_url) {
        console.error("[SasPay] création de session (pack) refusée, code", created.status);
        return res.status(502).json({ success: false, error: "Le paiement n'a pas pu démarrer. Réessaie dans un instant." });
      }
      const nowIso = new Date().toISOString();
      await db.collection("saspayOrders").doc(orderId).set({
        orderId,
        uid: authUser.uid,
        kind: "SECURITY_PACK",
        packId,
        packData,
        ...(recipientUid ? { recipientUid, giftTo } : {}),
        netPriceXof: net,
        tokens: 0,
        priceXof: payable,
        sessionId: String(session.id),
        status: "PENDING",
        sandbox: cfg.secretKey.startsWith("sk_test_"),
        createdAt: nowIso,
        updatedAt: nowIso
      });
      return res.json({ success: true, orderId, checkoutUrl: String(session.checkout_url), amountXof: payable });
    } catch (err: any) {
      console.error("[SasPay pack-checkout]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur lors du démarrage du paiement." });
    }
  });

  /** Achat direct d'une offre (Sentinelle, Family, Pro) par Mobile Money : prix recalculé ici, frais +5 % inclus. */
  app.post("/api/saspay/offer-checkout", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (authUser.email && authUser.email_verified === false && !authUser.supremeFounder) {
        return res.status(403).json({ success: false, error: "EMAIL_NOT_VERIFIED", message: "Veuillez confirmer votre adresse e-mail pour payer." });
      }
      const mod = await deps.assertModule(req);
      if (!mod.allowed) return res.status(mod.status || 403).json({ success: false, error: mod.error });
      const cfg = readSaspayConfig(deps.env);
      if (!cfg) return res.status(503).json({ success: false, error: "Le paiement SasPay n'est pas encore configuré." });
      const db = deps.getDb();
      if (!db || !deps.resolveOffer) return res.status(503).json({ success: false, error: "Service indisponible." });
      if (!authUser.email) return res.status(400).json({ success: false, error: "Une adresse e-mail est nécessaire pour payer." });

      let offer: { netXof: number; label: string; intent: any };
      try {
        offer = await deps.resolveOffer(req, req.body || {}, authUser);
      } catch (e: any) {
        return res.status(400).json({ success: false, error: String(e?.message || "Offre invalide.") });
      }
      const { priceWithFees } = await import("../src/config/securityPacks");
      const payable = priceWithFees(offer.netXof);
      if (!Number.isInteger(payable) || payable < 200) return res.status(400).json({ success: false, error: "Prix invalide." });
      const expected = Number(req.body?.expectedPriceXof);
      if (Number.isInteger(expected) && expected > 0 && expected !== payable) {
        return res.status(409).json({ success: false, error: "Le prix a changé, vérifie le nouveau prix.", currentPriceXof: payable });
      }

      const recent = await db.collection("saspayOrders").where("uid", "==", authUser.uid).limit(40).get();
      const hourAgo = Date.now() - 3600 * 1000;
      const lastHour = recent.docs.filter((d: any) => Date.parse(String(d.data()?.createdAt || "")) >= hourAgo).length;
      if (lastHour >= 10) return res.status(429).json({ success: false, error: "Trop de tentatives. Réessaie dans un moment." });

      const orderId = crypto.randomUUID();
      const f = deps.fetchImpl || fetch;
      const created = await saspayFetch(cfg, f, "/checkout-sessions/", {
        method: "POST",
        body: {
          amount: `${payable}.00`,
          currency: "XOF",
          country: "CI",
          description: `AfriSOS - ${String(offer.label).slice(0, 80)}`,
          customer_email: authUser.email,
          customer_name: "Client AfriSOS",
          return_url: `${cfg.publicBaseUrl}/?saspay_order=${orderId}`,
          metadata: { orderId, uid: authUser.uid, kind: "OFFER" }
        }
      });
      const session = unwrapSaspay(created.json) || {};
      if (!created.ok || !session.id || !session.checkout_url) {
        console.error("[SasPay] création de session (offre) refusée, code", created.status);
        return res.status(502).json({ success: false, error: "Le paiement n'a pas pu démarrer. Réessaie dans un instant." });
      }
      const nowIso = new Date().toISOString();
      await db.collection("saspayOrders").doc(orderId).set({
        orderId,
        uid: authUser.uid,
        kind: "OFFER",
        label: offer.label,
        intent: offer.intent,
        netPriceXof: offer.netXof,
        tokens: 0,
        priceXof: payable,
        sessionId: String(session.id),
        status: "PENDING",
        sandbox: cfg.secretKey.startsWith("sk_test_"),
        createdAt: nowIso,
        updatedAt: nowIso
      });
      return res.json({ success: true, orderId, checkoutUrl: String(session.checkout_url), amountXof: payable });
    } catch (err: any) {
      console.error("[SasPay offer-checkout]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur lors du démarrage du paiement." });
    }
  });

  app.post("/api/saspay/confirm", async (req, res) => {
    try {
      const authUser = await deps.authenticate(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      const cfg = readSaspayConfig(deps.env);
      const db = deps.getDb();
      if (!cfg || !db) return res.status(503).json({ success: false, error: "Service indisponible." });
      const orderId = typeof req.body?.orderId === "string" ? req.body.orderId.trim() : "";
      if (!orderId || orderId.length > 80) return res.status(400).json({ success: false, error: "Commande invalide." });
      const snap = await db.collection("saspayOrders").doc(orderId).get();
      if (!snap.exists || snap.data()?.uid !== authUser.uid) {
        return res.status(404).json({ success: false, error: "Commande introuvable." });
      }
      const order = snap.data() || {};
      const r = await reconcileSaspayOrder(db, cfg, deps.fetchImpl || fetch, orderId, order);
      if (r.state === "CREDITED" && deps.onCredited) {
        deps.onCredited({ uid: authUser.uid, tokens: r.tokens || 0, priceXof: r.priceXof || 0, orderId, kind: r.kind });
      }
      if ((r.state === "CREDITED" || r.state === "ALREADY") && order.kind === "OFFER") {
        const done = await fulfillOfferIfNeeded(db, deps, orderId);
        if (done) return res.json({ success: true, state: "PAID", kind: "OFFER", amountXof: Number(order.priceXof) || 0, message: "Paiement reçu : ton offre est activée." });
        return res.json({ success: true, state: "PENDING", message: "Paiement reçu, activation en cours…" });
      }
      if (r.state === "CREDITED" || r.state === "ALREADY") {
        if (order.kind === "SECURITY_PACK") {
          return res.json({ success: true, state: "PAID", kind: "SECURITY_PACK", amountXof: Number(order.priceXof) || 0, message: "Paiement reçu : ton Pack Sécurité est activé." });
        }
        if (order.kind === "WALLET_TOPUP") {
          return res.json({ success: true, state: "PAID", kind: "WALLET_TOPUP", amountXof: Number(order.priceXof) || 0, message: `Paiement reçu : ${(Number(order.priceXof) || 0).toLocaleString("fr-FR")} FCFA ajoutés à ton crédit.` });
        }
        return res.json({ success: true, state: "PAID", tokens: Number(order.tokens) || r.tokens || 0, message: `Paiement reçu : ${Number(order.tokens) || r.tokens || 0} jetons ajoutés à ta sacoche.${Number(order.bonusTokens) > 0 ? ` 🎁 Surprise : ${Number(order.bonusTokens)} jetons offerts !` : ""}` });
      }
      if (r.state === "PENDING") return res.json({ success: true, state: "PENDING", message: "Paiement pas encore confirmé." });
      return res.json({ success: true, state: "UNKNOWN", message: "Vérification impossible pour le moment. Réessaie dans un instant." });
    } catch (err: any) {
      console.error("[SasPay confirm]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur lors de la vérification du paiement." });
    }
  });
}
