import type { Express } from "express";
import type express from "express";

/**
 * Boutique de style (cosmétiques en jetons) : catalogue, achat, équipement, réglages Fondateur.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 * Retourne readStyleSettings, utilisé aussi par la Roue à jetons restée dans server.ts.
 */
export interface StyleShopDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  verifyFounderAuth: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  cleanText: (v: any, max: number) => string;
}

export function registerStyleShopRoutes(app: Express, deps: StyleShopDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const cleanText = (v: any, max: number): string => deps.cleanText(v, max);

  // =====================================================================
  // BOUTIQUE DE STYLE (cosmétiques en jetons) — module « style_shop », masqué par défaut
  // =====================================================================
  const STYLE_SETTINGS_REF = () => deps.getAdminDb()!.collection("systemSettings").doc("styleShop");
  const readStyleSettings = async () => {
    const d: any = (await STYLE_SETTINGS_REF().get()).data() || {};
    const priceOverrides: Record<string, number> = {};
    if (d.priceOverrides && typeof d.priceOverrides === "object") {
      for (const [k, v] of Object.entries(d.priceOverrides)) {
        const n = Math.floor(Number(v));
        if (Number.isFinite(n) && n >= 1 && n <= 10000) priceOverrides[k] = n;
      }
    }
    const disabled: string[] = Array.isArray(d.disabled) ? d.disabled.map((x: any) => String(x)).slice(0, 200) : [];
    const editions: Record<string, { maxQuantity?: number; endsAt?: string }> = {};
    if (d.editions && typeof d.editions === "object") {
      for (const [k, v] of Object.entries(d.editions as Record<string, any>)) {
        const mq = Math.floor(Number(v?.maxQuantity));
        const ends = v?.endsAt && Number.isFinite(Date.parse(String(v.endsAt))) ? new Date(String(v.endsAt)).toISOString() : undefined;
        const e: { maxQuantity?: number; endsAt?: string } = {};
        if (Number.isFinite(mq) && mq >= 1 && mq <= 100000) e.maxQuantity = mq;
        if (ends) e.endsAt = ends;
        if (e.maxQuantity || e.endsAt) editions[k] = e;
      }
    }
    return { priceOverrides, disabled, editions };
  };
  const gateStyleShop = async (req: express.Request, res: express.Response): Promise<boolean> => {
    const check = await assertModuleOperationalForCitizen(req, "style_shop", "Boutique de style", { defaultStatus: "HIDDEN" });
    if (!check.allowed) {
      res.status(check.status || 403).json({ success: false, error: check.error || "Service indisponible.", code: "MODULE_INACTIVE" });
      return false;
    }
    return true;
  };

  app.get("/api/style/catalog", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateStyleShop(req, res))) return;
      const { STYLE_CATALOG, STYLE_KINDS, VOICES_ON_SALE } = await import("../../src/shared/styleShop");
      const [settings, statsSnap, invSnap, userSnap, mainW, curW] = await Promise.all([
        readStyleSettings(),
        deps.getAdminDb().collection("styleStats").get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("styleInventory").get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("tokenWallet").doc("main").get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("tokenWallet").doc("current").get()
      ]);
      const owned = invSnap.docs.map(d => d.id);
      const u: any = userSnap.data() || {};
      const equipped: Record<string, string | null> = {};
      STYLE_KINDS.forEach(k => { equipped[k.id] = u[k.field] || null; });
      const sold: Record<string, number> = {};
      statsSnap.docs.forEach(d => { sold[d.id] = Number((d.data() as any)?.sold || 0); });
      const nowMs = Date.now();
      const items = STYLE_CATALOG
        .filter(i => i.kind !== 'wallpaper')
        .filter(i => VOICES_ON_SALE || i.kind !== 'voice' || owned.includes(i.id))
        .filter(i => !settings.disabled.includes(i.id) || owned.includes(i.id))
        .map(i => {
          const ed = settings.editions[i.id];
          const edition = ed ? { maxQuantity: ed.maxQuantity || null, endsAt: ed.endsAt || null, remaining: ed.maxQuantity ? Math.max(0, ed.maxQuantity - (sold[i.id] || 0)) : null } : null;
          const closed = Boolean(edition && ((edition.remaining !== null && edition.remaining <= 0) || (edition.endsAt && Date.parse(edition.endsAt) < nowMs)));
          return { ...i, price: settings.priceOverrides[i.id] ?? i.price, edition, closed };
        })
        .filter(i => !i.closed || owned.includes(i.id));
      const balance = Math.floor(Number(mainW.exists ? mainW.data()?.balance : (curW.exists ? curW.data()?.balance : 0)) || 0);
      return res.json({ success: true, items, owned, equipped, balance });
    } catch (e: any) {
      console.error("[Style catalog]", e);
      return res.status(500).json({ success: false, error: "Erreur de lecture de la boutique." });
    }
  });

  // Réduction de bienvenue : combien d'achats réduits reste-t-il à cette personne ?
  app.get("/api/shop/first-purchase-perk", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const { perkRemaining, PERK_PERCENT } = await import("../../src/shared/firstPurchasePerk");
      const snap = await deps.getAdminDb().collection("users").doc(authUser.uid).collection("shopPerks").doc("firstPurchases").get();
      return res.json({ success: true, remaining: perkRemaining(Number(snap.exists ? snap.data()?.used : 0) || 0), percent: PERK_PERCENT });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur." });
    }
  });

  app.post("/api/style/purchase", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateStyleShop(req, res))) return;
      const { STYLE_CATALOG, VOICES_ON_SALE } = await import("../../src/shared/styleShop");
      const itemId = cleanText(req.body?.itemId, 64);
      const item = STYLE_CATALOG.find(i => i.id === itemId);
      if (!item || item.kind === 'wallpaper') return res.status(404).json({ success: false, error: "Article introuvable." });
      if (item.kind === 'voice' && !VOICES_ON_SALE) return res.status(409).json({ success: false, error: "Les voix ne sont pas en vente pour le moment." });
      const settings = await readStyleSettings();
      if (settings.disabled.includes(item.id)) return res.status(409).json({ success: false, error: "Cet article n'est plus disponible." });
      const price = settings.priceOverrides[item.id] ?? item.price;
      if (Number(req.body?.expectedPrice) !== price) return res.status(409).json({ success: false, error: "Le prix a changé. Rouvre la boutique pour voir le nouveau prix.", code: "PRICE_CHANGED" });
      const uid = authUser.uid;
      const nowIso = new Date().toISOString();
      const invRef = deps.getAdminDb().collection("users").doc(uid).collection("styleInventory").doc(item.id);
      const mainRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("main");
      const curRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("current");
      const statRef = deps.getAdminDb().collection("styleStats").doc(item.id);
      const perkRef = deps.getAdminDb().collection("users").doc(uid).collection("shopPerks").doc("firstPurchases");
      const { perkPrice, perkRemaining } = await import("../../src/shared/firstPurchasePerk");
      const edition = settings.editions[item.id];
      const out = await deps.getAdminDb().runTransaction(async (tx) => {
        const [inv, ms, cs, st, perkSnap] = await Promise.all([tx.get(invRef), tx.get(mainRef), tx.get(curRef), tx.get(statRef), tx.get(perkRef)]);
        const perkUsed = Math.max(0, Math.floor(Number(perkSnap.exists ? perkSnap.data()?.used : 0) || 0));
        const paid = perkPrice(price, perkUsed);
        const discounted = perkRemaining(perkUsed) > 0 && paid < price;
        if (inv.exists) return { code: "OWNED" as const };
        const soldNow = Number(st.exists ? st.data()?.sold : 0) || 0;
        if (edition?.endsAt && Date.parse(edition.endsAt) < Date.now()) return { code: "CLOSED" as const };
        if (edition?.maxQuantity && soldNow >= edition.maxQuantity) return { code: "CLOSED" as const };
        const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : (cs.exists ? cs.data()?.balance : 0)) || 0);
        if (bal < paid) return { code: "FUNDS" as const, bal };
        const nb = bal - paid;
        tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        const lref = deps.getAdminDb()!.collection("tokenLedger").doc();
        tx.set(lref, { id: lref.id, uid, type: "style_purchase", amount: -paid, balanceAfter: nb, note: `Boutique de style : ${item.name}${discounted ? " (réduction de bienvenue)" : ""}`, createdAt: nowIso });
        tx.set(invRef, { itemId: item.id, kind: item.kind, pricePaid: paid, purchasedAt: nowIso });
        tx.set(statRef, { itemId: item.id, kind: item.kind, sold: soldNow + 1, tokensSpent: (Number(st.exists ? st.data()?.tokensSpent : 0) || 0) + paid, lastSoldAt: nowIso }, { merge: true });
        if (discounted) tx.set(perkRef, { used: perkUsed + 1, updatedAt: nowIso }, { merge: true });
        return { code: "OK" as const, nb };
      });
      if (out.code === "OWNED") return res.status(409).json({ success: false, error: "Tu possèdes déjà cet article." });
      if (out.code === "CLOSED") return res.status(409).json({ success: false, error: "Cette édition limitée est terminée.", code: "EDITION_CLOSED" });
      if (out.code === "FUNDS") return res.status(402).json({ success: false, error: "Jetons insuffisants.", code: "INSUFFICIENT_FUNDS" });
      return res.json({ success: true, balance: out.nb });
    } catch (e: any) {
      console.error("[Style purchase]", e);
      return res.status(500).json({ success: false, error: "Erreur lors de l'achat." });
    }
  });

  app.post("/api/style/equip", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateStyleShop(req, res))) return;
      const { STYLE_CATALOG, styleFieldForKind } = await import("../../src/shared/styleShop");
      const kind = cleanText(req.body?.kind, 20);
      const field = styleFieldForKind(kind);
      if (!field || kind === "wallpaper") return res.status(400).json({ success: false, error: "Catégorie invalide." });
      const rawId = req.body?.itemId ? cleanText(req.body.itemId, 64) : "";
      if (rawId) {
        const item = STYLE_CATALOG.find(i => i.id === rawId && i.kind === kind);
        if (!item) return res.status(404).json({ success: false, error: "Article introuvable." });
        const inv = await deps.getAdminDb().collection("users").doc(authUser.uid).collection("styleInventory").doc(rawId).get();
        if (!inv.exists) return res.status(403).json({ success: false, error: "Tu ne possèdes pas cet article." });
      }
      await deps.getAdminDb().collection("users").doc(authUser.uid).set({ [field]: rawId || null, updatedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true, kind, itemId: rawId || null });
    } catch (e: any) {
      console.error("[Style equip]", e);
      return res.status(500).json({ success: false, error: "Erreur d'équipement." });
    }
  });

  // Fond d'écran : réservé au Fondateur (aucun achat, aucun autre utilisateur).
  app.post("/api/founder/wallpaper", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized || !f.uid) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const { STYLE_CATALOG } = await import("../../src/shared/styleShop");
    const rawId = req.body?.itemId ? cleanText(req.body.itemId, 64) : "";
    if (rawId && !STYLE_CATALOG.some(i => i.id === rawId && i.kind === "wallpaper")) {
      return res.status(404).json({ success: false, error: "Fond introuvable." });
    }
    await deps.getAdminDb().collection("users").doc(f.uid).set({ styleWallpaper: rawId || null, updatedAt: new Date().toISOString() }, { merge: true });
    return res.json({ success: true, itemId: rawId || null });
  });

  app.get("/api/founder/style/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    return res.json({ success: true, ...(await readStyleSettings()) });
  });

  app.post("/api/founder/style/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const { STYLE_CATALOG } = await import("../../src/shared/styleShop");
    const known = new Set(STYLE_CATALOG.map(i => i.id));
    const priceOverrides: Record<string, number> = {};
    for (const [k, v] of Object.entries(req.body?.priceOverrides || {})) {
      const n = Math.floor(Number(v));
      if (known.has(k) && Number.isFinite(n) && n >= 1 && n <= 10000) priceOverrides[k] = n;
    }
    const disabled = (Array.isArray(req.body?.disabled) ? req.body.disabled : []).map((x: any) => String(x)).filter((x: string) => known.has(x));
    const editions: Record<string, { maxQuantity?: number; endsAt?: string }> = {};
    for (const [k, v] of Object.entries(req.body?.editions || {}) as Array<[string, any]>) {
      if (!known.has(k)) continue;
      const mq = Math.floor(Number(v?.maxQuantity));
      const t = v?.endsAt ? Date.parse(String(v.endsAt)) : NaN;
      const e: { maxQuantity?: number; endsAt?: string } = {};
      if (Number.isFinite(mq) && mq >= 1 && mq <= 100000) e.maxQuantity = mq;
      if (Number.isFinite(t)) e.endsAt = new Date(t).toISOString();
      if (e.maxQuantity || e.endsAt) editions[k] = e;
    }
    await STYLE_SETTINGS_REF().set({ priceOverrides, disabled, editions, updatedAt: new Date().toISOString(), updatedBy: f.email || "" });
    return res.json({ success: true, priceOverrides, disabled, editions });
  });

  app.get("/api/founder/style/stats", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await deps.getAdminDb().collection("styleStats").get();
    const items = snap.docs.map(d => { const x: any = d.data(); return { itemId: d.id, sold: Number(x.sold || 0), tokensSpent: Number(x.tokensSpent || 0), lastSoldAt: x.lastSoldAt || null }; });
    return res.json({ success: true, items, totalSold: items.reduce((a, b) => a + b.sold, 0), totalTokens: items.reduce((a, b) => a + b.tokensSpent, 0) });
  });

  return { readStyleSettings };
}
