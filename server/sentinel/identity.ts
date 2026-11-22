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
      const items = allFavoriteSentinelNumbers().filter(i => !taken.has(i.number)).map(i => {
        const priceXof = sentinelPriceXof(i.category, prices);
        return { number: i.number, category: i.category, priceXof, priceTokens: sentinelPriceTokens(priceXof) };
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
