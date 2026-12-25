import type { Express } from "express";
import crypto from "crypto";
import { capBalance } from "../wallet/balanceCap";

/**
 * Parrainage : code, statut, utilisation d'un code, bonus piloté par le Fondateur et attribution des jetons.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 */
export interface ReferralDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  gateReferral: (req: any, res: any) => Promise<boolean>;
  cleanText: (v: any, max: number) => string;
  randomCode: (len: number) => string;
  isBackgroundJobsDisabled: boolean;
}

export function registerReferralRoutes(app: Express, deps: ReferralDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const gateReferral = (...a: any[]): any => (deps.gateReferral as any)(...a);
  const cleanText = (v: any, max: number): string => deps.cleanText(v, max);
  const randomCode = (len: number): string => deps.randomCode(len);
  const isBackgroundJobsDisabled = deps.isBackgroundJobsDisabled;

  // --- Parrainage ---
  app.post("/api/referral/my-code", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateReferral(req, res))) return;
      const ownerRef = deps.getAdminDb().collection("referralOwners").doc(authUser.uid);
      const ownerSnap = await ownerRef.get();
      let code = ownerSnap.exists ? String(ownerSnap.data()?.code || "") : "";
      if (!code) {
        for (let i = 0; i < 5 && !code; i++) {
          const candidate = `AFRI-${randomCode(6)}`;
          const codeRef = deps.getAdminDb().collection("referralCodes").doc(candidate);
          const ok = await deps.getAdminDb().runTransaction(async (tx) => {
            const s = await tx.get(codeRef);
            if (s.exists) return false;
            tx.set(codeRef, { ownerUid: authUser.uid, count: 0, createdAt: new Date().toISOString() });
            tx.set(ownerRef, { code: candidate, createdAt: new Date().toISOString() });
            return true;
          });
          if (ok) code = candidate;
        }
      }
      if (!code) return res.status(500).json({ success: false, error: "Code indisponible." });
      const codeSnap = await deps.getAdminDb().collection("referralCodes").doc(code).get();
      const rewardCfg = await readReferralSettings().catch(() => ({ tokensReferrer: 0, tokensReferee: 0 }));
      return res.status(200).json({ success: true, code, count: Number(codeSnap.data()?.count || 0), reward: rewardCfg });
    } catch (err: any) {
      console.error("[Referral my-code]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Statut du parrainage du citoyen : a-t-il déjà saisi un code ? (sert à afficher la question « as-tu un code ? » une seule fois)
  app.get("/api/referral/status", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateReferral(req, res))) return;
      const [red, settings] = await Promise.all([
        deps.getAdminDb().collection("referralRedemptions").doc(authUser.uid).get(),
        readReferralSettings().catch(() => null)
      ]);
      return res.status(200).json({
        success: true,
        redeemed: red.exists,
        welcomeTokens: settings && settings.autoRewards ? settings.tokensReferee : 0,
        referrerTokens: settings && settings.autoRewards ? settings.tokensReferrer : 0
      });
    } catch (err: any) {
      console.error("[Referral status]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/referral/redeem", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      if (!(await gateReferral(req, res))) return;
      const code = cleanText(req.body?.code, 20).toUpperCase();
      if (!/^AFRI-[A-Z0-9]{6}$/.test(code)) return res.status(400).json({ success: false, error: "Code invalide." });
      const codeRef = deps.getAdminDb().collection("referralCodes").doc(code);
      const redemptionRef = deps.getAdminDb().collection("referralRedemptions").doc(authUser.uid);
      // Le parrainage est réservé aux NOUVEAUX comptes (créés il y a moins de 7 jours).
      const REFERRAL_NEW_ACCOUNT_DAYS = 7;
      const authRecord = deps.getAdminAuth() ? await deps.getAdminAuth().getUser(authUser.uid).catch(() => null) : null;
      const createdMs = authRecord?.metadata?.creationTime ? Date.parse(authRecord.metadata.creationTime) : NaN;
      if (Number.isFinite(createdMs) && Date.now() - createdMs > REFERRAL_NEW_ACCOUNT_DAYS * 24 * 3600 * 1000) {
        return res.status(403).json({ success: false, error: "Le code de parrainage est réservé aux nouveaux comptes (créés depuis moins de 7 jours).", code: "NOT_NEW_ACCOUNT" });
      }
      // Anti-abus : adresses e-mail jetables refusées, et plafond d'utilisations de codes par connexion (IP) et par jour.
      const REFERRAL_DISPOSABLE_DOMAINS = new Set(["mailinator.com", "guerrillamail.com", "guerrillamail.net", "10minutemail.com", "10minutemail.net", "tempmail.com", "temp-mail.org", "temp-mail.io", "yopmail.com", "yopmail.fr", "throwawaymail.com", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com", "maildrop.cc", "fakeinbox.com", "mailnesia.com", "mintemail.com", "tempr.email", "emailondeck.com", "moakt.com", "mohmal.com", "burnermail.io", "spamgourmet.com", "tempinbox.com", "mytemp.email", "discard.email", "inboxkitten.com", "tmpmail.org", "tmpmail.net", "fakemail.net", "luxusmail.org", "mail.tm", "emailfake.com", "crazymailing.com"]);
      const emailDomain = String(authRecord?.email || authUser.email || "").toLowerCase().split("@")[1] || "";
      if (emailDomain && REFERRAL_DISPOSABLE_DOMAINS.has(emailDomain)) {
        return res.status(403).json({ success: false, error: "Les adresses e-mail temporaires ne sont pas acceptées pour le parrainage.", code: "DISPOSABLE_EMAIL" });
      }
      const REFERRAL_MAX_PER_IP_PER_DAY = 5;
      const ipHash = crypto.createHash("sha256").update(`afrisos-referral:${req.ip || "unknown"}`).digest("hex").slice(0, 32);
      try {
        const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const sameIp = await deps.getAdminDb().collection("referralRedemptions").where("ipHash", "==", ipHash).limit(25).get();
        const recent = sameIp.docs.filter((d) => String(d.data()?.redeemedAt || "") >= sinceIso).length;
        if (recent >= REFERRAL_MAX_PER_IP_PER_DAY) {
          return res.status(429).json({ success: false, error: "Trop d'utilisations de codes depuis cette connexion aujourd'hui. Réessaie demain.", code: "REFERRAL_IP_LIMIT" });
        }
      } catch (e) {
        console.warn("[Referral] contrôle IP indisponible", (e as any)?.message || e);
      }
      const result = await deps.getAdminDb().runTransaction(async (tx) => {
        const [codeSnap, redSnap] = await Promise.all([tx.get(codeRef), tx.get(redemptionRef)]);
        if (!codeSnap.exists) return "INVALID";
        if (redSnap.exists) return "ALREADY";
        if (codeSnap.data()?.ownerUid === authUser.uid) return "SELF";
        // Anti-échange : si le parrain a lui-même utilisé un code de CE compte, on refuse.
        const ownerRed = await tx.get(deps.getAdminDb()!.collection("referralRedemptions").doc(String(codeSnap.data()?.ownerUid)));
        if (ownerRed.exists && ownerRed.data()?.referrerUid === authUser.uid) return "RECIPROCAL";
        tx.set(redemptionRef, {
          referrerUid: codeSnap.data()?.ownerUid,
          code,
          redeemedAt: new Date().toISOString(),
          ipHash,
          rewardStatus: "PENDING"
        });
        tx.update(codeRef, { count: Number(codeSnap.data()?.count || 0) + 1 });
        return "OK";
      });
      if (result === "INVALID") return res.status(404).json({ success: false, error: "Ce code n'existe pas." });
      if (result === "ALREADY") return res.status(409).json({ success: false, error: "Tu as déjà utilisé un code de parrainage." });
      if (result === "RECIPROCAL") return res.status(409).json({ success: false, error: "Échange de codes refusé : ce compte t'a déjà utilisé comme parrain." });
      if (result === "SELF") return res.status(400).json({ success: false, error: "Tu ne peux pas utiliser ton propre code." });
      const granted = await processReferralRewards(authUser.uid);
      return res.status(200).json({ success: true, welcomeTokens: granted.welcomeTokens });
    } catch (err: any) {
      console.error("[Referral redeem]", err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // --- Parrainage : bonus piloté par le Fondateur (jetons, accordés après validation) ---
  const REFERRAL_SETTINGS_REF = () => deps.getAdminDb()!.collection("systemSettings").doc("referralRewards");
  const readReferralSettings = async () => {
    const snap = await REFERRAL_SETTINGS_REF().get();
    const d: any = snap.exists ? snap.data() : {};
    const clamp = (n: any, fallback: number) => (n === undefined || n === null ? fallback : Math.max(0, Math.min(1000, Math.floor(Number(n) || 0))));
    return {
      // Valeurs logiques par défaut tant que le Fondateur n'a rien réglé (le module reste masqué par défaut).
      tokensReferrer: clamp(d.tokensReferrer, 50),
      tokensReferee: clamp(d.tokensReferee, 50),
      autoRewards: d.autoRewards === undefined ? true : d.autoRewards === true,
      maxRewardedPerReferrer: Math.max(1, Math.min(1000, Math.floor(Number(d.maxRewardedPerReferrer ?? 20)) || 20))
    };
  };

  // Module parrainage réellement actif en ce moment ? (utilisé par les récompenses automatiques, hors requête citoyen)
  const isReferralModuleActiveNow = async (): Promise<boolean> => {
    if (!deps.getAdminDb()) return false;
    try {
      const [solo, comm, parent] = await Promise.all([
        deps.getAdminDb().collection("systemModules").doc("referral_share").get(),
        deps.getAdminDb().collection("systemModules").doc("referral").get(),
        deps.getAdminDb().collection("systemModules").doc("community_trust").get()
      ]);
      const on = (s: any) => s.exists && String(s.data()?.status || "").toUpperCase() === "ACTIVE" && s.data()?.isCitizenVisible !== false;
      return on(solo) || (on(comm) && on(parent));
    } catch { return false; }
  };

  // Crédite des jetons au sein d'une transaction (lectures d'abord, puis écritures).
  const applyReferralGrantsTx = async (tx: FirebaseFirestore.Transaction, grants: Array<{ uid: string; tokens: number; role: string }>, nowIso: string) => {
    const reads = await Promise.all(grants.map(async (g) => {
      const m = deps.getAdminDb()!.collection("users").doc(g.uid).collection("tokenWallet").doc("main");
      const c = deps.getAdminDb()!.collection("users").doc(g.uid).collection("tokenWallet").doc("current");
      const [ms, cs] = (await Promise.all([tx.get(m), tx.get(c)])) as unknown as [FirebaseFirestore.DocumentSnapshot, FirebaseFirestore.DocumentSnapshot];
      const bal = ms.exists ? Number(ms.data()?.balance ?? 0) : (cs.exists ? Number(cs.data()?.balance ?? 0) : 0);
      return { g, m, c, bal: Math.floor(Number.isFinite(bal) ? bal : 0) };
    }));
    for (const x of reads) {
      const nb = capBalance(x.bal + x.g.tokens);
      tx.set(x.m, { balance: nb, updatedAt: nowIso }, { merge: true });
      tx.set(x.c, { balance: nb, updatedAt: nowIso }, { merge: true });
      const lref = deps.getAdminDb()!.collection("tokenLedger").doc();
      tx.set(lref, { id: lref.id, uid: x.g.uid, type: "referral_reward", amount: x.g.tokens, balanceAfter: nb, note: `Parrainage (${x.g.role})`, createdAt: nowIso });
    }
  };

  // Cadeau de bienvenue du filleul (une seule fois, idempotent)
  const grantReferralWelcome = async (refereeUid: string, tokens: number): Promise<"OK" | "DONE" | "MISSING"> => {
    const redRef = deps.getAdminDb()!.collection("referralRedemptions").doc(refereeUid);
    const nowIso = new Date().toISOString();
    return deps.getAdminDb()!.runTransaction(async (tx) => {
      const redSnap = await tx.get(redRef);
      if (!redSnap.exists) return "MISSING";
      if ((redSnap.data() as any)?.refereeWelcomeGranted) return "DONE";
      await applyReferralGrantsTx(tx, [{ uid: refereeUid, tokens, role: "filleul — bienvenue" }], nowIso);
      tx.update(redRef, { refereeWelcomeGranted: true, refereeWelcomeTokens: tokens, refereeWelcomeAt: nowIso });
      return "OK";
    });
  };

  // Récompense du parrain quand le filleul est actif (une seule fois, idempotent)
  const grantReferrerReward = async (refereeUid: string, tokens: number): Promise<"OK" | "DONE" | "MISSING"> => {
    const redRef = deps.getAdminDb()!.collection("referralRedemptions").doc(refereeUid);
    const nowIso = new Date().toISOString();
    return deps.getAdminDb()!.runTransaction(async (tx) => {
      const redSnap = await tx.get(redRef);
      if (!redSnap.exists) return "MISSING";
      const red: any = redSnap.data();
      if (red.rewardStatus !== "PENDING") return "DONE";
      if (tokens > 0) await applyReferralGrantsTx(tx, [{ uid: String(red.referrerUid), tokens, role: "parrain" }], nowIso);
      tx.update(redRef, { rewardStatus: "GRANTED", rewardedAt: nowIso, rewardedBy: "AUTO", rewardTokens: { referrer: tokens, referee: Number(red.refereeWelcomeTokens || 0) } });
      return "OK";
    });
  };

  // Balayage : bienvenue (email vérifié) puis récompense du parrain (filleul actif, plafond par parrain).
  // Retourne les jetons de bienvenue accordés au filleul ciblé (pour l'afficher tout de suite).
  let referralPermDeniedUntil = 0; // pause de 30 min après un refus de droits, puis nouvel essai
  const processReferralRewards = async (onlyRefereeUid?: string): Promise<{ welcomeTokens: number }> => {
    const out = { welcomeTokens: 0 };
    if (!deps.getAdminDb()) return out;
    if (!onlyRefereeUid && Date.now() < referralPermDeniedUntil) return out;
    try {
      const settings = await readReferralSettings();
      if (!settings.autoRewards) return out;
      if (!(await isReferralModuleActiveNow())) return out;
      let docs: FirebaseFirestore.QueryDocumentSnapshot[] | FirebaseFirestore.DocumentSnapshot[] = [];
      if (onlyRefereeUid) {
        const one = await deps.getAdminDb().collection("referralRedemptions").doc(onlyRefereeUid).get();
        docs = one.exists ? [one] : [];
      } else {
        docs = (await deps.getAdminDb().collection("referralRedemptions").where("rewardStatus", "==", "PENDING").limit(200).get()).docs;
      }
      for (const d of docs as any[]) {
        const refereeUid = d.id;
        const red: any = d.data();
        if (red?.rewardStatus !== "PENDING") continue;
        const authRec = deps.getAdminAuth() ? await deps.getAdminAuth().getUser(refereeUid).catch(() => null) : null;
        if (!authRec?.emailVerified) continue; // anti faux comptes : email vérifié obligatoire
        if (!red.refereeWelcomeGranted && settings.tokensReferee > 0) {
          const w = await grantReferralWelcome(refereeUid, settings.tokensReferee);
          if (w === "OK" && refereeUid === onlyRefereeUid) out.welcomeTokens = settings.tokensReferee;
        }
        const [pubs, incs] = await Promise.all([
          deps.getAdminDb().collection("publications").where("authorId", "==", refereeUid).limit(1).get().catch(() => null),
          deps.getAdminDb().collection("incidents").where("authorId", "==", refereeUid).limit(1).get().catch(() => null)
        ]);
        const hasAction = Boolean((pubs && !pubs.empty) || (incs && !incs.empty));
        if (!hasAction) continue; // le parrain est récompensé seulement quand le filleul est vraiment actif
        const sameRef = await deps.getAdminDb().collection("referralRedemptions").where("referrerUid", "==", String(red.referrerUid)).limit(1000).get().catch(() => null);
        const grantedCount = sameRef ? sameRef.docs.filter((x) => (x.data() as any).rewardStatus === "GRANTED").length : 0;
        if (grantedCount >= settings.maxRewardedPerReferrer) {
          await deps.getAdminDb().collection("referralRedemptions").doc(refereeUid).update({ rewardStatus: "CAPPED", cappedAt: new Date().toISOString() }).catch(() => {});
          continue;
        }
        await grantReferrerReward(refereeUid, settings.tokensReferrer);
      }
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      if (e?.code === 7 || msg.includes("PERMISSION_DENIED")) {
        {
          console.warn("[Referral auto-rewards] Ignoré : Firebase Admin sans droits d'accès (FIREBASE_SERVICE_ACCOUNT manquant ou insuffisant). Nouvel essai dans 30 min.");
          referralPermDeniedUntil = Date.now() + 30 * 60_000;
        }
      } else {
        console.error("[Referral auto-rewards]", e);
      }
    }
    return out;
  };
  if (!isBackgroundJobsDisabled) {
    setInterval(() => { void processReferralRewards(); }, 10 * 60 * 1000);
  }

  app.get("/api/founder/referral/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    return res.json({ success: true, ...(await readReferralSettings()) });
  });

  app.post("/api/founder/referral/settings", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const clamp = (n: any) => Math.max(0, Math.min(1000, Math.floor(Number(n) || 0)));
    const current = await readReferralSettings();
    const tokensReferrer = clamp(req.body?.tokensReferrer);
    const tokensReferee = clamp(req.body?.tokensReferee);
    const autoRewards = req.body?.autoRewards === undefined ? current.autoRewards : req.body.autoRewards === true;
    const maxRewardedPerReferrer = req.body?.maxRewardedPerReferrer === undefined
      ? current.maxRewardedPerReferrer
      : Math.max(1, Math.min(1000, Math.floor(Number(req.body.maxRewardedPerReferrer)) || 20));
    await REFERRAL_SETTINGS_REF().set({ tokensReferrer, tokensReferee, autoRewards, maxRewardedPerReferrer, updatedAt: new Date().toISOString(), updatedBy: f.email || "" }, { merge: true });
    return res.json({ success: true, tokensReferrer, tokensReferee, autoRewards, maxRewardedPerReferrer });
  });

  app.get("/api/founder/referral/pending", async (req, res) => {
    try {
      const f = await verifyFounderAuth(req);
      if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const snap = await deps.getAdminDb().collection("referralRedemptions").where("rewardStatus", "==", "PENDING").limit(30).get();
      const items = await Promise.all(snap.docs.map(async (d) => {
        const r: any = d.data();
        const refereeUid = d.id;
        const [refereeDoc, referrerDoc, authRec, pubs, incs] = await Promise.all([
          deps.getAdminDb()!.collection("users").doc(refereeUid).get().catch(() => null),
          deps.getAdminDb()!.collection("users").doc(String(r.referrerUid || "x")).get().catch(() => null),
          deps.getAdminAuth() ? deps.getAdminAuth().getUser(refereeUid).catch(() => null) : Promise.resolve(null),
          deps.getAdminDb()!.collection("publications").where("authorId", "==", refereeUid).limit(1).get().catch(() => null),
          deps.getAdminDb()!.collection("incidents").where("authorId", "==", refereeUid).limit(1).get().catch(() => null)
        ]);
        const nameOf = (x: any) => { const u: any = x && x.exists ? x.data() : {}; return String(u.fullName || u.displayName || u.name || u.pseudo || "Sans nom").slice(0, 60); };
        const emailVerified = Boolean(authRec?.emailVerified);
        const hasAction = Boolean((pubs && !pubs.empty) || (incs && !incs.empty));
        return {
          refereeUid,
          refereeName: nameOf(refereeDoc),
          referrerUid: r.referrerUid || "",
          referrerName: nameOf(referrerDoc),
          code: r.code || "",
          redeemedAt: r.redeemedAt || null,
          emailVerified,
          hasAction,
          eligible: emailVerified && hasAction
        };
      }));
      return res.json({ success: true, settings: await readReferralSettings(), items });
    } catch (e: any) {
      console.error("[Referral pending]", e);
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  app.post("/api/founder/referral/reward", async (req, res) => {
    try {
      const f = await verifyFounderAuth(req);
      if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const refereeUid = cleanText(req.body?.refereeUid, 128);
      if (!refereeUid) return res.status(400).json({ success: false, error: "Filleul manquant." });
      const settings = await readReferralSettings();
      if (settings.tokensReferrer + settings.tokensReferee <= 0) {
        return res.status(400).json({ success: false, error: "Définis d'abord le bonus (jetons) avant d'accorder une récompense." });
      }
      const redRef = deps.getAdminDb().collection("referralRedemptions").doc(refereeUid);
      const authRec = deps.getAdminAuth() ? await deps.getAdminAuth().getUser(refereeUid).catch(() => null) : null;
      const [pubs, incs] = await Promise.all([
        deps.getAdminDb().collection("publications").where("authorId", "==", refereeUid).limit(1).get().catch(() => null),
        deps.getAdminDb().collection("incidents").where("authorId", "==", refereeUid).limit(1).get().catch(() => null)
      ]);
      const hasAction = Boolean((pubs && !pubs.empty) || (incs && !incs.empty));
      if (!authRec?.emailVerified || !hasAction) {
        return res.status(400).json({ success: false, error: "Conditions non remplies : email vérifié et une première action du filleul sont requis." });
      }
      const nowIso = new Date().toISOString();
      const out = await deps.getAdminDb().runTransaction(async (tx) => {
        const redSnap = await tx.get(redRef);
        if (!redSnap.exists) return "MISSING";
        const red: any = redSnap.data();
        if (red.rewardStatus !== "PENDING") return "DONE";
        const grants: Array<{ uid: string; tokens: number; role: string }> = [
          { uid: String(red.referrerUid), tokens: settings.tokensReferrer, role: "parrain" },
          { uid: refereeUid, tokens: red.refereeWelcomeGranted ? 0 : settings.tokensReferee, role: "filleul" }
        ].filter(g => g.uid && g.tokens > 0);
        const reads = await Promise.all(grants.map(async (g) => {
          const m = deps.getAdminDb()!.collection("users").doc(g.uid).collection("tokenWallet").doc("main");
          const c = deps.getAdminDb()!.collection("users").doc(g.uid).collection("tokenWallet").doc("current");
          const [ms, cs] = await Promise.all([tx.get(m), tx.get(c)]);
          const bal = ms.exists ? Number(ms.data()?.balance ?? 0) : (cs.exists ? Number(cs.data()?.balance ?? 0) : 0);
          return { g, m, c, bal: Math.floor(Number.isFinite(bal) ? bal : 0) };
        }));
        for (const x of reads) {
          const nb = capBalance(x.bal + x.g.tokens);
          tx.set(x.m, { balance: nb, updatedAt: nowIso }, { merge: true });
          tx.set(x.c, { balance: nb, updatedAt: nowIso }, { merge: true });
          const lref = deps.getAdminDb()!.collection("tokenLedger").doc();
          tx.set(lref, { id: lref.id, uid: x.g.uid, type: "referral_reward", amount: x.g.tokens, balanceAfter: nb, note: `Parrainage (${x.g.role})`, createdAt: nowIso });
        }
        tx.update(redRef, { rewardStatus: "GRANTED", rewardedAt: nowIso, rewardedBy: f.email || "", rewardTokens: { referrer: settings.tokensReferrer, referee: settings.tokensReferee } });
        return "OK";
      });
      if (out === "MISSING") return res.status(404).json({ success: false, error: "Parrainage introuvable." });
      if (out === "DONE") return res.status(409).json({ success: false, error: "Récompense déjà accordée." });
      return res.json({ success: true });
    } catch (e: any) {
      console.error("[Referral reward]", e);
      return res.status(500).json({ success: false, error: "Erreur lors de l'attribution." });
    }
  });
}
