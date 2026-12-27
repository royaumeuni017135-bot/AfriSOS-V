// « Gérer mes abonnements » : tout ce que la personne a acheté, ce qui est actif, l'historique, et la résiliation.
// Aucun prélèvement automatique n'existe (chaque achat est un paiement unique pour une durée) :
// « Résilier » = arrêter tout de suite l'abonnement (pas de remboursement) ; « Renouveler » = racheter pour prolonger.
import type express from "express";

export type SubKind = "PLAN" | "SENTINEL_PASS" | "SECURITY_PACK" | "FAMILY" | "TRIP_PASS" | "AINES_PACK";

export interface SubItem {
  id: string;
  kind: SubKind;
  title: string;
  startedAt: string | null;
  expiresAt: string | null;
  status: "active";
  canCancel: boolean;
  /** Où renouveler : ouvre la bonne page d'achat. */
  renew: "plans" | "packs" | "sentinel" | "family" | "trip_pass" | "aines";
}

export interface HistoryItem {
  id: string;
  title: string;
  at: string;
  amountXof: number | null;
  kind: "PURCHASE" | "GIFT" | "CANCELLED";
}

export interface MySubsDeps {
  getDb: () => any;
  authenticate: (req: express.Request) => Promise<{ uid: string } | null>;
  rateLimit: (scope: string, subject: string, max: number, windowMs: number) => Promise<boolean>;
  /** Lance tout de suite le contrôle d'expiration (badge, espace pro…). Silencieux en cas d'échec. */
  runExpirationNow?: () => Promise<void>;
  now?: () => Date;
}

const ms = (v: unknown): number => {
  const t = Date.parse(String(v ?? ""));
  return Number.isFinite(t) ? t : NaN;
};
const isFuture = (v: unknown, nowMs: number) => ms(v) > nowMs;
const iso = (v: unknown): string | null => (Number.isFinite(ms(v)) ? new Date(ms(v)).toISOString() : null);

const PLAN_LABEL: Record<string, string> = { PRO: "Abonnement Pro", DRIVER: "Abonnement Chauffeur", CHAUFFEUR: "Abonnement Chauffeur", PREMIUM_CHAUFFEUR: "Abonnement Chauffeur", COMMUNAUTE: "Abonnement Communauté", ENTERPRISE: "Abonnement Ultra", ULTRA: "Abonnement Ultra" };
export const planTitle = (planId: string, period?: string) =>
  `${PLAN_LABEL[String(planId).toUpperCase()] || `Abonnement ${planId}`}${period === "yearly" ? " (annuel)" : period === "monthly" ? " (mensuel)" : ""}`;

const LEDGER_TITLE: Record<string, string> = {
  PLAN_PURCHASE: "Abonnement",
  FAMILY_UPGRADE: "Plan Family",
  PASS_PAYMENT: "Pass Sentinelle"
};

/** Construit la liste des abonnements actifs à partir des documents lus. Fonction pure, testée. */
export interface Receipt { number: string; label: string; at: string; netXof: number; feesXof: number; totalXof: number; test: boolean }

/** Reçu de paiement (pas une facture fiscale) pour une commande SasPay payée. Pur : testable. */
export function buildReceipt(orderId: string, o: any): Receipt | null {
  if (!o || o.status !== "CREDITED") return null;
  const total = Number(o.priceXof);
  if (!Number.isFinite(total) || total <= 0) return null;
  const at = iso(o.creditedAt || o.createdAt) || "";
  const net = Number.isFinite(Number(o.netPriceXof)) && Number(o.netPriceXof) > 0 ? Number(o.netPriceXof) : total;
  const label = String(o.label || o.packData?.label || (Number(o.tokens) > 0 ? "Achat de jetons" : "Achat AfriSOS")).slice(0, 100);
  return {
    number: `AFS-${(at || "0000").slice(0, 4)}-${String(orderId).replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()}`,
    label, at, netXof: Math.min(net, total), feesXof: Math.max(0, total - net), totalXof: total, test: o.sandbox === true
  };
}

