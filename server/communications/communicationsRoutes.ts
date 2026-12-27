import type { Express } from "express";
import { capBalance } from "../wallet/balanceCap";

/**
 * Communications (annonces « Communication & Alertes »), invitation Sentinelle et campagnes de récompense automatiques.
 * Déplacé tel quel depuis server.ts (aucun changement de comportement).
 * Retourne runCampaignTick, appelé toutes les 5 minutes au démarrage du serveur (resté dans server.ts).
 */
export interface CommunicationsDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  verifyFounderAuth: (req: any) => Promise<any>;
  cleanText: (v: any, max: number) => string;
}

export function registerCommunicationsRoutes(app: Express, deps: CommunicationsDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const verifyFounderAuth = (...a: any[]): any => (deps.verifyFounderAuth as any)(...a);
  const cleanText = (v: any, max: number): string => deps.cleanText(v, max);

  // =====================================================================
  // COMMUNICATIONS (annonces dans « Communication & Alertes ») + CAMPAGNES AUTOMATIQUES
  // =====================================================================
  const moduleActiveCache = new Map<string, { on: boolean; at: number }>();
  const isModuleStatusActive = async (moduleId: string): Promise<boolean> => {
    const hit = moduleActiveCache.get(moduleId);
    if (hit && Date.now() - hit.at < 60_000) return hit.on;
    let on = false;
    try {
      if (deps.getAdminDb()) {
        const d = await deps.getAdminDb().collection("systemModules").doc(moduleId).get();
        on = d.exists && String(d.data()?.status || "").toUpperCase() === "ACTIVE";
      }
    } catch { on = false; }
    moduleActiveCache.set(moduleId, { on, at: Date.now() });
    return on;
  };

  const COMM_CATEGORIES = ["alert", "news", "service", "safety"];
  const publishCommunication = async (input: { title: string; message: string; category?: string; publishAt?: string; campaignId?: string; uid?: string }) => {
    const nowIso = new Date().toISOString();
    const doc = {
      category: COMM_CATEGORIES.includes(String(input.category)) ? input.category : "news",
      title: cleanText(input.title, 120),
      message: cleanText(input.message, 1000),
      publishAt: input.publishAt || nowIso,
      createdAt: nowIso,
      ...(input.campaignId ? { campaignId: input.campaignId } : {})
    };
    const col = input.uid
      ? deps.getAdminDb()!.collection("users").doc(input.uid).collection("communications")
      : deps.getAdminDb()!.collection("communications");
    const ref = await col.add(doc);
    commCache.at = 0;
    return ref.id;
  };

  const commCache: { at: number; items: any[] } = { at: 0, items: [] };
  const loadGlobalComms = async () => {
    if (Date.now() - commCache.at < 30_000) return commCache.items;
    const snap = await deps.getAdminDb()!.collection("communications").where("publishAt", "<=", new Date().toISOString()).orderBy("publishAt", "desc").limit(30).get();
    commCache.items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any), personal: false }));
    commCache.at = Date.now();
    return commCache.items;
  };

  app.get("/api/communications", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const [global, personalSnap, stateSnap] = await Promise.all([
        loadGlobalComms(),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("communications").orderBy("publishAt", "desc").limit(15).get().catch(() => null),
        deps.getAdminDb().collection("users").doc(authUser.uid).collection("communicationState").doc("main").get().catch(() => null)
      ]);
      const personal = personalSnap ? personalSnap.docs.map(d => ({ id: d.id, ...(d.data() as any), personal: true })) : [];
      const items = [...global, ...personal].sort((a: any, b: any) => String(b.publishAt).localeCompare(String(a.publishAt))).slice(0, 40);
      const lastSeenAt: string = (stateSnap && stateSnap.exists && stateSnap.data()?.lastSeenAt) || new Date(Date.now() - 7 * 86400000).toISOString();
      const unread = items.filter((i: any) => String(i.publishAt) > lastSeenAt).length;
      return res.json({ success: true, items, unread, lastSeenAt });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  app.post("/api/communications/seen", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      await deps.getAdminDb().collection("users").doc(authUser.uid).collection("communicationState").doc("main").set({ lastSeenAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur d'enregistrement." });
    }
  });

  // ---------------------------------------------------------------------
  // INVITATION SENTINELLE : envoyée une seule fois, quand la moitié des conditions est remplie
  // (au moins 2 sur 4, dont l'activité : signalements OU confirmations). Notification rare et ciblée.
  // Seuils : config/sentinelEligibility (réglés par le Fondateur), sinon valeurs strictes par défaut.
  // ---------------------------------------------------------------------
  const SENTINEL_INVITE_DEFAULTS = { minReports: 30, minConfirmed: 25, minTrustScore: 85, minAccountAgeDays: 90 };
  const sentinelInviteRef = (uid: string) => deps.getAdminDb()!.collection("users").doc(uid).collection("communicationState").doc("sentinelInvite");

  app.get("/api/sentinel/invitation", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const snap = await sentinelInviteRef(authUser.uid).get();
      const status = snap.exists ? String(snap.data()?.status || "none") : "none";
      return res.json({ success: true, status });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  app.post("/api/sentinel/invitation/check", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const uid = authUser.uid;
      const stateSnap = await sentinelInviteRef(uid).get();
      if (stateSnap.exists) return res.json({ success: true, created: false, status: String(stateSnap.data()?.status || "invited") });
      // On n'invite que si le module Sentinelles est réellement ouvert : jamais d'invitation à une page « bientôt »
      if (!(await isModuleStatusActive("sentinel"))) return res.json({ success: true, created: false, status: "none", reason: "module_closed" });
      const userSnap = await deps.getAdminDb().collection("users").doc(uid).get();
      const u: any = userSnap.exists ? userSnap.data() : {};
      if (u.role === "SENTINEL" || u.role === "SENIOR_SENTINEL" || u.isOfficialNeighborhoodSentinelle || ["APPROVED", "ACTIVE", "PENDING"].includes(String(u.sentinelStatus || ""))) {
        return res.json({ success: true, created: false, status: "none", reason: "already_sentinel" });
      }
      let cfg = { ...SENTINEL_INVITE_DEFAULTS };
      try {
        const c = await deps.getAdminDb().collection("config").doc("sentinelEligibility").get();
        const d: any = c.exists ? c.data() : {};
        for (const k of Object.keys(cfg) as Array<keyof typeof cfg>) if (typeof d[k] === "number" && d[k] > 0) cfg[k] = d[k];
      } catch { /* valeurs par défaut */ }
      // Données de confiance : uniquement côté serveur
      let trust = 0;
      try { const t = await deps.getAdminDb().collection("userTrust").doc(uid).get(); if (t.exists && typeof t.data()?.score === "number") trust = t.data()!.score; } catch { /* 0 */ }
      let reports = 0, confirmed = 0;
      try {
        const inc = await deps.getAdminDb().collection("incidents").where("authorId", "==", uid).select("confidenceStatus", "confirmerIds").limit(500).get();
        inc.docs.forEach((d: any) => {
          const st = d.get("confidenceStatus");
          if (st === "rejete" || st === "peu_fiable") return;
          reports++;
          const ids = d.get("confirmerIds");
          if (Array.isArray(ids)) confirmed += ids.filter((x: any) => x !== uid).length;
        });
      } catch { /* 0 */ }
      let ageDays = 0;
      try {
        const rec = deps.getAdminAuth() ? await deps.getAdminAuth().getUser(uid) : null;
        const t = rec?.metadata?.creationTime ? Date.parse(rec.metadata.creationTime) : NaN;
        if (Number.isFinite(t)) ageDays = Math.floor((Date.now() - t) / 86400000);
      } catch { /* 0 */ }
      const reportsMet = reports >= cfg.minReports, confirmedMet = confirmed >= cfg.minConfirmed;
      const metCount = [reportsMet, confirmedMet, trust >= cfg.minTrustScore, ageDays >= cfg.minAccountAgeDays].filter(Boolean).length;
      if (metCount < 2 || !(reportsMet || confirmedMet)) return res.json({ success: true, created: false, status: "none", reason: "not_yet" });
      const nowIso = new Date().toISOString();
      await deps.getAdminDb().collection("users").doc(uid).collection("communications").doc("sentinel_invite").set({
        category: "service",
        kind: "sentinel_invite",
        title: "Invitation : devenir Sentinelle AfriSOS",
        message: "Tes signalements et ta fiabilité ont été remarqués. Une Sentinelle est un membre de confiance qui aide à vérifier les signalements de son quartier et à relayer l'information utile. Cela demande de la régularité et de la rigueur. Tu es libre d'accepter ou de refuser.",
        publishAt: nowIso,
        createdAt: nowIso
      }, { merge: true });
      await deps.getAdminDb().collection("users").doc(uid).collection("notifications").doc("sentinel_invite").set({
        id: "sentinel_invite", title: "Une invitation t'attend", message: "Ouvre « Communication & Alertes » pour la lire.",
        type: "activity", severity: "faible", iconName: "ShieldCheck", read: false, createdAt: nowIso,
        metadata: { view: "communications", kind: "sentinel_invite" }
      }, { merge: true });
      await sentinelInviteRef(uid).set({ status: "invited", invitedAt: nowIso }, { merge: true });
      commCache.at = 0;
      return res.json({ success: true, created: true, status: "invited" });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur d'évaluation." });
    }
  });

  app.post("/api/sentinel/invitation/respond", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
      const answer = String(req.body?.answer || "");
      if (answer !== "accept" && answer !== "decline") return res.status(400).json({ success: false, error: "Réponse invalide." });
      const ref = sentinelInviteRef(authUser.uid);
      const snap = await ref.get();
      if (!snap.exists || String(snap.data()?.status) !== "invited") return res.status(409).json({ success: false, error: "Aucune invitation en attente." });
      const status = answer === "accept" ? "accepted" : "declined";
      await ref.set({ status, respondedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true, status });
    } catch {
      return res.status(500).json({ success: false, error: "Erreur d'enregistrement." });
    }
  });

  app.get("/api/founder/communications", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await deps.getAdminDb().collection("communications").orderBy("publishAt", "desc").limit(20).get();
    return res.json({ success: true, items: snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) });
  });

  app.post("/api/founder/communications", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const title = cleanText(req.body?.title, 120);
    const message = cleanText(req.body?.message, 1000);
    if (!title || !message) return res.status(400).json({ success: false, error: "Titre et message requis." });
    let publishAt: string | undefined;
    if (req.body?.publishAt) {
      const t = Date.parse(String(req.body.publishAt));
      if (!Number.isFinite(t)) return res.status(400).json({ success: false, error: "Date invalide." });
      publishAt = new Date(t).toISOString();
    }
    const id = await publishCommunication({ title, message, category: req.body?.category, publishAt });
    return res.json({ success: true, id });
  });

  app.delete("/api/founder/communications/:id", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    await deps.getAdminDb().collection("communications").doc(cleanText(req.params.id, 128)).delete();
    commCache.at = 0;
    return res.json({ success: true });
  });

  // ---------------- Campagnes de récompense (automatiques) ----------------
  const sanitizeCampaign = (b: any) => {
    const name = cleanText(b?.name, 80);
    const description = cleanText(b?.description, 400);
    const startMs = Date.parse(String(b?.startsAt));
    const endMs = Date.parse(String(b?.endsAt));
    if (!name) return { error: "Donne un nom à la campagne." };
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return { error: "Dates invalides : la fin doit suivre le début." };
    const tiersIn = Array.isArray(b?.tiers) ? b.tiers.slice(0, 6) : [];
    const tiers = tiersIn
      .map((t: any) => ({ target: Math.floor(Number(t?.target)), tokens: Math.floor(Number(t?.tokens)) }))
      .filter((t: any) => t.target >= 1 && t.target <= 1000 && t.tokens >= 1 && t.tokens <= 1000)
      .sort((a: any, b2: any) => a.target - b2.target);
    if (tiers.length === 0) return { error: "Ajoute au moins un palier valide." };
    const tokenBudget = Math.floor(Number(b?.tokenBudget));
    if (!Number.isFinite(tokenBudget) || tokenBudget < 1 || tokenBudget > 1000000) return { error: "Le plafond de jetons doit être entre 1 et 1 000 000." };
    const preAnnounceDays = Math.max(0, Math.min(30, Math.floor(Number(b?.preAnnounceDays) || 0)));
    return { value: { name, description, startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString(), tiers, tokenBudget, preAnnounceDays } };
  };

  app.get("/api/founder/campaigns", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const snap = await deps.getAdminDb().collection("campaigns").orderBy("createdAt", "desc").limit(20).get();
    return res.json({ success: true, moduleActive: await isModuleStatusActive("campaigns"), items: snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) });
  });

  app.post("/api/founder/campaigns", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const parsed: any = sanitizeCampaign(req.body);
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const nowIso = new Date().toISOString();
    const ref = deps.getAdminDb().collection("campaigns").doc();
    await ref.set({ ...parsed.value, id: ref.id, objective: "ACTIVE_REFERRALS", status: "DRAFT", tokensGranted: 0, preAnnounced: false, startAnnounced: false, createdAt: nowIso, createdBy: f.email || "" });
    return res.json({ success: true, id: ref.id });
  });

  app.post("/api/founder/campaigns/:id/status", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const status = String(req.body?.status || "");
    if (!["DRAFT", "LAUNCHED", "PAUSED", "ENDED"].includes(status)) return res.status(400).json({ success: false, error: "Statut invalide." });
    const ref = deps.getAdminDb().collection("campaigns").doc(cleanText(req.params.id, 128));
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ success: false, error: "Campagne introuvable." });
    await ref.set({ status, updatedAt: new Date().toISOString() }, { merge: true });
    if (status === "LAUNCHED") void runCampaignTick();
    return res.json({ success: true });
  });

  app.delete("/api/founder/campaigns/:id", async (req, res) => {
    const f = await verifyFounderAuth(req);
    if (!f.authorized) return res.status(403).json({ success: false, error: "Réservé au Fondateur." });
    if (!deps.getAdminDb()) return res.status(503).json({ success: false, error: "Base de données indisponible." });
    const ref = deps.getAdminDb().collection("campaigns").doc(cleanText(req.params.id, 128));
    const snap = await ref.get();
    if (snap.exists && snap.data()?.status === "LAUNCHED") return res.status(409).json({ success: false, error: "Mets d'abord la campagne en pause." });
    if (snap.exists && Number(snap.data()?.tokensGranted || 0) > 0) return res.status(409).json({ success: false, error: "Des récompenses ont déjà été versées : termine la campagne au lieu de la supprimer." });
    await ref.delete();
    return res.json({ success: true });
  });

  const grantCampaignTier = async (cid: string, uid: string, tierIdx: number, tokens: number, campaignName: string): Promise<"OK" | "DONE" | "BUDGET"> => {
    const nowIso = new Date().toISOString();
    const rewardRef = deps.getAdminDb()!.collection("campaignRewards").doc(`${cid}_${uid}_${tierIdx}`);
    const campRef = deps.getAdminDb()!.collection("campaigns").doc(cid);
    const mainRef = deps.getAdminDb()!.collection("users").doc(uid).collection("tokenWallet").doc("main");
    const curRef = deps.getAdminDb()!.collection("users").doc(uid).collection("tokenWallet").doc("current");
    const out = await deps.getAdminDb()!.runTransaction(async (tx) => {
      const [rs, cs, ms, cus] = await Promise.all([tx.get(rewardRef), tx.get(campRef), tx.get(mainRef), tx.get(curRef)]);
      if (rs.exists) return "DONE";
      const granted = Number(cs.data()?.tokensGranted || 0);
      const budget = Number(cs.data()?.tokenBudget || 0);
      if (granted + tokens > budget) return "BUDGET";
      const bal = Math.floor(Number(ms.exists ? ms.data()?.balance : (cus.exists ? cus.data()?.balance : 0)) || 0);
      const nb = capBalance(bal + tokens);
      tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
      tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
      const lref = deps.getAdminDb()!.collection("tokenLedger").doc();
      tx.set(lref, { id: lref.id, uid, type: "campaign_reward", amount: tokens, balanceAfter: nb, note: `Campagne ${campaignName} (palier ${tierIdx + 1})`, createdAt: nowIso });
      tx.set(rewardRef, { campaignId: cid, uid, tierIdx, tokens, createdAt: nowIso });
      tx.update(campRef, { tokensGranted: granted + tokens });
      return "OK";
    });
    if (out === "OK") {
      await publishCommunication({ uid, category: "news", campaignId: cid, title: "🎉 Palier atteint !", message: `Bravo ! Tu as atteint le palier ${tierIdx + 1} de la campagne « ${campaignName} » : +${tokens} jeton(s) ajouté(s) à ta sacoche.` }).catch(() => {});
    }
    return out as any;
  };

  const processCampaignRewards = async (cid: string, c: any) => {
    const reds = await deps.getAdminDb()!.collection("referralRedemptions").where("redeemedAt", ">=", c.startsAt).limit(400).get();
    const counts = new Map<string, number>();
    let checks = 0;
    for (const d of reds.docs) {
      const r: any = d.data();
      if (!r.referrerUid) continue;
      const eligKey = `elig_${cid}`;
      let eligible = r[eligKey] === true;
      if (!eligible && checks < 40) {
        checks++;
        const [authRec, pubs, incs] = await Promise.all([
          deps.getAdminAuth() ? deps.getAdminAuth().getUser(d.id).catch(() => null) : Promise.resolve(null),
          deps.getAdminDb()!.collection("publications").where("authorId", "==", d.id).limit(1).get().catch(() => null),
          deps.getAdminDb()!.collection("incidents").where("authorId", "==", d.id).limit(1).get().catch(() => null)
        ]);
        if (authRec?.emailVerified && ((pubs && !pubs.empty) || (incs && !incs.empty))) {
          eligible = true;
          await d.ref.set({ [eligKey]: true }, { merge: true });
        }
      }
      if (eligible) counts.set(String(r.referrerUid), (counts.get(String(r.referrerUid)) || 0) + 1);
    }
    for (const [uid, n] of counts) {
      for (let i = 0; i < c.tiers.length; i++) {
        if (n >= c.tiers[i].target) {
          const out = await grantCampaignTier(cid, uid, i, c.tiers[i].tokens, c.name);
          if (out === "BUDGET") {
            await deps.getAdminDb()!.collection("campaigns").doc(cid).set({ status: "ENDED", endedReason: "BUDGET", updatedAt: new Date().toISOString() }, { merge: true });
            await publishCommunication({ campaignId: cid, category: "news", title: `Campagne « ${c.name} » terminée`, message: "Le total de récompenses prévu a été atteint. Merci à tous les participants !" }).catch(() => {});
            return;
          }
        }
      }
    }
  };

  let campaignTickRunning = false;
  const runCampaignTick = async () => {
    if (campaignTickRunning || !deps.getAdminDb()) return;
    campaignTickRunning = true;
    try {
      if (!(await isModuleStatusActive("campaigns"))) return;
      const snap = await deps.getAdminDb().collection("campaigns").where("status", "==", "LAUNCHED").limit(10).get();
      const now = Date.now();
      for (const d of snap.docs) {
        const c: any = d.data();
        const startMs = Date.parse(c.startsAt);
        const endMs = Date.parse(c.endsAt);
        const preMs = startMs - Number(c.preAnnounceDays || 0) * 86400000;
        if (now >= endMs) {
          await d.ref.set({ status: "ENDED", endedReason: "DATE", updatedAt: new Date().toISOString() }, { merge: true });
          await publishCommunication({ campaignId: d.id, category: "news", title: `Campagne « ${c.name} » terminée`, message: "Merci à tous les participants !" }).catch(() => {});
          continue;
        }
        if (!c.preAnnounced && Number(c.preAnnounceDays || 0) > 0 && now >= preMs && now < startMs) {
          await d.ref.set({ preAnnounced: true }, { merge: true });
          await publishCommunication({ campaignId: d.id, category: "news", title: `🎁 Bientôt : ${c.name}`, message: `${c.description || "Une nouvelle campagne arrive."} Début le ${new Date(startMs).toLocaleDateString("fr-FR")}. Prépare-toi à inviter tes proches !` }).catch(() => {});
        }
        if (now >= startMs) {
          if (!c.startAnnounced) {
            await d.ref.set({ startAnnounced: true, preAnnounced: true }, { merge: true });
            await publishCommunication({ campaignId: d.id, category: "news", title: `🚀 C'est parti : ${c.name}`, message: `${c.description || ""} Fin le ${new Date(endMs).toLocaleDateString("fr-FR")}. Invite tes proches depuis la page Parrainage : les récompenses arrivent automatiquement.`.trim() }).catch(() => {});
          }
          await processCampaignRewards(d.id, c);
        }
      }
    } catch (e) {
      console.error("[Campaign tick]", e);
    } finally {
      campaignTickRunning = false;
    }
  };

  app.get("/api/campaigns/current", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser?.uid) return res.status(401).json({ success: false, error: "Authentification requise." });
      if (!deps.getAdminDb() || !(await isModuleStatusActive("campaigns"))) return res.json({ success: true, campaign: null });
      const snap = await deps.getAdminDb().collection("campaigns").where("status", "==", "LAUNCHED").limit(5).get();
      const now = Date.now();
      const docSnap = snap.docs.find(d => {
        const c: any = d.data();
        return now < Date.parse(c.endsAt) && now >= Date.parse(c.startsAt) - Number(c.preAnnounceDays || 0) * 86400000;
      });
      if (!docSnap) return res.json({ success: true, campaign: null });
      const c: any = docSnap.data();
      const started = now >= Date.parse(c.startsAt);
      let myCount = 0;
      let reached: number[] = [];
      if (started) {
        const [cnt, ...rw] = await Promise.all([
          deps.getAdminDb().collection("referralRedemptions").where("referrerUid", "==", authUser.uid).where(`elig_${docSnap.id}`, "==", true).count().get().catch(() => null),
          ...c.tiers.map((_: any, i: number) => deps.getAdminDb()!.collection("campaignRewards").doc(`${docSnap.id}_${authUser.uid}_${i}`).get())
        ]);
        myCount = cnt ? cnt.data().count : 0;
        reached = rw.map((s: any, i: number) => (s.exists ? i : -1)).filter((i: number) => i >= 0);
      }
      return res.json({ success: true, campaign: { id: docSnap.id, name: c.name, description: c.description, startsAt: c.startsAt, endsAt: c.endsAt, started, tiers: c.tiers, myCount, reached } });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: "Erreur de lecture." });
    }
  });

  return { runCampaignTick };
}
