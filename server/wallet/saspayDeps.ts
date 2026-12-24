import express from "express";
import { FieldValue } from "firebase-admin/firestore";
import { LAUNCH_DOC, LAUNCH_OFFERS, soldField, planNetXof } from "../../src/config/launchPricing";
import {
  BUSINESS_PLANS as SERVER_BUSINESS_PLANS,
  FAMILY_PLANS as SERVER_FAMILY_PLANS,
  SENTINEL_PASS_CONFIG as SERVER_SENTINEL_PASS,
} from "../../shared/pricing";
import { PLAN_DISPLAY_NAMES } from "../../src/shared/proLimits";

export interface SaspayModuleDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  assertModule: (req: any) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  getEffectivePrice: (pack: any, nowMs: number) => number;
  verifySupremeFounder: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (
    req: any,
    moduleId: string,
    displayName: string,
    options?: { parentId?: string; parentDisplayName?: string; defaultStatus?: string }
  ) => Promise<{ allowed: boolean; status?: number; error?: string }>;
  normalizeBillingPeriod: (period: unknown) => "monthly" | "yearly";
  resolveFamilyPlan: (
    planKey: keyof typeof SERVER_FAMILY_PLANS,
    config: any
  ) => { id: string; name: string; priceMonthlyXof: number; priceYearlyXof: number; maxMembers: number };
  handleWalletSpend: (req: any, res: any) => Promise<any>;
  createReceiptAndSend: (args: any) => Promise<any>;
}