export function buildActive(input: { subscription: any; sentinelPass: any; securityPack: any; tripPass?: any; aines?: any; circles: any[]; nowMs: number }): SubItem[] {
  const { subscription: s, sentinelPass: p, securityPack: k, tripPass: tp, aines: ai, circles, nowMs } = input;
  const out: SubItem[] = [];
  if (s && s.planId && s.planId !== "FREE" && s.status === "active" && isFuture(s.expiresAt, nowMs)) {
    out.push({ id: "plan", kind: "PLAN", title: planTitle(s.planId, s.billingPeriod), startedAt: iso(s.startedAt), expiresAt: iso(s.expiresAt), status: "active", canCancel: true, renew: "plans" });
  }
  if (p && p.active === true && isFuture(p.expiresAt, nowMs)) {
    out.push({ id: "sentinel", kind: "SENTINEL_PASS", title: "Pass Sentinelle", startedAt: iso(p.startedAt), expiresAt: iso(p.expiresAt), status: "active", canCancel: true, renew: "sentinel" });
  }
  if (k && isFuture(k.expiresAt, nowMs)) {
    out.push({ id: "pack", kind: "SECURITY_PACK", title: String(k.label || "Pack Sécurité").slice(0, 80), startedAt: iso(k.startsAt), expiresAt: iso(k.expiresAt), status: "active", canCancel: true, renew: "packs" });
  }
  if (tp && isFuture(tp.expiresAt, nowMs)) {
    out.push({ id: "trippass", kind: "TRIP_PASS", title: String(tp.label || "Pass Trajet").slice(0, 80), startedAt: iso(tp.startsAt), expiresAt: iso(tp.expiresAt), status: "active", canCancel: true, renew: "trip_pass" });
  }
  if (ai && isFuture(ai.expiresAt, nowMs)) {
    out.push({ id: "aines", kind: "AINES_PACK", title: String(ai.label || "Pack Aînés").slice(0, 80), startedAt: iso(ai.startsAt), expiresAt: iso(ai.expiresAt), status: "active", canCancel: true, renew: "aines" });
  }
  for (const c of circles || []) {
    if (c && c.plan && c.plan !== "FREE" && c.active !== false && isFuture(c.expiryDate, nowMs)) {
      out.push({ id: `family_${c.id}`, kind: "FAMILY", title: `Plan Family ${c.plan}`, startedAt: iso(c.startDate), expiresAt: iso(c.expiryDate), status: "active", canCancel: false, renew: "family" });
    }
  }
  return out;
}

