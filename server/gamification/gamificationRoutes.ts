import { FieldValue } from "firebase-admin/firestore";
import type express from "express";
import { capBalance } from "../wallet/balanceCap";
import {
  MISSION_CATALOG,
  MISSION_METRIC_LABELS,
  MAX_CUSTOM_MISSIONS,
  allMissions,
  sanitizeCustomMission,
  DEFAULT_GAMIFICATION_CONFIG,
  normalizeGamificationConfig,
  effectiveMission,
  pickDailyMissions,
  metricValue,
  type GamificationConfig,
  type MetricsSnapshot,
  type MissionDef,
} from "./missions";

/**
 * XP par les votes de comptes vérifiés + missions (du jour / longues / légendaires).
 * Tout est calculé ici, côté serveur : le téléphone ne peut ni se donner de l'XP ni des jetons.
 * Interrupteur général : gamification/config.enabled (faux par défaut).
 */
export interface GamificationDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  verifyFounderAuth: (req: express.Request) => Promise<{ authorized: boolean; uid?: string; email?: string; error?: string }>;
  consumeFirestoreRateLimit?: (options: any, db?: any) => Promise<{ allowed: boolean }>;
  getXpRequiredForLevel: (level: number) => number;
  getEvolutionStageForLevel: (level: number) => string;
  /** Progression Raphaël neuve (mêmes valeurs de départ que l'action Raphaël). */
  buildFreshProgress: (uid: string) => Promise<any>;
}

const todayStr = () => new Date().toISOString().split("T")[0];

function progressRef(db: any, uid: string) {
  return db.collection("users").doc(uid).collection("raphaelProgress").doc("state");
}
function stateRef(db: any, uid: string) {
  return db.collection("users").doc(uid).collection("gamification").doc("state");
}

function freshDaily(date: string) {
  return { date, validations: 0, summaryOpen: 0, likesReceived: 0, xpGain: 0, xpLoss: 0, byVoter: {} as Record<string, number>, claimed: [] as string[] };
}

function readState(raw: any) {
  const date = todayStr();
  const s = raw || {};
  const daily = s.daily && s.daily.date === date ? { ...freshDaily(date), ...s.daily } : freshDaily(date);
  return {
    likesReceived: Number(s.likesReceived) || 0,
    validationsGiven: Number(s.validationsGiven) || 0,
    claimedLong: Array.isArray(s.claimedLong) ? (s.claimedLong as string[]) : [],
    daily,
  };
}

export async function loadGamificationConfig(db: any): Promise<GamificationConfig> {
  try {
    const snap = await db.collection("gamification").doc("config").get();
    return snap.exists ? normalizeGamificationConfig(snap.data()) : { ...DEFAULT_GAMIFICATION_CONFIG };
  } catch {
    return { ...DEFAULT_GAMIFICATION_CONFIG };
  }
}

/** Applique un gain ou une perte d'XP dans une transaction (niveau recalculé, jamais sous le niveau acquis en cas de perte). */
async function applyXp(db: any, deps: GamificationDeps, tx: any, uid: string, delta: number, progressSnap: any): Promise<void> {
  const pRef = progressRef(db, uid);
  const progress: any = progressSnap.exists ? progressSnap.data() : await deps.buildFreshProgress(uid);
  const nowIso = new Date().toISOString();
  let xp = Math.max(0, Math.round(Number(progress.xp) || 0));
  let level = Math.max(1, Math.round(Number(progress.level) || 1));
  if (delta >= 0) {
    xp += delta;
    while (xp >= deps.getXpRequiredForLevel(level + 1)) level += 1;
  } else {
    const floor = deps.getXpRequiredForLevel(level); // on ne fait jamais perdre un niveau déjà atteint
    xp = Math.max(floor, xp + delta);
  }
  tx.set(pRef, { ...progress, xp, level, evolution: deps.getEvolutionStageForLevel(level), updatedAt: nowIso }, { merge: true });
}

function snapshotMetrics(state: ReturnType<typeof readState>, progress: any): MetricsSnapshot {
  const date = todayStr();
  const ds = progress?.dailyStats && progress.dailyStats.date === date ? progress.dailyStats : {};
  return {
    validationsToday: state.daily.validations,
    conversationsToday: Number(ds.conversationCount) || 0,
    summaryOpenToday: state.daily.summaryOpen,
    safetyToday: Number(ds.safetyCount) || 0,
    likesReceivedToday: state.daily.likesReceived,
    likesReceived: state.likesReceived,
    validationsGiven: state.validationsGiven,
    usageDays: Number(progress?.conditionsProgress?.daily_checkins) || 0,
  };
}