/** Nombre d'achats déjà faits au prix de lancement d'un forfait (0 si aucun compteur). */
export async function readLaunchSold(adminDb: any, planId: string): Promise<number> {
  if (!adminDb || !LAUNCH_OFFERS[planId]) return 0;
  try {
    const snap = await adminDb.collection(LAUNCH_DOC.collection).doc(LAUNCH_DOC.id).get();
    const v = snap.exists ? Number(snap.data()?.[soldField(planId)]) : 0;
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch {
    // Lecture impossible : on ne propose pas le prix de lancement par prudence
    return 1_000_000;
  }
}

/** Notification « Achat confirmé » dans l'application (le reçu e-mail est envoyé à part). Jamais bloquant. */
export async function notifyPurchase(adminDb: any, uid: string, orderId: string, message: string): Promise<void> {
  try {
    if (!adminDb || !uid) return;
    const nid = `receipt_${orderId}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
    await adminDb.collection("users").doc(uid).collection("notifications").doc(nid).set({
      id: nid,
      title: "Achat confirmé ✅",
      message: `${message} Ton reçu est dans « Gérer mes abonnements ».`,
      type: "info", iconName: "Receipt", read: false, createdAt: new Date().toISOString(),
      metadata: { kind: "purchase_receipt", orderId }
    }, { merge: true });
  } catch { /* non bloquant */ }
}

export async function sendOfferReceipt(
  adminDb: any,
  createReceiptAndSend: (args: any) => Promise<any>,
  order: any,
  orderId: string,
  title: string,
  detail: string
): Promise<void> {
  void notifyPurchase(adminDb, String(order?.uid || ""), orderId, `${title.replace(/^Achat /, "")} : ${detail}.`);
  try {
    await createReceiptAndSend({
      userId: String(order.uid),
      kind: "OFFER",
      title,
      amountXof: Number(order.priceXof),
      reference: orderId,
      detail,
      dedupeKey: `offer_${orderId}`
    });
  } catch { /* un reçu manqué ne doit jamais gêner l'achat */ }
}

/** Offres qui donnent un droit daté (users/{uid}/entitlements/<doc>) : Pass Trajet, Pack Aînés. */
export async function findEntitlementOffer(
  type: string,
  itemId: unknown
): Promise<{ id: string; label: string; days: number; netXof: number; entitlementDoc: string; moduleId: string } | null> {
  if (type === "TRIP_PASS") {
    const { findTripPassOption } = await import("../../src/config/tripPass");
    const o = findTripPassOption(itemId);
    return o ? { id: o.id, label: o.label, days: o.days, netXof: o.netXof, entitlementDoc: "tripPass", moduleId: "offer_pass_trajet" } : null;
  }
  if (type === "AINES_PACK") {
    const { findAinesOption } = await import("../../src/config/aines");
    const o = findAinesOption(itemId);
    return o ? { id: o.id, label: o.label, days: o.days, netXof: o.netXof, entitlementDoc: "aines", moduleId: "offer_pack_aines" } : null;
  }
  return null;
}

export function createSaspayDeps(deps: SaspayModuleDeps) {
  const {
    getAdminDb,
    getAdminAuth,
    authenticateFirebaseRequest,
    assertModule,
    getEffectivePrice,
    verifySupremeFounder,
    assertModuleOperationalForCitizen,
    normalizeBillingPeriod,
    resolveFamilyPlan,
    handleWalletSpend,
    createReceiptAndSend,
  } = deps;

  return {
    rawBodyParser: () => express.raw({ type: "*/*", limit: "200kb" }),
    getDb: () => getAdminDb(),
    authenticate: (r: any) => authenticateFirebaseRequest(r),
    assertModule: (r: any) => assertModule(r),
    getEffectivePrice: (pack: any, nowMs: number) => getEffectivePrice(pack, nowMs),
    resolveUserByContact: async (contact: string) => {
      const adminDb = getAdminDb();
      const adminAuth = getAdminAuth();
      try {
        if (contact.includes("@")) {
          const u = await adminAuth.getUserByEmail(contact);
          return u?.uid ? String(u.uid) : null;
        }
        const digits = contact.replace(/[^0-9]/g, "");
        // Numéro local ivoirien (10 chiffres) → +225, sinon on prend le numéro tel quel avec son indicatif.
        const e164 = contact.trim().startsWith("+") || digits.length > 10 ? `+${digits}` : `+225${digits}`;
        try {
          const u = await adminAuth.getUserByPhoneNumber(e164);
          if (u?.uid) return String(u.uid);
        } catch { /* pas de compte Auth avec ce numéro : on regarde dans les profils */ }
        for (const field of ["phone", "phoneNumber"]) {
          for (const v of [e164, digits, digits.replace(/^225/, "")]) {
            const q = await adminDb.collection("users").where(field, "==", v).limit(1).get();
            if (!q.empty) return q.docs[0].id;
          }
        }
        return null;
      } catch {
        return null;
      }
    },
    resolveOffer: async (_r: any, body: any, authUser: any) => {
      const adminDb = getAdminDb();
      const type = String(body?.type || "");
      const itemId = String(body?.itemId || "");
      const period = normalizeBillingPeriod(body?.billingPeriod);
      if (!adminDb) throw new Error("Base de données non disponible.");
      if (type === "SENTINEL_PASS") {
        // Le fondateur peut tout tester, même module fermé.
        const founderTest = await verifySupremeFounder(_r).then((f: any) => Boolean(f?.authorized)).catch(() => false);
        if (!founderTest) {
          const m = await adminDb.collection("systemModules").doc("monetization_sentinel_pass").get();
          if (!m.exists || m.data()?.active !== true) throw new Error("Le Pass Sentinelle n'est pas disponible pour le moment.");
          // Verrouillé tant que le module Sentinelle n'est pas ouvert.
          const sentinelCheck = await assertModuleOperationalForCitizen(_r, "sentinel", "Réseau Sentinelles");
          if (!sentinelCheck.allowed) throw new Error("Le Pass Sentinelle sera disponible à l'ouverture du Réseau Sentinelles.");
        }
        return { netXof: SERVER_SENTINEL_PASS.priceXof, label: "Pass Sentinelle (30 jours)", intent: { type, itemId: "SENTINEL_PASS", period: "monthly" } };
      }
      if (type === "PLAN_SUBSCRIPTION") {
        const plan = SERVER_BUSINESS_PLANS[itemId as keyof typeof SERVER_BUSINESS_PLANS];
        if (!plan) throw new Error("Forfait inconnu.");
        // Prix de lancement : première souscription seulement (un renouvellement paie le prix normal)
        const existingSub = await adminDb.collection("subscriptions").doc(authUser.uid).get();
        const isRenewal = existingSub.exists && existingSub.data()?.planId === itemId;
        const launchSold = isRenewal ? 1_000_000 : await readLaunchSold(adminDb, String(itemId));
        const net = planNetXof(String(itemId), period === "yearly" ? "yearly" : "monthly", plan.priceMonthlyXof, plan.priceYearlyXof, launchSold).netXof;
        if (!net || net <= 0) throw new Error("Tarif non configuré (offre sur mesure).");
        const planName = (PLAN_DISPLAY_NAMES as Record<string, string>)[String(itemId)] || String(itemId);
        return { netXof: net, label: `Abonnement ${planName} (${period === "yearly" ? "annuel" : "mensuel"})`, intent: { type, itemId, period } };
      }
      if (type === "FAMILY_PLAN") {
        const requestedTargetId = String(body?.targetId || "").trim();
        if (itemId === "FREE" || !Object.prototype.hasOwnProperty.call(SERVER_FAMILY_PLANS, itemId)) {
          throw new Error("Formule Family inconnue.");
        }
        const cfgSnap = await adminDb.collection("pricing_config").doc("family_plans").get();
        const info = resolveFamilyPlan(itemId as keyof typeof SERVER_FAMILY_PLANS, cfgSnap.exists ? cfgSnap.data() : null);
        let resolvedTargetId = "";
        if (requestedTargetId) {
          const circle = await adminDb.collection("familyCircles").doc(requestedTargetId).get();
          if (!circle.exists || circle.data()?.ownerId !== authUser.uid) {
            throw new Error("Seul le propriétaire du cercle peut acheter cette formule.");
          }
          if (circle.data()?.status === "BLOCKED") {
            throw new Error("Ce cercle familial est suspendu : l'achat est impossible.");
          }
          const currentMembers = Array.isArray(circle.data()?.memberIds) ? circle.data()!.memberIds.length : 0;
          if (currentMembers > info.maxMembers) {
            throw new Error(`Cette formule accepte ${info.maxMembers} membres, mais ton cercle en compte ${currentMembers}. Choisis une formule plus grande.`);
          }
          resolvedTargetId = requestedTargetId;
        } else {
          const ownedSnap = await adminDb.collection("familyCircles").where("ownerId", "==", authUser.uid).limit(1).get();
          if (!ownedSnap.empty) {
            const circleDoc = ownedSnap.docs[0];
            const circleData = circleDoc.data();
            if (circleData?.status === "BLOCKED") {
              throw new Error("Ce cercle familial est suspendu : l'achat est impossible.");
            }
            const currentMembers = Array.isArray(circleData?.memberIds) ? circleData.memberIds.length : 0;
            if (currentMembers > info.maxMembers) {
              throw new Error(`Cette formule accepte ${info.maxMembers} membres, mais ton cercle en compte ${currentMembers}. Choisis une formule plus grande.`);
            }
            resolvedTargetId = circleDoc.id;
          } else {
            const memberSnap = await adminDb.collection("familyCircles").where("memberIds", "array-contains", authUser.uid).limit(1).get();
            if (!memberSnap.empty && memberSnap.docs[0].data()?.ownerId !== authUser.uid) {
              throw new Error("Tu fais déjà partie d'un cercle familial : seul son propriétaire peut acheter ou modifier sa formule.");
            }
          }
        }
        const net = period === "yearly" ? info.priceYearlyXof : info.priceMonthlyXof;
        return { netXof: net, label: `Family ${itemId} (${period === "yearly" ? "annuel" : "mensuel"})`, intent: { type, itemId, period, targetId: resolvedTargetId } };
      }
      if (type === "SHOP_PACK") {
        const { effectivePacks, PACKS_DOC, isStudentEmail } = await import("../../src/config/shopPacks");
        const catalog = await adminDb.collection(PACKS_DOC.collection).doc(PACKS_DOC.id).get();
        const pack = effectivePacks(catalog.exists ? catalog.data() : undefined).find((p: any) => p.id === itemId);
        if (!pack) throw new Error("Ce pack n'existe pas.");
        const founderTest = await verifySupremeFounder(_r).then((f: any) => Boolean(f?.authorized)).catch(() => false);
        if (!founderTest) {
          if (pack.status !== "ACTIVE") throw new Error("Ce pack n'est pas disponible pour le moment.");
          if (pack.audience === "student" && !(authUser?.email_verified === true && isStudentEmail(authUser?.email))) {
            throw new Error("Ce pack est réservé aux étudiants : connecte-toi avec ton adresse e-mail d'école ou d'université (vérifiée).");
          }
        }
        return { netXof: pack.priceNetXof, label: pack.title, intent: { type, itemId: pack.id, period: "monthly", components: pack.components } };
      }
      if (type === "TRIP_PASS" || type === "AINES_PACK") {
        const opt = await findEntitlementOffer(type, itemId);
        if (!opt) throw new Error("Formule inconnue.");
        const founderTest = await verifySupremeFounder(_r).then((f: any) => Boolean(f?.authorized)).catch(() => false);
        if (!founderTest) {
          const m = await adminDb.collection("systemModules").doc(opt.moduleId).get();
          if (!m.exists || (m.data()?.status && m.data()?.status !== "ACTIVE")) throw new Error("Cette offre n'est pas encore disponible.");
        }
        return { netXof: opt.netXof, label: opt.label, intent: { type, itemId: opt.id, period: "monthly" } };
      }
      throw new Error("Type d'offre inconnu.");
    },
    fulfillOffer: async (order: any, orderId: string) => {
      const adminDb = getAdminDb();
      const intent = order?.intent || {};
      if (intent.type === "SHOP_PACK") {
        const { PACK_COMPONENTS, MAX_COMPONENT_DAYS } = await import("../../src/config/shopPacks");
        const { computeEntitlementExpiry } = await import("../../src/config/tripPass");
        const paid = Number(order.priceXof);
        const comps = (Array.isArray(intent.components) ? intent.components : [])
          .map((c: any) => ({ kind: String(c?.kind), days: Math.round(Number(c?.days)) }))
          .filter((c: any) => c.kind in PACK_COMPONENTS && Number.isFinite(c.days) && c.days >= 1 && c.days <= MAX_COMPONENT_DAYS);
        if (!adminDb || !Number.isInteger(paid) || paid <= 0 || !order.uid || comps.length === 0) return false;
        const db = adminDb;
        const uid = String(order.uid);
        const label = String(order.label || "Pack AfriSOS").slice(0, 80);
        await db.runTransaction(async (tx: any) => {
          const idemRef = db.collection("idempotencyKeys").doc(`ent_${orderId}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120));
          const canonicalRef = db.collection("creditAccounts").doc(uid);
          const legacyRef = db.collection("users").doc(uid).collection("creditAccount").doc("main");
          const entRefs = comps.map((c: any) => db.collection("users").doc(uid).collection("entitlements").doc((PACK_COMPONENTS as any)[c.kind].entitlementDoc));
          const [idem, canon, legacy, ...ents] = await Promise.all([tx.get(idemRef), tx.get(canonicalRef), tx.get(legacyRef), ...entRefs.map((r: any) => tx.get(r))]);
          if (idem.exists) return;
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const cur = canon.exists ? Number(canon.data()?.availableCredits ?? 0) : (legacy.exists ? Number(legacy.data()?.availableCredits ?? 0) : 0);
          const newBalance = Math.max(0, Math.floor(Number.isFinite(cur) ? cur : 0) - paid);
          const ledgerRef = db.collection("creditLedger").doc();
          tx.set(canonicalRef, { userId: uid, availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
          tx.set(legacyRef, { availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
          tx.set(ledgerRef, { id: ledgerRef.id, userId: uid, type: "PASS_PAYMENT", amount: -paid, description: `Achat ${label}`, validatedBy: label, balanceAfter: newBalance, saspayOrderId: orderId, createdAt: nowIso });
          comps.forEach((c: any, i: number) => {
            const ent = ents[i];
            const active = ent.exists && Date.parse(String(ent.data()?.expiresAt || "")) > nowMs;
            tx.set(entRefs[i], {
              label: `${(PACK_COMPONENTS as any)[c.kind].label} (${label})`,
              startsAt: active ? String(ent.data()?.startsAt || nowIso) : nowIso,
              expiresAt: computeEntitlementExpiry(nowMs, c.days, ent.exists ? String(ent.data()?.expiresAt || "") : null),
              days: c.days, orderId, updatedAt: nowIso
            });
          });
          tx.set(idemRef, { createdAt: nowIso, uid, orderId });
        });
        await sendOfferReceipt(adminDb, createReceiptAndSend, order, orderId, `Achat ${label}`, `Contient : ${comps.map((c: any) => `${(PACK_COMPONENTS as any)[c.kind].label} ${c.days} j`).join(", ")}`);
        return true;
      }
      if (intent.type === "TRIP_PASS" || intent.type === "AINES_PACK") {
        const opt = await findEntitlementOffer(intent.type, intent.itemId);
        const paid = Number(order.priceXof);
        if (!opt || !adminDb || !Number.isInteger(paid) || paid <= 0 || !order.uid) return false;
        const { computeEntitlementExpiry } = await import("../../src/config/tripPass");
        const db = adminDb;
        const uid = String(order.uid);
        await db.runTransaction(async (tx: any) => {
          const idemRef = db.collection("idempotencyKeys").doc(`ent_${orderId}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120));
          const entRef = db.collection("users").doc(uid).collection("entitlements").doc(opt.entitlementDoc);
          const canonicalRef = db.collection("creditAccounts").doc(uid);
          const legacyRef = db.collection("users").doc(uid).collection("creditAccount").doc("main");
          const [idem, ent, canon, legacy] = await Promise.all([tx.get(idemRef), tx.get(entRef), tx.get(canonicalRef), tx.get(legacyRef)]);
          if (idem.exists) return;
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          const cur = canon.exists ? Number(canon.data()?.availableCredits ?? 0) : (legacy.exists ? Number(legacy.data()?.availableCredits ?? 0) : 0);
          const newBalance = Math.max(0, Math.floor(Number.isFinite(cur) ? cur : 0) - paid);
          const startsAt = ent.exists && Date.parse(String(ent.data()?.expiresAt || "")) > nowMs ? String(ent.data()?.startsAt || nowIso) : nowIso;
          const expiresAt = computeEntitlementExpiry(nowMs, opt.days, ent.exists ? String(ent.data()?.expiresAt || "") : null);
          const ledgerRef = db.collection("creditLedger").doc();
          tx.set(canonicalRef, { userId: uid, availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
          tx.set(legacyRef, { availableCredits: newBalance, updatedAt: nowIso }, { merge: true });
          tx.set(ledgerRef, { id: ledgerRef.id, userId: uid, type: "PASS_PAYMENT", amount: -paid, description: `Achat ${opt.label}`, validatedBy: opt.label, balanceAfter: newBalance, saspayOrderId: orderId, createdAt: nowIso });
          tx.set(entRef, { label: opt.label, startsAt, expiresAt, days: opt.days, orderId, updatedAt: nowIso });
          tx.set(idemRef, { createdAt: nowIso, uid, orderId });
        });
        await sendOfferReceipt(adminDb, createReceiptAndSend, order, orderId, `Achat ${opt.label}`, `Valable ${opt.days} jour${opt.days > 1 ? "s" : ""} à partir de l'activation`);
        return true;
      }
      const fakeReq: any = {
        body: { type: intent.type, itemId: intent.itemId, targetId: intent.targetId, period: intent.period, idempotencyKey: `saspay_${orderId}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) },
        headers: {},
        _testAuthUser: { uid: order.uid, email_verified: true },
        _skipModuleCheck: true,
        _priceOverrideXof: Number(order.priceXof)
      };
      let code = 200;
      let payload: any = null;
      const fakeRes: any = {
        status(c: number) { code = c; return fakeRes; },
        json(b: any) { payload = b; return fakeRes; }
      };
      await handleWalletSpend(fakeReq, fakeRes);
      // Déjà traité (réessai) = activé.
      const dup = String(payload?.error || "").startsWith("IDEMPOTENCY_DUPLICATE");
      const okSpend = (code === 200 && payload?.success === true) || dup;
      // Le reçu des plans Family est déjà envoyé par l'achat lui-même ; on envoie ici celui des autres offres.
      if (okSpend && intent.type !== "FAMILY_PLAN") {
        await sendOfferReceipt(adminDb, createReceiptAndSend, order, orderId, `Achat ${String(order.label || "AfriSOS").slice(0, 80)}`, "Payé directement par Mobile Money");
      }
      return okSpend;
    },
    onCredited: (info: { uid: string; tokens: number; priceXof: number; orderId: string; kind?: string }) => {
      const adminDb = getAdminDb();
      if (info.kind === "OFFER") return; // le reçu est géré à l'activation de l'offre
      if (info.kind === "SECURITY_PACK") {
        void notifyPurchase(adminDb, info.uid, info.orderId, "Pack Sécurité activé.");
        void createReceiptAndSend({
          userId: info.uid,
          kind: "SECURITY_PACK",
          title: "Achat Pack Sécurité (Mobile Money)",
          amountXof: info.priceXof,
          detail: "Payé directement par Mobile Money",
          dedupeKey: `saspay_${info.orderId}`
        });
        return;
      }
      const isTopup = info.kind === "WALLET_TOPUP";
      if (!isTopup) {
        void (async () => {
          try {
            const o: any = adminDb ? ((await adminDb.collection("saspayOrders").doc(info.orderId).get()).data() || {}) : {};
            const bonus = Number(o.bonusTokens) || 0;
            await notifyPurchase(adminDb, info.uid, info.orderId, `${info.tokens} jetons ajoutés à ta sacoche${bonus > 0 ? ` (dont ${bonus} offerts 🎁)` : ""}.`);
          } catch { /* non bloquant */ }
        })();
      }
      void createReceiptAndSend({
        userId: info.uid,
        kind: isTopup ? "TOPUP" : "TOKEN_PACK",
        title: isTopup ? "Recharge du crédit AfriSOS" : "Achat de jetons cosmétiques",
        amountXof: info.priceXof,
        detail: isTopup ? `${info.priceXof} FCFA ajoutés à ton crédit` : `${info.tokens} jetons ajoutés à ta sacoche`,
        dedupeKey: `saspay_${info.orderId}`
      });
    }
  };
}
