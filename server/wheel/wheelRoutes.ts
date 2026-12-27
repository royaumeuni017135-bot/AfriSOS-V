import type { Express } from "express";
import type express from "express";
import crypto from "crypto";
import { capBalance, exceedsBalanceCap } from "../wallet/balanceCap";

/**
 * Roue à jetons (tirage 100 % serveur) + réglages Fondateur, jetons de test Fondateur et statistiques.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface WheelDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  rejectIfEmailUnverified: (res: any, authUser: any, customMessage?: string) => boolean;
  verifyFounderAuth: (req: any) => Promise<any>;
  verifySupremeFounder: (req: any) => Promise<any>;
  assertModuleOperationalForCitizen: (...args: any[]) => Promise<any>;
  readStyleSettings: () => Promise<any>;
}

export function registerWheelRoutes(app: Express, deps: WheelDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const rejectIfEmailUnverified = (...a: any[]): any => (deps.rejectIfEmailUnverified as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const verifySupremeFounder = (...a: any[]): any => (deps.verifySupremeFounder as any)(...a);
  const assertModuleOperationalForCitizen = (...a: any[]): any => (deps.assertModuleOperationalForCitizen as any)(...a);
  const readStyleSettings = (): Promise<any> => deps.readStyleSettings();

  // =====================================================================
  // ROUE À JETONS — module « wheel_fortune », masqué par défaut. Tirage 100 % serveur, CGU obligatoires, aucun retrait en argent.
  // Collections serveur uniquement (Admin SDK) : wheelState/{uid}, wheelStats/global, wheelWins.
  // =====================================================================
  const WHEEL_SETTINGS_REF = () => deps.getAdminDb()!.collection("systemSettings").doc("wheelFortune");
  const readWheelSettings = async () => {
    const { WHEEL_PRIZES, WHEEL_DEFAULTS, WHEEL_SCHEMA_VERSION } = await import("../../src/shared/wheelFortune");
    const raw: any = (await WHEEL_SETTINGS_REF().get()).data() || {};
    // Réglage enregistré avec un ancien format de lots : ignoré (valeurs de départ).
    const d: any = Number(raw.schemaVersion) === WHEEL_SCHEMA_VERSION ? raw : {};
    const cost = Math.floor(Number(d.cost));
    const dl = Math.floor(Number(d.dailyLimit));
    const fd = Math.floor(Number(d.freeDaily));
    const weights: Record<string, number> = {};
    for (const p of WHEEL_PRIZES) {
      const w = Math.floor(Number(d.weights?.[p.id]));
      weights[p.id] = p.oneIn ? 0 : (Number.isFinite(w) && w >= 0 && w <= 10_000_000 ? w : p.weight);
    }
    return {
      cost: Number.isFinite(cost) && cost >= 1 && cost <= 10000 ? cost : WHEEL_DEFAULTS.cost,
      dailyLimit: Number.isFinite(dl) && dl >= 1 && dl <= 200 ? dl : WHEEL_DEFAULTS.dailyLimit,
      freeDaily: Number.isFinite(fd) && fd >= 0 && fd <= 50 ? fd : WHEEL_DEFAULTS.freeDaily,
      weights
    };
  };
  const gateWheel = async (req: express.Request, res: express.Response): Promise<boolean> => {
    const check = await assertModuleOperationalForCitizen(req, "wheel_fortune", "Roue à jetons", { defaultStatus: "HIDDEN" });
    if (!check.allowed) {
      res.status(check.status || 403).json({ success: false, error: check.error || "Service indisponible.", code: "MODULE_INACTIVE" });
      return false;
    }
    return true;
  };
  const wheelDay = () => new Date().toISOString().slice(0, 10);

  app.get("/api/wheel/state", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateWheel(req, res))) return;
      const { WHEEL_PRIZES, WHEEL_TOS_VERSION } = await import("../../src/shared/wheelFortune");
      const [settings, st, mainW, curW] = await Promise.all([
        readWheelSettings(),
        deps.getAdminDb().collection("wheelState").doc(authUser.uid).get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("tokenWallet").doc("main").get(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("tokenWallet").doc("current").get()
      ]);
      const s: any = st.data() || {};
      const usedToday = s.day === wheelDay() ? Number(s.count || 0) : 0;
      const balance = Math.floor(Number(mainW.exists ? mainW.data()?.balance : (curW.exists ? curW.data()?.balance : 0)) || 0);
      return res.json({
        success: true,
        cost: settings.cost,
        dailyLimit: settings.dailyLimit,
        freeDaily: settings.freeDaily,
        usedToday,
        balance,
        tosAccepted: Number(s.tosVersion || 0) >= WHEEL_TOS_VERSION,
        blocked: s.blocked === true,
        prizes: WHEEL_PRIZES.filter(p => p.oneIn || settings.weights[p.id] > 0).map(p => ({ id: p.id, label: p.label, emoji: p.emoji, type: p.type }))
      });
    } catch (e: any) {
      console.error("[Wheel state]", e);
      return res.status(500).json({ success: false, error: "Erreur de lecture de la roue." });
    }
  });

  app.post("/api/wheel/accept-tos", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateWheel(req, res))) return;
      if (req.body?.agree !== true) return res.status(400).json({ success: false, error: "Tu dois accepter les CGU pour continuer." });
      const { WHEEL_TOS_VERSION } = await import("../../src/shared/wheelFortune");
      await deps.getAdminDb().collection("wheelState").doc(authUser.uid).set({ tosVersion: WHEEL_TOS_VERSION, tosAcceptedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch (e: any) {
      console.error("[Wheel tos]", e);
      return res.status(500).json({ success: false, error: "Erreur d'enregistrement." });
    }
  });

  app.post("/api/wheel/spin", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (rejectIfEmailUnverified(res, authUser)) return;
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateWheel(req, res))) return;
      const { WHEEL_PRIZES, WHEEL_TOS_VERSION, wheelExpectedReturn, WHEEL_MAX_RETURN_RATIO, WHEEL_FREE_WIN_DAYS, WHEEL_FREE_WIN_PRIZES, WHEEL_PITY_STREAK, WHEEL_PITY_PRIZES, WHEEL_DAILY_WIN_CAP } = await import("../../src/shared/wheelFortune");
      const { STYLE_CATALOG } = await import("../../src/shared/styleShop");
      const settings = await readWheelSettings();
      if (wheelExpectedReturn(settings) > settings.cost * WHEEL_MAX_RETURN_RATIO) return res.status(503).json({ success: false, error: "La roue est momentanément indisponible." });
      if (Number(req.body?.expectedCost) !== settings.cost) return res.status(409).json({ success: false, error: "Le prix d'un tour a changé. Rouvre la roue.", code: "PRICE_CHANGED" });
      const uid = authUser.uid;
      // Tirage côté serveur (aléa cryptographique)
      const total = WHEEL_PRIZES.reduce((a, p) => a + settings.weights[p.id], 0);
      if (total <= 0) return res.status(503).json({ success: false, error: "La roue est momentanément indisponible." });
      let r = crypto.randomInt(0, total);
      let prizeDrawn = WHEEL_PRIZES[0];
      for (const p of WHEEL_PRIZES) { const w = settings.weights[p.id]; if (r < w) { prizeDrawn = p; break; } r -= w; }
      // Jackpot : tirage à part, aléa cryptographique, très rare (non réglable)
      const jackpot = WHEEL_PRIZES.find(p => p.oneIn);
      if (jackpot?.oneIn && crypto.randomInt(0, jackpot.oneIn) === 0) prizeDrawn = jackpot;
      // MODE FONDATEUR (test) : choisir le lot. Verrous : variable d'environnement + claim supremeFounder + code serveur. Sans effet pour les autres.
      let forcedPrize: typeof prizeDrawn | null = null;
      if (req.body?.founderForce && typeof req.body.founderForce === "object") {
        const uidF = await testTokensGate(req, res); if (!uidF) return;
        const badF = await checkTestCode(String(req.body.founderForce.code || ""));
        if (badF) return res.status(403).json({ success: false, error: badF });
        const fp = WHEEL_PRIZES.find(x => x.id === String(req.body.founderForce.prizeId || ""));
        if (!fp) return res.status(400).json({ success: false, error: "Lot inconnu." });
        forcedPrize = fp; prizeDrawn = fp;
      }
      // Article de style : on choisit un article non possédé (sinon repli en jetons)
      let styleItemId: string | null = null;
      if (prizeDrawn.type === "style") {
        const [inv, sset] = await Promise.all([deps.getAdminDb().collection("users").doc(uid).collection("styleInventory").get(), readStyleSettings()]);
        const owned = new Set(inv.docs.map(d => d.id));
        const pool = STYLE_CATALOG.filter(i => (prizeDrawn.itemIds || []).includes(i.id) && !owned.has(i.id) && !sset.disabled.includes(i.id) && !sset.editions[i.id]);
        if (pool.length) styleItemId = pool[crypto.randomInt(0, pool.length)].id;
      }
      // Avatar rare : on choisit un avatar ACTIF du catalogue, non possédé, hors édition limitée et hors Sentinelles (sinon repli en jetons)
      let avatarPick: { id: string; name: string; previewUrl: string; rarity: string; type: string } | null = null;
      if (prizeDrawn.type === "avatar") {
        const [inv, cat] = await Promise.all([deps.getAdminDb().collection("users").doc(uid).collection("avatarInventory").get(), deps.getAdminDb().collection("avatarCatalog").where("status", "==", "ACTIVE").limit(300).get()]);
        const ownedAv = new Set(inv.docs.map(d => d.id));
        const all = cat.docs.map(d => ({ id: d.id, ...(d.data() as any) })).filter((a: any) => !ownedAv.has(a.id) && a.sentinelOnly !== true && !(a.edition && a.edition.maxQuantity));
        const rare = all.filter((a: any) => ["RARE", "EPIQUE", "LEGENDAIRE"].includes(String(a.rarity)));
        const poolAv = rare.length ? rare : all;
        if (poolAv.length) { const a: any = poolAv[crypto.randomInt(0, poolAv.length)]; avatarPick = { id: a.id, name: String(a.name || "Avatar"), previewUrl: String(a.previewUrl || ""), rarity: String(a.rarity || "COMMUN"), type: String(a.type || "AVATAR") }; }
      }
      const stateRef = deps.getAdminDb().collection("wheelState").doc(uid);
      const mainRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("main");
      const curRef = deps.getAdminDb().collection("users").doc(uid).collection("tokenWallet").doc("current");
      const statsRef = deps.getAdminDb().collection("wheelStats").doc("global");
      const today = wheelDay();
      const nowIso = new Date().toISOString();
      const out = await deps.getAdminDb().runTransaction(async (tx) => {
        const [ss, ms, cs, gs] = await Promise.all([tx.get(stateRef), tx.get(mainRef), tx.get(curRef), tx.get(statsRef)]);
        const s: any = ss.data() || {};
        if (Number(s.tosVersion || 0) < WHEEL_TOS_VERSION) return { code: "TOS" as const };
        if (s.blocked === true) return { code: "BLOCKED" as const };
        const used = s.day === today ? Number(s.count || 0) : 0;
        if (used >= settings.dailyLimit) return { code: "LIMIT" as const };
        const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : (cs.exists ? cs.data()?.balance : 0)) || 0);
        // Cadeau du jour : les premiers tours du jour sont gratuits (réglable par le Fondateur)
        const charge = used < settings.freeDaily ? 0 : settings.cost;
        if (bal < charge) return { code: "FUNDS" as const };
        // Tour gratuit : sur chaque série de 7 tours gratuits, WHEEL_FREE_WIN_DAYS jours (choisis au hasard) donnent un petit bonus
        let prize = prizeDrawn;
        let freePatch: Record<string, unknown> = {};
        if (charge === 0) {
          const played = Math.max(0, Math.floor(Number(s.freePlayed) || 0));
          const pos = played % 7;
          let plan: boolean[] = Array.isArray(s.freePlan) && s.freePlan.length === 7 && pos !== 0 ? s.freePlan.map(Boolean) : [];
          if (plan.length !== 7) {
            plan = [false, false, false, false, false, false, false];
            let placed = 0;
            while (placed < WHEEL_FREE_WIN_DAYS) { const k = crypto.randomInt(0, 7); if (!plan[k]) { plan[k] = true; placed++; } }
          }
          if (plan[pos]) {
            const tot = WHEEL_FREE_WIN_PRIZES.reduce((a, x) => a + x[1], 0);
            let rr = crypto.randomInt(0, tot);
            let pid = WHEEL_FREE_WIN_PRIZES[0][0];
            for (const [id, w] of WHEEL_FREE_WIN_PRIZES) { if (rr < w) { pid = id; break; } rr -= w; }
            prize = WHEEL_PRIZES.find(x => x.id === pid) || WHEEL_PRIZES[1];
          } else {
            prize = WHEEL_PRIZES[0];
          }
          freePatch = { freePlayed: played + 1, freePlan: plan };
        }
        // Filet : après WHEEL_PITY_STREAK tours payants perdus d'affilée, le tour suivant donne un petit lot
        const streak = Math.max(0, Math.floor(Number(s.lossStreak) || 0));
        if (charge > 0 && streak >= WHEEL_PITY_STREAK) {
          const pt = WHEEL_PITY_PRIZES.reduce((a, x) => a + x[1], 0);
          let pr = crypto.randomInt(0, pt);
          let pid = WHEEL_PITY_PRIZES[0][0];
          for (const [id, w] of WHEEL_PITY_PRIZES) { if (pr < w) { pid = id; break; } pr -= w; }
          prize = WHEEL_PRIZES.find(x => x.id === pid) || WHEEL_PRIZES[1];
        }
        // Plafond de gains par personne et par jour
        const wonSoFar = s.wonDay === today ? Math.max(0, Math.floor(Number(s.wonToday) || 0)) : 0;
        if (prize.type === "tokens" && wonSoFar + prize.amount > WHEEL_DAILY_WIN_CAP) prize = WHEEL_PRIZES[0];
        if (forcedPrize) prize = forcedPrize;
        let won = prize.type === "tokens" ? prize.amount : 0;
        let gotStyle: string | null = null;
        let gotAvatar: string | null = null;
        if (prize.type === "avatar") {
          if (avatarPick) {
            const avRef = deps.getAdminDb()!.collection("users").doc(uid).collection("avatarInventory").doc(avatarPick.id);
            const avSnap = await tx.get(avRef);
            if (!avSnap.exists) {
              gotAvatar = avatarPick.id;
              tx.set(avRef, { avatarId: avatarPick.id, pricePaid: 0, purchasedAt: nowIso, name: avatarPick.name, previewUrl: avatarPick.previewUrl, rarity: avatarPick.rarity, type: avatarPick.type, source: "wheel" });
            }
          }
          if (!gotAvatar) won = 40;
        }
        if (prize.type === "style") {
          if (styleItemId) {
            const invRef = deps.getAdminDb()!.collection("users").doc(uid).collection("styleInventory").doc(styleItemId);
            const invSnap = await tx.get(invRef);
            if (!invSnap.exists) {
              gotStyle = styleItemId;
              const it = STYLE_CATALOG.find(i => i.id === styleItemId)!;
              tx.set(invRef, { itemId: it.id, kind: it.kind, pricePaid: 0, purchasedAt: nowIso, source: "wheel" });
            }
          }
          if (!gotStyle) won = 40;
        }
        const nb = capBalance(bal - charge + won);
        tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        if (charge > 0) {
          const l1 = deps.getAdminDb()!.collection("tokenLedger").doc();
          tx.set(l1, { id: l1.id, uid, type: "wheel_spin", amount: -charge, balanceAfter: bal - charge, note: "Roue à jetons : mise", createdAt: nowIso });
        }
        if (won > 0) {
          const l2 = deps.getAdminDb()!.collection("tokenLedger").doc();
          tx.set(l2, { id: l2.id, uid, type: "wheel_win", amount: won, balanceAfter: nb, note: `Roue à jetons : ${prize.label}`, createdAt: nowIso });
        }
        tx.set(stateRef, { day: today, count: used + 1, lastSpinAt: nowIso, totalSpins: (Number(s.totalSpins) || 0) + 1, lossStreak: charge > 0 ? ((won > 0 || gotStyle || gotAvatar) ? 0 : streak + 1) : streak, wonDay: today, wonToday: wonSoFar + won, ...freePatch }, { merge: true });
        const g: any = gs.data() || {};
        const byPrize: Record<string, number> = { ...(g.byPrize || {}) };
        byPrize[prize.id] = (Number(byPrize[prize.id]) || 0) + 1;
        if (!forcedPrize) tx.set(statsRef, { spins: (Number(g.spins) || 0) + 1, tokensIn: (Number(g.tokensIn) || 0) + charge, freeSpins: (Number(g.freeSpins) || 0) + (charge === 0 ? 1 : 0), tokensOut: (Number(g.tokensOut) || 0) + won, styleWins: (Number(g.styleWins) || 0) + (gotStyle ? 1 : 0), byPrize, lastSpinAt: nowIso }, { merge: true });
        if (!forcedPrize && (won >= 100 || gotStyle || gotAvatar)) {
          const w = deps.getAdminDb()!.collection("wheelWins").doc();
          tx.set(w, { uid, prizeId: prize.id, label: prize.label, tokens: won, styleItemId: gotStyle, avatarId: gotAvatar, createdAt: nowIso });
        }
        return { code: "OK" as const, nb, won, gotStyle, gotAvatar, usedAfter: used + 1, prize };
      });
      if (out.code === "TOS") return res.status(403).json({ success: false, error: "Tu dois d'abord accepter les CGU de la roue.", code: "TOS_REQUIRED" });
      if (out.code === "BLOCKED") return res.status(403).json({ success: false, error: "Ton accès à la roue est suspendu." });
      if (out.code === "LIMIT") return res.status(429).json({ success: false, error: "Limite de tours atteinte pour aujourd'hui. Reviens demain.", code: "DAILY_LIMIT" });
      if (out.code === "FUNDS") return res.status(402).json({ success: false, error: "Jetons insuffisants.", code: "INSUFFICIENT_FUNDS" });
      const shownPrize = (out.gotStyle || out.gotAvatar) ? { id: out.prize.id, label: out.prize.label, emoji: out.prize.emoji } : ((out.prize.type === "style" || out.prize.type === "avatar") ? { id: "t20", label: "40 jetons", emoji: "🪙" } : { id: out.prize.id, label: out.prize.label, emoji: out.prize.emoji });
      const styleName = out.gotStyle ? (STYLE_CATALOG.find(i => i.id === out.gotStyle)?.name || null) : (out.gotAvatar ? (avatarPick?.name || "Avatar") : null);
      return res.json({ success: true, prize: shownPrize, won: out.won, styleName, balance: out.nb, freeDaily: settings.freeDaily, usedToday: out.usedAfter, dailyLimit: settings.dailyLimit });
    } catch (e: any) {
      console.error("[Wheel spin]", e);
      return res.status(500).json({ success: false, error: "Erreur pendant le tour." });
    }
  });

  // Fondateur : rétablir le solde et les articles après des tours de Roue de test.
  // Retire les jetons gagnés à la Roue, rend les mises, supprime les articles/avatars gagnés à la Roue. Seulement sur SON compte.
  // preview=true : montre seulement ce qui serait retiré (rien n'est modifié).
  app.post("/api/founder/wheel/restore", async (req, res) => {
    try {
      const uid = await testTokensGate(req, res); if (!uid) return;
      const bad = await checkTestCode(String(req.body?.code || ""));
      if (bad) return res.status(403).json({ success: false, error: bad });
      const preview = req.body?.preview === true;
      const db = deps.getAdminDb()!;
      const [wins, stakes, styleInv, avInv] = await Promise.all([
        db.collection("tokenLedger").where("uid", "==", uid).where("type", "==", "wheel_win").limit(5000).get(),
        db.collection("tokenLedger").where("uid", "==", uid).where("type", "==", "wheel_spin").limit(5000).get(),
        db.collection("users").doc(uid).collection("styleInventory").where("source", "==", "wheel").get(),
        db.collection("users").doc(uid).collection("avatarInventory").where("source", "==", "wheel").get(),
      ]);
      const winDocs = wins.docs.filter(d => d.data()?.restored !== true);
      const stakeDocs = stakes.docs.filter(d => d.data()?.restored !== true);
      const winTotal = winDocs.reduce((a, d) => a + Math.max(0, Math.floor(Number(d.data()?.amount) || 0)), 0);
      const stakeTotal = stakeDocs.reduce((a, d) => a + Math.max(0, -Math.floor(Number(d.data()?.amount) || 0)), 0);
      const summary = { winTotal, stakeTotal, styleItems: styleInv.size, avatars: avInv.size, spins: winDocs.length + stakeDocs.length };
      if (preview) return res.json({ success: true, preview: true, ...summary });
      const mainRef = db.collection("users").doc(uid).collection("tokenWallet").doc("main");
      const curRef = db.collection("users").doc(uid).collection("tokenWallet").doc("current");
      const nowIso = new Date().toISOString();
      const { styleFieldForKind } = await import("../../src/shared/styleShop");
      // 1) Solde : on retire les gains et on rend les mises, en une seule opération (jamais sous zéro)
      const newBalance = await db.runTransaction(async (tx) => {
        const [ms, cs] = await Promise.all([tx.get(mainRef), tx.get(curRef)]);
        const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : (cs.exists ? cs.data()?.balance : 0)) || 0);
        const nb = Math.max(0, capBalance(bal - winTotal + stakeTotal));
        tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
        const l = db.collection("tokenLedger").doc();
        tx.set(l, { id: l.id, uid, type: "founder_wheel_restore", amount: nb - bal, balanceAfter: nb, note: `Rétablissement des lots de test de la Roue (−${winTotal} gagnés, +${stakeTotal} mises rendues)`, createdAt: nowIso });
        return nb;
      });
      // 2) Les anciennes lignes sont marquées « rétablies » (impossible de les retirer deux fois)
      const toMark = [...winDocs, ...stakeDocs];
      for (let i = 0; i < toMark.length; i += 400) {
        const batch = db.batch();
        toMark.slice(i, i + 400).forEach(d => batch.set(d.ref, { restored: true, restoredAt: nowIso }, { merge: true }));
        await batch.commit();
      }
      // 3) Articles de style et avatars gagnés à la Roue : retirés (et déséquipés s'ils étaient portés)
      const userUpdate: Record<string, any> = {};
      for (const d of styleInv.docs) {
        const kind = String(d.data()?.kind || "");
        const field = styleFieldForKind(kind);
        if (field) userUpdate[field] = null;
      }
      if (Object.keys(userUpdate).length) { userUpdate.updatedAt = nowIso; await db.collection("users").doc(uid).set(userUpdate, { merge: true }); }
      for (const d of [...styleInv.docs, ...avInv.docs]) await d.ref.delete();
      try { await db.collection("adminAuditLogs").add({ action: "FOUNDER_WHEEL_RESTORE", actorUid: uid, ...summary, newBalance, createdAt: nowIso }); } catch { /* sans gravité */ }
      return res.json({ success: true, preview: false, ...summary, newBalance });
    } catch (e: any) {
      console.error("[Wheel restore]", e);
      return res.status(500).json({ success: false, error: "Erreur pendant le rétablissement." });
    }
  });

  app.get("/api/founder/wheel/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    return res.json({ success: true, ...(await readWheelSettings()) });
  });

  app.post("/api/founder/wheel/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const { WHEEL_PRIZES, wheelExpectedReturn, WHEEL_MAX_RETURN_RATIO, WHEEL_SCHEMA_VERSION } = await import("../../src/shared/wheelFortune");
    const cost = Math.floor(Number(req.body?.cost));
    const dailyLimit = Math.floor(Number(req.body?.dailyLimit));
    const freeDaily = Math.floor(Number(req.body?.freeDaily));
    if (!(freeDaily >= 0 && freeDaily <= 50)) return res.status(400).json({ success: false, error: "Tours gratuits par jour invalides (0 à 50)." });
    if (!(cost >= 1 && cost <= 10000)) return res.status(400).json({ success: false, error: "Prix d'un tour invalide (1 à 10000)." });
    if (!(dailyLimit >= 1 && dailyLimit <= 200)) return res.status(400).json({ success: false, error: "Limite par jour invalide (1 à 200)." });
    const weights: Record<string, number> = {};
    for (const p of WHEEL_PRIZES) {
      const w = Math.floor(Number(req.body?.weights?.[p.id]));
      weights[p.id] = p.oneIn ? 0 : (Number.isFinite(w) && w >= 0 && w <= 10_000_000 ? w : p.weight);
    }
    const ev = wheelExpectedReturn({ cost, dailyLimit, freeDaily, weights });
    if (ev > cost * WHEEL_MAX_RETURN_RATIO) return res.status(400).json({ success: false, error: `Réglage refusé : la roue rendrait en moyenne ${ev.toFixed(1)} jetons pour ${cost} misés (max ${Math.floor(cost * WHEEL_MAX_RETURN_RATIO)}). Baisse les chances des gros lots.` });
    await WHEEL_SETTINGS_REF().set({ cost, dailyLimit, freeDaily, weights, schemaVersion: WHEEL_SCHEMA_VERSION, updatedAt: new Date().toISOString(), updatedBy: f.email || "" });
    return res.json({ success: true, cost, dailyLimit, freeDaily, weights, expectedReturn: ev });
  });

  // =====================================================================
  // JETONS DE TEST (Fondateur Suprême uniquement) — se donner des jetons pour tester l'application.
  // Verrous : (1) interrupteur d'environnement FOUNDER_TEST_TOKENS_ENABLED=true (absent = route inexistante, donc rien en Production),
  // (2) claim supremeFounder du jeton Firebase, (3) code serveur haché (scrypt) + blocage 15 min après 5 erreurs,
  // (4) crédit uniquement sur SON propre compte, (5) trace dans tokenLedger + adminAuditLogs.
  // =====================================================================
  const TEST_TOKENS_MAX = 1_000_000_000;
  const TEST_TOKENS_REF = () => deps.getAdminDb()!.collection("founderSecrets").doc("testTokens");
  const testTokensGate = async (req: express.Request, res: express.Response): Promise<string | null> => {
    if (process.env.FOUNDER_TEST_TOKENS_ENABLED !== "true") { res.status(404).json({ success: false, error: "Non disponible." }); return null; }
    const f = await verifySupremeFounder(req);
    if (!f.authorized || !f.uid) { res.status(403).json({ success: false, error: "Réservé au Fondateur Suprême." }); return null; }
    if (!deps.getAdminDb()) { res.status(503).json({ success: false, error: "Base de données indisponible." }); return null; }
    return f.uid;
  };
  const hashTestCode = (code: string, saltHex: string) => crypto.scryptSync(code, Buffer.from(saltHex, "hex"), 64).toString("hex");
  /** Vérifie le code serveur avec blocage anti-devinette. Retourne null si OK, sinon le message d'erreur. */
  const checkTestCode = async (code: string): Promise<string | null> => {
    const ref = TEST_TOKENS_REF();
    const snap = await ref.get();
    const d: any = snap.data() || {};
    if (!d.hash || !d.salt) return "Aucun code serveur défini : crée-le d'abord.";
    const now = Date.now();
    if (Number(d.lockedUntil || 0) > now) return `Trop d'essais. Réessaie dans ${Math.ceil((Number(d.lockedUntil) - now) / 60000)} min.`;
    const given = Buffer.from(hashTestCode(String(code || ""), d.salt), "hex");
    const real = Buffer.from(String(d.hash), "hex");
    const ok = given.length === real.length && crypto.timingSafeEqual(given, real);
    if (ok) { if (Number(d.fails || 0) > 0) await ref.set({ fails: 0 }, { merge: true }); return null; }
    const fails = Number(d.fails || 0) + 1;
    await ref.set(fails >= 5 ? { fails: 0, lockedUntil: now + 15 * 60000 } : { fails }, { merge: true });
    return fails >= 5 ? "Code incorrect. Trop d'essais : blocage de 15 minutes." : "Code serveur incorrect.";
  };

  app.get("/api/founder/test-tokens/status", async (req, res) => {
    const uid = await testTokensGate(req, res); if (!uid) return;
    const d: any = (await TEST_TOKENS_REF().get()).data() || {};
    return res.json({ success: true, codeSet: Boolean(d.hash && d.salt), max: TEST_TOKENS_MAX });
  });

  app.post("/api/founder/test-tokens/set-code", async (req, res) => {
    const uid = await testTokensGate(req, res); if (!uid) return;
    const code = String(req.body?.code || "");
    if (code.length < 10 || code.length > 100 || !/[A-Za-z]/.test(code) || !/[0-9]/.test(code)) {
      return res.status(400).json({ success: false, error: "Le code doit faire au moins 10 caractères avec des lettres et des chiffres." });
    }
    const d: any = (await TEST_TOKENS_REF().get()).data() || {};
    if (d.hash) {
      const bad = await checkTestCode(String(req.body?.oldCode || ""));
      if (bad) return res.status(403).json({ success: false, error: bad });
    }
    const salt = crypto.randomBytes(16).toString("hex");
    await TEST_TOKENS_REF().set({ salt, hash: hashTestCode(code, salt), fails: 0, lockedUntil: 0, updatedAt: new Date().toISOString(), updatedBy: uid });
    await deps.getAdminDb()!.collection("adminAuditLogs").add({ action: "TEST_TOKENS_CODE_SET", performedByUid: uid, timestamp: new Date().toISOString() });
    return res.json({ success: true });
  });

  app.post("/api/founder/test-tokens/credit", async (req, res) => {
    try {
      const uid = await testTokensGate(req, res); if (!uid) return;
      const amount = Math.floor(Number(req.body?.amount));
      if (!(amount >= 1 && amount <= TEST_TOKENS_MAX)) return res.status(400).json({ success: false, error: `Montant invalide (1 à ${TEST_TOKENS_MAX.toLocaleString("fr-FR")}).` });
      const bad = await checkTestCode(String(req.body?.code || ""));
      if (bad) return res.status(403).json({ success: false, error: bad });
      const nowIso = new Date().toISOString();
      // REGISTRE SÉPARÉ : les jetons de test vont dans tokenWallet/test, jamais dans le solde réel (main/current).
      const testRef = deps.getAdminDb()!.collection("users").doc(uid).collection("tokenWallet").doc("test");
      const ledgerRef = deps.getAdminDb()!.collection("tokenLedger").doc();
      const auditRef = deps.getAdminDb()!.collection("adminAuditLogs").doc();
      let newBalance = 0;
      await deps.getAdminDb()!.runTransaction(async (tx) => {
        const t = await tx.get(testRef);
        const before = Math.floor(Number(t.exists ? t.data()?.balance : 0) || 0);
        if (exceedsBalanceCap(before + amount)) throw new Error("TEST_TOKENS_REFUSED");
        newBalance = before + amount;
        tx.set(testRef, { balance: newBalance, testOnly: true, updatedAt: nowIso, updatedBy: uid }, { merge: true });
        tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "founder_test_credit", amount, reason: "Jetons de test (Fondateur)", balanceAfter: newBalance, register: "test", testOnly: true, performedBy: uid, createdAt: nowIso });
        tx.set(auditRef, { id: auditRef.id, action: "FOUNDER_TEST_TOKENS", targetUid: uid, amount, performedByUid: uid, timestamp: nowIso });
      });
      return res.json({ success: true, amount, newBalance });
    } catch (e: any) {
      if (e?.message === "TEST_TOKENS_REFUSED") return res.status(400).json({ success: false, error: "Opération refusée par le serveur." });
      console.error("[Founder test tokens]", e);
      return res.status(500).json({ success: false, error: "Erreur lors du crédit de jetons de test." });
    }
  });

  // Remise à zéro du solde de TEST (registre séparé) : jamais le solde réel. Mêmes protections que le crédit.
  app.post("/api/founder/test-tokens/reset", async (req, res) => {
    try {
      const uid = await testTokensGate(req, res); if (!uid) return;
      const bad = await checkTestCode(String(req.body?.code || ""));
      if (bad) return res.status(403).json({ success: false, error: bad });
      const nowIso = new Date().toISOString();
      const testRef = deps.getAdminDb()!.collection("users").doc(uid).collection("tokenWallet").doc("test");
      const ledgerRef = deps.getAdminDb()!.collection("tokenLedger").doc();
      const auditRef = deps.getAdminDb()!.collection("adminAuditLogs").doc();
      let removed = 0;
      await deps.getAdminDb()!.runTransaction(async (tx) => {
        const t = await tx.get(testRef);
        removed = Math.floor(Number(t.exists ? t.data()?.balance : 0) || 0);
        tx.set(testRef, { balance: 0, testOnly: true, updatedAt: nowIso, updatedBy: uid }, { merge: true });
        if (removed > 0) {
          tx.set(ledgerRef, { id: ledgerRef.id, uid, type: "founder_test_credit", amount: -removed, reason: "Remise à zéro du solde de test", balanceAfter: 0, register: "test", testOnly: true, performedBy: uid, createdAt: nowIso });
        }
        tx.set(auditRef, { id: auditRef.id, action: "FOUNDER_TEST_TOKENS_RESET", targetUid: uid, amount: removed, performedByUid: uid, timestamp: nowIso });
      });
      return res.json({ success: true, removed, newBalance: 0 });
    } catch (e: any) {
      console.error("[Founder test tokens reset]", e);
      return res.status(500).json({ success: false, error: "Erreur lors de la remise à zéro." });
    }
  });

  app.get("/api/founder/wheel/stats", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const [g, wins] = await Promise.all([
      deps.getAdminDb().collection("wheelStats").doc("global").get(),
      deps.getAdminDb().collection("wheelWins").orderBy("createdAt", "desc").limit(20).get()
    ]);
    const d: any = g.data() || {};
    return res.json({
      success: true,
      spins: Number(d.spins || 0), tokensIn: Number(d.tokensIn || 0), tokensOut: Number(d.tokensOut || 0),
      styleWins: Number(d.styleWins || 0), freeSpins: Number(d.freeSpins || 0), byPrize: d.byPrize || {},
      recentWins: wins.docs.map(x => { const w: any = x.data(); return { label: w.label, tokens: w.tokens, createdAt: w.createdAt }; })
    });
  });
}