/** Compte vérifié = e-mail vérifié OU téléphone vérifié (prouvé par le serveur). */
export function makeVerifier(deps: GamificationDeps) {
  const cache = new Map<string, { ok: boolean; at: number }>();
  return async (uid: string): Promise<boolean> => {
    const hit = cache.get(uid);
    if (hit && Date.now() - hit.at < 60 * 60 * 1000) return hit.ok;
    let ok = false;
    try {
      const auth = deps.getAdminAuth();
      if (auth) {
        const rec = await auth.getUser(uid);
        if (rec?.emailVerified === true) ok = true;
      }
    } catch { /* compte introuvable : non vérifié */ }
    if (!ok) {
      try {
        const db = deps.getAdminDb();
        const u = await db.collection("users").doc(uid).get();
        if (u.exists && u.data()?.phoneVerified === true) ok = true;
      } catch { /* non vérifié */ }
    }
    cache.set(uid, { ok, at: Date.now() });
    return ok;
  };
}

/** Distance en mètres entre deux points GPS. */
export function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Un élément voté (publication ou incident) vu par le passage automatique. */
interface VotedItem {
  key: string;
  authorId: string;
  likers: string[];
  dislikers: string[];
  credited: Record<string, string>;
  penalized: boolean;
  /** Signalements physiques : seules les confirmations faites sur place (≤ rayon) rapportent de l'XP. */
  requireOnSite?: boolean;
  /** Résultat de la vérification de position par votant (true = sur place). */
  onSite?: Record<string, boolean>;
  /** Votants dispensés de la vérification (ex. Sentinelles). */
  onSiteExempt?: string[];
  save: (credited: Record<string, string>, penalized: boolean) => Promise<void>;
}

/**
 * Passage automatique : lit les publications ET les incidents récents, repère les nouveaux likes / confirmations
 * (et dislikes / contestations) de comptes vérifiés et crédite (ou retire) de l'XP à l'auteur.
 * Chaque votant n'est compté qu'une fois par élément. Aucun XP n'est donné pour la publication ou le signalement
 * lui-même : seules les confirmations comptent.
 */