export function registerMySubscriptionsRoutes(app: express.Express, deps: MySubsDeps) {
  const nowDate = () => (deps.now ? deps.now() : new Date());

  app.get("/api/subscriptions/mine", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!(await deps.rateLimit("subs_mine", user.uid, 60, 3600_000))) return res.status(429).json({ success: false, error: "Trop de demandes." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const uid = user.uid;
      const nowMs = nowDate().getTime();
      const [sub, pass, pack, tripPassSnap, ainesSnap, circles, ledger, orders, events] = await Promise.all([
        db.collection("subscriptions").doc(uid).get().catch(() => null),
        db.collection("users").doc(uid).collection("sentinelPass").doc("current").get().catch(() => null),
        db.collection("users").doc(uid).collection("entitlements").doc("securityPack").get().catch(() => null),
        db.collection("users").doc(uid).collection("entitlements").doc("tripPass").get().catch(() => null),
        db.collection("users").doc(uid).collection("entitlements").doc("aines").get().catch(() => null),
        db.collection("familyCircles").where("ownerId", "==", uid).limit(10).get().catch(() => null),
        db.collection("creditLedger").where("userId", "==", uid).limit(200).get().catch(() => null),
        db.collection("saspayOrders").where("uid", "==", uid).limit(100).get().catch(() => null),
        db.collection("users").doc(uid).collection("subscriptionEvents").limit(50).get().catch(() => null)
      ]);
      const active = buildActive({
        subscription: sub?.exists ? sub.data() : null,
        sentinelPass: pass?.exists ? pass.data() : null,
        securityPack: pack?.exists ? pack.data() : null,
        tripPass: tripPassSnap?.exists ? tripPassSnap.data() : null,
        aines: ainesSnap?.exists ? ainesSnap.data() : null,
        circles: (circles?.docs || []).map((d: any) => ({ id: d.id, ...d.data() })),
        nowMs
      });
      const history: HistoryItem[] = [];
      for (const d of ledger?.docs || []) {
        const e: any = d.data();
        if (!LEDGER_TITLE[e.type]) continue;
        history.push({ id: `l_${d.id}`, title: String(e.validatedBy || LEDGER_TITLE[e.type]).slice(0, 100), at: iso(e.createdAt) || "", amountXof: Number.isFinite(Number(e.amount)) ? Number(e.amount) : null, kind: "PURCHASE" });
      }
      for (const d of orders?.docs || []) {
        const o: any = d.data();
        if (o.kind !== "SECURITY_PACK" || o.status !== "CREDITED") continue;
        const gift = !!o.recipientUid && o.recipientUid !== uid;
        history.push({ id: `o_${d.id}`, title: `${gift ? "Cadeau : " : ""}${String(o.packData?.label || "Pack Sécurité").slice(0, 80)}`, at: iso(o.creditedAt || o.createdAt) || "", amountXof: Number.isFinite(Number(o.priceXof)) ? Number(o.priceXof) : null, kind: gift ? "GIFT" : "PURCHASE" });
      }
      for (const d of events?.docs || []) {
        const e: any = d.data();
        history.push({ id: `e_${d.id}`, title: String(e.title || "Abonnement résilié").slice(0, 100), at: iso(e.at) || "", amountXof: null, kind: "CANCELLED" });
      }
      history.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return res.json({ success: true, active, history: history.slice(0, 100) });
    } catch (err: any) {
      console.error("[Mes abonnements]", err?.message || err);
      return res.status(500).json({ success: false, error: "Impossible de charger tes abonnements pour le moment." });
    }
  });

  app.get("/api/subscriptions/receipts", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const snap = await db.collection("saspayOrders").where("uid", "==", user.uid).limit(200).get();
      const receipts = snap.docs.map((d: any) => buildReceipt(d.id, d.data())).filter(Boolean) as Receipt[];
      receipts.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return res.json({ success: true, receipts: receipts.slice(0, 100) });
    } catch (err: any) {
      console.error("[Reçus]", err?.message || err);
      return res.status(500).json({ success: false, error: "Impossible de charger tes reçus." });
    }
  });

  app.post("/api/subscriptions/cancel", async (req, res) => {
    try {
      const user = await deps.authenticate(req);
      if (!user?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!(await deps.rateLimit("subs_cancel", user.uid, 20, 3600_000))) return res.status(429).json({ success: false, error: "Trop de demandes. Réessaie plus tard." });
      const db = deps.getDb();
      if (!db) return res.status(503).json({ success: false, error: "Base de données non disponible." });
      const kind = String(req.body?.kind || "") as SubKind;
      if (req.body?.confirm !== true) return res.status(400).json({ success: false, error: "Confirmation requise." });
      const uid = user.uid;
      const now = nowDate();
      const nowIso = now.toISOString();
      const past = new Date(now.getTime() - 1000).toISOString();
      let title = "";

      if (kind === "PLAN") {
        const ref = db.collection("subscriptions").doc(uid);
        const snap = await ref.get();
        const d: any = snap.exists ? snap.data() : null;
        if (!d || d.status !== "active" || !isFuture(d.expiresAt, now.getTime())) return res.status(404).json({ success: false, error: "Aucun abonnement actif à résilier." });
        title = `${planTitle(d.planId, d.billingPeriod)} résilié`;
        // On met la date de fin dans le passé : le contrôle d'expiration existant remet le compte à « gratuit » (badge, espace pro…).
        await ref.update({ expiresAt: past, cancelledAt: nowIso, updatedAt: nowIso });
        try { await deps.runExpirationNow?.(); } catch { /* le contrôle horaire reprendra */ }
      } else if (kind === "SENTINEL_PASS") {
        const ref = db.collection("users").doc(uid).collection("sentinelPass").doc("current");
        const snap = await ref.get();
        const d: any = snap.exists ? snap.data() : null;
        if (!d || d.active !== true || !isFuture(d.expiresAt, now.getTime())) return res.status(404).json({ success: false, error: "Aucun Pass Sentinelle actif." });
        title = "Pass Sentinelle résilié";
        await ref.update({ active: false, expiresAt: past, cancelledAt: nowIso, updatedAt: nowIso });
      } else if (kind === "SECURITY_PACK") {
        const ref = db.collection("users").doc(uid).collection("entitlements").doc("securityPack");
        const snap = await ref.get();
        const d: any = snap.exists ? snap.data() : null;
        if (!d || !isFuture(d.expiresAt, now.getTime())) return res.status(404).json({ success: false, error: "Aucun Pack Sécurité actif." });
        title = `${String(d.label || "Pack Sécurité").slice(0, 60)} résilié`;
        await ref.update({ expiresAt: past, cancelledAt: nowIso, updatedAt: nowIso });
      } else if (kind === "TRIP_PASS") {
        const ref = db.collection("users").doc(uid).collection("entitlements").doc("tripPass");
        const snap = await ref.get();
        const d: any = snap.exists ? snap.data() : null;
        if (!d || !isFuture(d.expiresAt, now.getTime())) return res.status(404).json({ success: false, error: "Aucun Pass Trajet actif." });
        title = "Pass Trajet résilié";
        await ref.update({ expiresAt: past, cancelledAt: nowIso, updatedAt: nowIso });
      } else if (kind === "AINES_PACK") {
        const ref = db.collection("users").doc(uid).collection("entitlements").doc("aines");
        const snap = await ref.get();
        const d: any = snap.exists ? snap.data() : null;
        if (!d || !isFuture(d.expiresAt, now.getTime())) return res.status(404).json({ success: false, error: "Aucun Pack Aînés actif." });
        title = "Pack Aînés résilié";
        await ref.update({ expiresAt: past, cancelledAt: nowIso, updatedAt: nowIso });
      } else {
        return res.status(400).json({ success: false, error: "Ce type d'abonnement ne se résilie pas ici." });
      }
      await db.collection("users").doc(uid).collection("subscriptionEvents").add({ kind, title, at: nowIso }).catch(() => {});
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[Résiliation]", err?.message || err);
      return res.status(500).json({ success: false, error: "La résiliation a échoué. Réessaie dans un instant." });
    }
  });
}