export async function runSocialXpTick(deps: GamificationDeps): Promise<{ scanned: number; credited: number; penalized: number }> {
  const db = deps.getAdminDb();
  if (!db) return { scanned: 0, credited: 0, penalized: 0 };
  const cfg = await loadGamificationConfig(db);
  if (!cfg.enabled) return { scanned: 0, credited: 0, penalized: 0 };
  const verified = makeVerifier(deps);
  let scanned = 0;
  let credited = 0;
  let penalized = 0;

  const processItem = async (item: VotedItem) => {
    scanned += 1;
    const { authorId } = item;
    if (!authorId) return;
    const credMap: Record<string, string> = { ...item.credited };
    let penalizedAlready = item.penalized;

    const newLikers: string[] = [];
    const offSite: string[] = [];
    for (const voter of item.likers) {
      if (voter === authorId || credMap[voter]) continue;
      if (item.requireOnSite && !(item.onSiteExempt || []).includes(voter)) {
        const status = item.onSite ? item.onSite[voter] : undefined;
        if (status === undefined) continue; // position pas encore reçue : on réessaiera au prochain passage
        if (status === false) { offSite.push(voter); continue; } // pas sur place : confirmation sans XP
      }
      if (await verified(voter)) newLikers.push(voter);
    }
    if (offSite.length > 0) {
      for (const voter of offSite) credMap[voter] = "X";
      try { await item.save(credMap, penalizedAlready); } catch { /* sans gravité */ }
    }

    let doPenalty = false;
    if (!penalizedAlready && item.dislikers.length >= cfg.voteXp.minContestors) {
      let n = 0;
      for (const voter of item.dislikers) {
        // Signalements physiques : une contestation ne compte que si le votant était sur place.
        if (item.requireOnSite && !(item.onSite && item.onSite[voter] === true)) continue;
        if (voter !== authorId && (await verified(voter))) n += 1;
        if (n >= cfg.voteXp.minContestors) break;
      }
      doPenalty = n >= cfg.voteXp.minContestors;
    }
    if (newLikers.length === 0 && !doPenalty) return;

    try {
      // 1) Auteur : gains (plafonnés par jour et par votant) puis perte éventuelle.
      const accepted: string[] = [];
      let gained = 0;
      let lost = 0;
      await db.runTransaction(async (tx: any) => {
        const sRef = stateRef(db, authorId);
        const [sSnap, pSnap] = await Promise.all([tx.get(sRef), tx.get(progressRef(db, authorId))]);
        const st = readState(sSnap.exists ? sSnap.data() : null);
        accepted.length = 0;
        gained = 0;
        lost = 0;
        for (const voter of newLikers) {
          const used = Number(st.daily.byVoter[voter]) || 0;
          if (used >= cfg.voteXp.perVoterPerDay) continue;
          if (st.daily.xpGain + gained + cfg.voteXp.like > cfg.voteXp.dailyGainCap) continue;
          accepted.push(voter);
          gained += cfg.voteXp.like;
          st.daily.byVoter[voter] = used + 1;
        }
        if (doPenalty && st.daily.xpLoss + cfg.voteXp.dislikePenalty <= cfg.voteXp.dailyLossCap) {
          lost = cfg.voteXp.dislikePenalty;
        }
        if (accepted.length === 0 && lost === 0) return;
        if (gained - lost !== 0) await applyXp(db, deps, tx, authorId, gained - lost, pSnap);
        tx.set(
          sRef,
          {
            likesReceived: st.likesReceived + accepted.length,
            validationsGiven: st.validationsGiven,
            claimedLong: st.claimedLong,
            daily: { ...st.daily, likesReceived: st.daily.likesReceived + accepted.length, xpGain: st.daily.xpGain + gained, xpLoss: st.daily.xpLoss + lost },
            updatedAt: new Date().toISOString(),
          }
        );
      });
      credited += accepted.length;
      if (lost > 0) penalized += 1;

      // 2) Marquer l'élément (un votant n'est jamais recompté). Les votes refusés par un plafond sont marqués aussi : pas de rattrapage.
      for (const voter of newLikers) credMap[voter] = "L";
      if (doPenalty) penalizedAlready = true;
      await item.save(credMap, penalizedAlready);

      // 3) Votants : compteur de validations données (pour les missions).
      for (const voter of accepted) {
        await db.runTransaction(async (tx: any) => {
          const vRef = stateRef(db, voter);
          const vs = await tx.get(vRef);
          const st = readState(vs.exists ? vs.data() : null);
          tx.set(
            vRef,
            { likesReceived: st.likesReceived, validationsGiven: st.validationsGiven + 1, claimedLong: st.claimedLong, daily: { ...st.daily, validations: st.daily.validations + 1 }, updatedAt: new Date().toISOString() }
          );
        });
      }
    } catch (e: any) {
      console.warn("[gamification tick]", item.key, e?.message || e);
    }
  };

  // Publications (photo / vidéo du fil) : likes et dislikes
  try {
    const snap = await db.collection("publications").orderBy("createdAt", "desc").limit(60).get();
    for (const doc of snap.docs) {
      const pub: any = doc.data();
      await processItem({
        key: `pub:${doc.id}`,
        authorId: String(pub.authorId || ""),
        likers: Array.isArray(pub.likedBy) ? pub.likedBy : [],
        dislikers: Array.isArray(pub.dislikedBy) ? pub.dislikedBy : [],
        credited: pub.gamif?.credited && typeof pub.gamif.credited === "object" ? pub.gamif.credited : {},
        penalized: pub.gamif?.penalized === true,
        save: (credited, pen) => doc.ref.set({ gamif: { credited, penalized: pen } }, { merge: true }),
      });
    }
  } catch (e: any) {
    console.warn("[gamification tick publications]", e?.message || e);
  }

  // Incidents (signalements : incendie, accident…) : confirmations et contestations.
  // Le suivi est écrit à part (gamificationVotes) pour ne jamais toucher au document de l'incident.
  try {
    const cutoff = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
    const snap = await db.collection("incidents").where("createdAt", ">=", cutoff).limit(100).get();
    for (const doc of snap.docs) {
      const inc: any = doc.data();
      // Sans aucun vote, rien à compter : on évite une lecture inutile.
      if (!(Array.isArray(inc.confirmerIds) && inc.confirmerIds.length) && !(Array.isArray(inc.sentinelConfirmerIds) && inc.sentinelConfirmerIds.length) && !(Array.isArray(inc.contesterIds) && inc.contesterIds.length)) continue;
      const trackRef = db.collection("gamificationVotes").doc(`inc_${doc.id}`);
      const track = await trackRef.get();
      const t: any = track.exists ? track.data() : {};
      const confirmers = Array.from(new Set([...(Array.isArray(inc.confirmerIds) ? inc.confirmerIds : []), ...(Array.isArray(inc.sentinelConfirmerIds) ? inc.sentinelConfirmerIds : [])]));
      await processItem({
        key: `inc:${doc.id}`,
        authorId: String(inc.authorId || ""),
        likers: confirmers,
        dislikers: Array.isArray(inc.contesterIds) ? inc.contesterIds : [],
        credited: t.credited && typeof t.credited === "object" ? t.credited : {},
        penalized: t.penalized === true,
        requireOnSite: true,
        onSite: t.onSite && typeof t.onSite === "object" ? t.onSite : {},
        onSiteExempt: Array.isArray(inc.sentinelConfirmerIds) ? inc.sentinelConfirmerIds : [],
        save: (credited, pen) => trackRef.set({ credited, penalized: pen, updatedAt: new Date().toISOString() }, { merge: true }),
      });
    }
  } catch (e: any) {
    console.warn("[gamification tick incidents]", e?.message || e);
  }

  return { scanned, credited, penalized };
}

export function registerGamificationRoutes(app: express.Express, deps: GamificationDeps) {
  async function citizen(req: express.Request, res: express.Response) {
    const authUser = (req as any)._testAuthUser || (await deps.authenticateFirebaseRequest(req));
    if (!authUser?.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return null;
    }
    const db = deps.getAdminDb();
    if (!db) {
      res.status(503).json({ success: false, error: "Base de données non disponible." });
      return null;
    }
    return { uid: String(authUser.uid), db };
  }

  async function limited(res: express.Response, scope: string, uid: string, max: number, windowMs: number): Promise<boolean> {
    if (!deps.consumeFirestoreRateLimit) return false;
    try {
      const rl = await deps.consumeFirestoreRateLimit({ scope, subject: uid, max, windowMs } as any);
      if (!rl.allowed) {
        res.status(429).json({ success: false, error: "Trop de demandes. Réessayez plus tard." });
        return true;
      }
    } catch {
      res.status(503).json({ success: false, error: "Vérification anti-abus indisponible." });
      return true;
    }
    return false;
  }

  function buildMissionList(cfg: GamificationConfig, state: ReturnType<typeof readState>, progress: any) {
    const snapshot = snapshotMetrics(state, progress);
    const toView = (m: MissionDef, claimed: boolean) => {
      const value = metricValue(snapshot, m.metric);
      return { id: m.id, kind: m.kind, title: m.title, description: m.description, target: m.target, value: Math.min(value, m.target), done: value >= m.target, claimed, xp: m.xp, tokens: m.tokens, requests: m.requests || 0 };
    };
    const daily = pickDailyMissions(state.daily.date, cfg).map(m => toView(m, state.daily.claimed.includes(m.id)));
    const rest = allMissions(cfg).filter(m => m.kind !== "daily")
      .map(m => effectiveMission(m, cfg))
      .filter((m): m is MissionDef => m !== null)
      .map(m => toView(m, state.claimedLong.includes(m.id)));
    return { daily, long: rest.filter(m => m.kind === "long"), legendary: rest.filter(m => m.kind === "legendary") };
  }

  app.get("/api/gamification/me", async (req, res) => {
    const c = await citizen(req, res);
    if (!c) return;
    try {
      const cfg = await loadGamificationConfig(c.db);
      if (!cfg.enabled) return res.json({ success: true, enabled: false });
      const [sSnap, pSnap] = await Promise.all([stateRef(c.db, c.uid).get(), progressRef(c.db, c.uid).get()]);
      const state = readState(sSnap.exists ? sSnap.data() : null);
      const progress: any = pSnap.exists ? pSnap.data() : {};
      return res.json({
        success: true,
        enabled: true,
        xp: Number(progress.xp) || 0,
        level: Number(progress.level) || 1,
        rules: { like: cfg.voteXp.like, dislikePenalty: cfg.voteXp.dislikePenalty, minContestors: cfg.voteXp.minContestors, dailyGainCap: cfg.voteXp.dailyGainCap },
        stats: { likesReceived: state.likesReceived, validationsGiven: state.validationsGiven },
        missions: buildMissionList(cfg, state, progress),
      });
    } catch (err: any) {
      console.error("[gamification/me]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/gamification/event", async (req, res) => {
    const c = await citizen(req, res);
    if (!c) return;
    if (String(req.body?.type || "") !== "summary_open") return res.status(400).json({ success: false, error: "Événement inconnu." });
    if (await limited(res, "gamif_event", c.uid, 60, 60 * 60 * 1000)) return;
    try {
      const cfg = await loadGamificationConfig(c.db);
      if (!cfg.enabled) return res.json({ success: true });
      await c.db.runTransaction(async (tx: any) => {
        const ref = stateRef(c.db, c.uid);
        const snap = await tx.get(ref);
        const st = readState(snap.exists ? snap.data() : null);
        tx.set(ref, { likesReceived: st.likesReceived, validationsGiven: st.validationsGiven, claimedLong: st.claimedLong, daily: { ...st.daily, summaryOpen: 1 }, updatedAt: new Date().toISOString() });
      });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[gamification/event]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // Position du votant au moment de confirmer un signalement : le serveur calcule la distance et ne garde que « sur place : oui/non ».
  app.post("/api/gamification/vote-location", async (req, res) => {
    const c = await citizen(req, res);
    if (!c) return;
    const incidentId = String(req.body?.incidentId || "").slice(0, 120);
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const accuracy = Number(req.body?.accuracy);
    if (!incidentId || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ success: false, error: "Données de position invalides." });
    }
    if (await limited(res, "gamif_vote_location", c.uid, 120, 60 * 60 * 1000)) return;
    try {
      const cfg = await loadGamificationConfig(c.db);
      if (!cfg.enabled) return res.json({ success: true, onSite: null });
      const incSnap = await c.db.collection("incidents").doc(incidentId).get();
      if (!incSnap.exists) return res.status(404).json({ success: false, error: "Signalement introuvable." });
      const inc: any = incSnap.data();
      const isConfirmer = (Array.isArray(inc.confirmerIds) && inc.confirmerIds.includes(c.uid)) || (Array.isArray(inc.sentinelConfirmerIds) && inc.sentinelConfirmerIds.includes(c.uid));
      const isContester = Array.isArray(inc.contesterIds) && inc.contesterIds.includes(c.uid);
      if (!isConfirmer && !isContester) return res.status(409).json({ success: false, error: "Aucun vote enregistré pour ce signalement." });
      const iLat = Number(inc.location?.lat);
      const iLng = Number(inc.location?.lng);
      if (!Number.isFinite(iLat) || !Number.isFinite(iLng)) return res.status(422).json({ success: false, error: "Ce signalement n'a pas de lieu précis." });
      const trackRef = c.db.collection("gamificationVotes").doc(`inc_${incidentId}`);
      const track = await trackRef.get();
      const t: any = track.exists ? track.data() : {};
      // Déjà compté ou déjà refusé : on ne rouvre pas le dossier.
      if (t.credited && t.credited[c.uid]) return res.json({ success: true, onSite: t.onSite ? t.onSite[c.uid] === true : null });
      const distance = distanceMeters(lat, lng, iLat, iLng);
      // Position trop imprécise (> 300 m d'erreur) : pas de preuve fiable.
      // Un vrai GPS indique toujours sa précision : sans elle (envoi forgé par un script), aucune preuve « sur place ».
      const precise = Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 300;
      const onSite = precise && distance <= cfg.voteXp.onSiteRadiusM;
      await trackRef.set({ onSite: { [c.uid]: onSite }, updatedAt: new Date().toISOString() }, { merge: true });
      // Le taux de confiance du signalement ne compte que les votes faits sur place (listes écrites par le serveur uniquement).
      try {
        const FV = FieldValue;
        const mine = isContester ? "verifiedContesterIds" : "verifiedConfirmerIds";
        const other = isContester ? "verifiedConfirmerIds" : "verifiedContesterIds";
        await incSnap.ref.update({
          onSiteRule: true,
          [mine]: onSite ? FV.arrayUnion(c.uid) : FV.arrayRemove(c.uid),
          [other]: FV.arrayRemove(c.uid),
        });
      } catch (e: any) {
        console.warn("[gamification/vote-location] verified lists", e?.message || e);
      }
      return res.json({ success: true, onSite, radius: cfg.voteXp.onSiteRadiusM });
    } catch (err: any) {
      console.error("[gamification/vote-location]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  app.post("/api/gamification/claim", async (req, res) => {
    const c = await citizen(req, res);
    if (!c) return;
    const missionId = String(req.body?.missionId || "").slice(0, 40);
    if (!missionId) return res.status(400).json({ success: false, error: "Mission manquante." });
    if (await limited(res, "gamif_claim", c.uid, 60, 60 * 60 * 1000)) return;
    try {
      const cfg = await loadGamificationConfig(c.db);
      if (!cfg.enabled) return res.status(403).json({ success: false, error: "Les missions ne sont pas encore ouvertes." });
      const verified = await makeVerifier(deps)(c.uid);
      if (!verified) return res.status(403).json({ success: false, error: "Vérifie ton e-mail ou ton téléphone pour récupérer une récompense." });
      const def = allMissions(cfg).find(m => m.id === missionId);
      const mission = def ? effectiveMission(def, cfg) : null;
      if (!def || !mission) return res.status(404).json({ success: false, error: "Mission introuvable." });
      const today = todayStr();
      if (mission.kind === "daily" && !pickDailyMissions(today, cfg).some(m => m.id === missionId)) {
        return res.status(409).json({ success: false, error: "Cette mission n'est pas celle d'aujourd'hui." });
      }

      const nowIso = new Date().toISOString();
      const outcome = await c.db.runTransaction(async (tx: any) => {
        const sRef = stateRef(c.db, c.uid);
        const cfgRef = c.db.collection("gamification").doc("config");
        const mainRef = c.db.collection("users").doc(c.uid).collection("tokenWallet").doc("main");
        const curRef = c.db.collection("users").doc(c.uid).collection("tokenWallet").doc("current");
        const quotaRef = c.db.collection("raphaelQuota").doc(c.uid);
        const [sSnap, pSnap, cfgSnap, mSnap, cuSnap, qSnap] = await Promise.all([tx.get(sRef), tx.get(progressRef(c.db, c.uid)), tx.get(cfgRef), tx.get(mainRef), tx.get(curRef), tx.get(quotaRef)]);
        const st = readState(sSnap.exists ? sSnap.data() : null);
        const progress: any = pSnap.exists ? pSnap.data() : {};
        const already = mission.kind === "daily" ? st.daily.claimed.includes(missionId) : st.claimedLong.includes(missionId);
        if (already) return { status: 409, error: "Récompense déjà récupérée." };
        const value = metricValue(snapshotMetrics(st, progress), mission.metric);
        if (value < mission.target) return { status: 409, error: "Mission pas encore terminée." };

        let tokens = mission.tokens;
        if (tokens > 0) {
          const granted = Number(cfgSnap.exists ? cfgSnap.data()?.tokensGranted : 0) || 0;
          const budget = Number(cfgSnap.exists ? cfgSnap.data()?.tokenBudget : DEFAULT_GAMIFICATION_CONFIG.tokenBudget) || 0;
          if (granted + tokens > budget) {
            tokens = 0; // budget épuisé : l'XP est versée, pas les jetons
          } else {
            const bal = Math.floor(Number(mSnap.exists ? mSnap.data()?.balance : cuSnap.exists ? cuSnap.data()?.balance : 0)) || 0;
            const nb = capBalance(bal + tokens);
            tx.set(mainRef, { balance: nb, updatedAt: nowIso }, { merge: true });
            tx.set(curRef, { balance: nb, updatedAt: nowIso }, { merge: true });
            const lref = c.db.collection("tokenLedger").doc();
            tx.set(lref, { id: lref.id, uid: c.uid, type: "mission_reward", amount: tokens, balanceAfter: nb, note: `Mission : ${mission.title}`, createdAt: nowIso });
            tx.set(cfgRef, { tokensGranted: granted + tokens }, { merge: true });
          }
        }
        const requests = Math.max(0, Math.round(mission.requests || 0));
        if (requests > 0) {
          const prevBonus = qSnap.exists ? Math.max(0, Number(qSnap.data()?.bonus) || 0) : 0;
          tx.set(quotaRef, { bonus: prevBonus + requests, updatedAt: nowIso }, { merge: true });
        }
        if (mission.xp > 0) await applyXp(c.db, deps, tx, c.uid, mission.xp, pSnap);
        const nextDaily = mission.kind === "daily" ? { ...st.daily, claimed: [...st.daily.claimed, missionId] } : st.daily;
        tx.set(
          sRef,
          { likesReceived: st.likesReceived, validationsGiven: st.validationsGiven, claimedLong: mission.kind === "daily" ? st.claimedLong : [...st.claimedLong, missionId], daily: nextDaily, updatedAt: nowIso }
        );
        return { status: 200, xp: mission.xp, tokens, requests };
      });
      if (outcome.status !== 200) return res.status(outcome.status).json({ success: false, error: outcome.error });
      return res.json({ success: true, xp: outcome.xp, tokens: outcome.tokens, requests: outcome.requests });
    } catch (err: any) {
      console.error("[gamification/claim]", err?.message || err);
      return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
  });

  // ---- Fondateur : réglages ----
  async function founderOnly(req: express.Request, res: express.Response) {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) {
      res.status(403).json({ success: false, error: auth.error || "Accès réservé au Fondateur." });
      return null;
    }
    const db = deps.getAdminDb();
    if (!db) {
      res.status(503).json({ success: false, error: "Base de données non disponible." });
      return null;
    }
    return { db };
  }

  app.get("/api/admin/gamification/config", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    const cfg = await loadGamificationConfig(f.db);
    return res.json({
      success: true,
      config: cfg,
      catalog: allMissions(cfg).map(m => ({ id: m.id, kind: m.kind, title: m.title, xp: m.xp, tokens: m.tokens, requests: m.requests || 0, target: m.target, custom: m.id.startsWith("c_") })),
      metrics: MISSION_METRIC_LABELS,
    });
  });

  // Ajouter ou supprimer une mission personnalisée
  app.post("/api/admin/gamification/missions", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const cfg = await loadGamificationConfig(f.db);
      const action = String(req.body?.action || "");
      let custom = [...cfg.customMissions];
      if (action === "add") {
        if (custom.length >= MAX_CUSTOM_MISSIONS) return res.status(409).json({ success: false, error: `Maximum ${MAX_CUSTOM_MISSIONS} missions personnalisées.` });
        const id = `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const mission = sanitizeCustomMission(req.body?.mission, id);
        if (!mission) return res.status(400).json({ success: false, error: "Mission incomplète : titre (3 lettres min.), type et mesure cohérents." });
        custom.push(mission);
      } else if (action === "delete") {
        const id = String(req.body?.id || "");
        if (!custom.some(m => m.id === id)) return res.status(404).json({ success: false, error: "Mission introuvable." });
        custom = custom.filter(m => m.id !== id);
      } else {
        return res.status(400).json({ success: false, error: "Action inconnue." });
      }
      await f.db.collection("gamification").doc("config").set({ customMissions: custom, updatedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true });
    } catch (err: any) {
      console.error("[admin/gamification/missions]", err?.message || err);
      return res.status(500).json({ success: false, error: "Enregistrement impossible." });
    }
  });

  app.post("/api/admin/gamification/config", async (req, res) => {
    const f = await founderOnly(req, res);
    if (!f) return;
    try {
      const current = await loadGamificationConfig(f.db);
      const merged = normalizeGamificationConfig({
        ...current,
        ...req.body,
        voteXp: { ...current.voteXp, ...(req.body?.voteXp || {}) },
        missionOverrides: (() => {
          const out: Record<string, any> = { ...current.missionOverrides };
          const patch = req.body?.missionOverrides && typeof req.body.missionOverrides === "object" ? req.body.missionOverrides : {};
          for (const id of Object.keys(patch)) out[id] = { ...(out[id] || {}), ...patch[id] };
          return out;
        })(),
        tokensGranted: current.tokensGranted, // jamais modifiable à la main
        customMissions: current.customMissions, // modifiées seulement par le formulaire dédié
      });
      await f.db.collection("gamification").doc("config").set({ ...merged, updatedAt: new Date().toISOString() }, { merge: true });
      return res.json({ success: true, config: merged });
    } catch (err: any) {
      console.error("[admin/gamification/config]", err?.message || err);
      return res.status(500).json({ success: false, error: "Enregistrement impossible." });
    }
  });
}
