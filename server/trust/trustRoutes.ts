import type express from "express";

// ============================================================================
// SCORE DE CONFIANCE CITOYEN — MESURE SEULEMENT (userTrust/{uid})
// ============================================================================
export interface UserTrustRecord {
  score: number;
  updatedAt: string;
  confirmedCount: number;
  contestedCount: number;
  falseCount: number;
  /** Nombre de signalements pris en compte sur la fenêtre (pour la part confirmée). */
  reportsCount?: number;
  dailyReferenceScore?: number;
  dailyReferenceDate?: string;
}


const TRUST_BASE_SCORE = 50;
const TRUST_MIN_SCORE = 0;
const TRUST_MAX_SCORE = 100;
const TRUST_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const TRUST_CONFIRMED_BONUS = 3;
const TRUST_MIN_DISTINCT_CONFIRMERS = 2;
const TRUST_PHOTO_UNCONTESTED_24H_BONUS = 1;
const TRUST_PHOTO_UNCONTESTED_DELAY_MS = 24 * 60 * 60 * 1000;
const TRUST_CONTESTED_PENALTY = 5;
const TRUST_MIN_DISTINCT_CONTESTERS = 3;
const TRUST_FALSE_REPORT_PENALTY = 15;
const TRUST_DAILY_MAX_DELTA = 10;
const TRUST_RECALC_INTERVAL_MS = 60 * 60 * 1000;
const TRUST_RECALC_MAX_AUTHORS_PER_PASS = 200;

export function registerTrustRoutes(app: express.Application, deps: any) {
  const { FOUNDER_UID, authenticateFirebaseRequest, getFounderUids, consumeFirestoreRateLimit, isBackgroundJobsDisabled } = deps;
const inMemoryTrustIncidents = new Map<string, Record<string, any>>();
const inMemoryUserTrustStore = new Map<string, UserTrustRecord>();

function resetInMemoryUserTrustStore(): void {
  inMemoryTrustIncidents.clear();
  inMemoryUserTrustStore.clear();
  lastUserTrustRecalcIso = null;
  isUserTrustRecalcRunning = false;
}

function seedInMemoryTrustIncident(incident: Record<string, any>): void {
  const id = String(incident.id || `inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  inMemoryTrustIncidents.set(id, { ...incident, id });
}

function seedInMemoryUserTrustRecord(uid: string, record: UserTrustRecord): void {
  inMemoryUserTrustStore.set(uid, { ...record });
}

function getInMemoryUserTrustRecord(uid: string): UserTrustRecord | null {
  return inMemoryUserTrustStore.get(uid) || null;
}

function getInMemoryTrustIncident(id: string): Record<string, any> | null {
  return inMemoryTrustIncidents.get(id) || null;
}

/**
 * Recalcule le score de confiance citoyen DEPUIS ZÉRO à partir des signalements
 * des 90 derniers jours de cet auteur (`uid`).
 * - Base : 50 (`TRUST_BASE_SCORE`)
 * - +3 par signalement confirmé par au moins 2 autres citoyens distincts (ou validé par un Sentinelle/fondateur)
 * - +1 par signalement avec photo non contesté après 24 h
 * - -5 par signalement contesté par au moins 3 citoyens distincts
 * - -15 par signalement marqué faux par le fondateur
 * - Un auteur ne peut jamais confirmer ses propres signalements (ses votes sont ignorés)
 * - Score borné entre 0 et 100
 * - Variation maximale de ±10 points par jour par rapport à la valeur de la veille
 */
async function computeUserTrust(
  uid: string,
  options?: {
    db?: any;
    nowMs?: number;
    incidents?: Array<Record<string, any>>;
    previousRecord?: UserTrustRecord | null;
    persist?: boolean;
  }
): Promise<UserTrustRecord> {
  const cleanUid = String(uid || "").trim();
  const nowMs = typeof options?.nowMs === "number" ? options.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const todayDateKey = nowIso.slice(0, 10); // YYYY-MM-DD (UTC)
  const windowStartMs = nowMs - TRUST_WINDOW_MS;
  const targetDb = options?.db !== undefined ? options.db : deps.getAdminDb();
  const shouldPersist = options?.persist !== false;

  // 1. Récupération des signalements de l'auteur
  let authorIncidents: Array<Record<string, any>> = [];
  if (Array.isArray(options?.incidents)) {
    authorIncidents = options!.incidents.filter((inc) => inc && inc.authorId === cleanUid);
  } else if (inMemoryTrustIncidents.size > 0 || process.env.VITEST) {
    for (const inc of inMemoryTrustIncidents.values()) {
      if (inc && inc.authorId === cleanUid) {
        authorIncidents.push(inc);
      }
    }
    if (authorIncidents.length === 0 && targetDb && !process.env.VITEST) {
      const snap = await targetDb.collection("incidents").where("authorId", "==", cleanUid).get();
      authorIncidents = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    }
  } else if (targetDb) {
    const snap = await targetDb.collection("incidents").where("authorId", "==", cleanUid).get();
    authorIncidents = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
  }

  // 2. Calcul DEPUIS ZÉRO sur la fenêtre glissante des 90 derniers jours
  let rawScore = TRUST_BASE_SCORE;
  let confirmedCount = 0;
  let contestedCount = 0;
  let falseCount = 0;
  let reportsCount = 0;

  for (const inc of authorIncidents) {
    if (!inc) continue;
    const createdAtRaw = inc.createdAt;
    const createdAtMs =
      typeof createdAtRaw === "number"
        ? createdAtRaw
        : typeof createdAtRaw === "string"
        ? Date.parse(createdAtRaw)
        : NaN;

    if (!Number.isFinite(createdAtMs) || createdAtMs < windowStartMs || createdAtMs > nowMs) {
      continue;
    }

    // Votes des AUTRES citoyens distincts (un auteur ne peut jamais confirmer ses propres signalements)
    reportsCount += 1;

    // Règle « sur place » (activée par le serveur sur le signalement) : seuls les votes vérifiés comptent.
    const onSiteRuleOn = inc.onSiteRule === true;
    const verifiedConfirmSet = new Set<string>(Array.isArray(inc.verifiedConfirmerIds) ? inc.verifiedConfirmerIds : []);
    const verifiedContestSet = new Set<string>(Array.isArray(inc.verifiedContesterIds) ? inc.verifiedContesterIds : []);
    const sentinelOkSet = new Set<string>(Array.isArray(inc.sentinelConfirmerIds) ? inc.sentinelConfirmerIds : []);
    const rawConfirmersAll: string[] = Array.isArray(inc.confirmerIds) ? inc.confirmerIds : [];
    const rawConfirmers: string[] = onSiteRuleOn
      ? rawConfirmersAll.filter((id) => verifiedConfirmSet.has(id) || sentinelOkSet.has(id) || id === FOUNDER_UID)
      : rawConfirmersAll;
    const distinctOtherConfirmers = new Set(
      rawConfirmers
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    const rawSentinelConfirmers: string[] = Array.isArray(inc.sentinelConfirmerIds)
      ? inc.sentinelConfirmerIds
      : [];
    const distinctOtherSentinelConfirmers = new Set(
      rawSentinelConfirmers
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    const rawContestersAll: string[] = Array.isArray(inc.contesterIds) ? inc.contesterIds : [];
    const rawContesters: string[] = onSiteRuleOn ? rawContestersAll.filter((id) => verifiedContestSet.has(id)) : rawContestersAll;
    const distinctOtherContesters = new Set(
      rawContesters
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== cleanUid)
    );

    // Signalement marqué faux par le fondateur : UNIQUEMENT via founderVerdict === 'FALSE' écrit côté serveur (Admin SDK)
    const isMarkedFalseByFounder = inc.founderVerdict === "FALSE";

    // Signalement validé par un Sentinelle ou le fondateur (hors auto-vote)
    // Ne se base QUE sur des confirmerIds distincts (≥ 2 autres citoyens) ou sentinelConfirmerIds, jamais sur confidenceStatus seul
    const isValidatedBySentinelOrFounder = Boolean(
      !isMarkedFalseByFounder &&
      (
        distinctOtherSentinelConfirmers.size >= 1 ||
        distinctOtherConfirmers.has(FOUNDER_UID)
      )
    );

    // +3 par signalement confirmé par au moins 2 autres citoyens distincts (ou validé par Sentinelle/fondateur)
    const isConfirmed =
      !isMarkedFalseByFounder &&
      (distinctOtherConfirmers.size >= TRUST_MIN_DISTINCT_CONFIRMERS ||
        isValidatedBySentinelOrFounder);

    if (isConfirmed) {
      confirmedCount += 1;
      rawScore += TRUST_CONFIRMED_BONUS;
    }

    // +1 par signalement avec photo non contesté après 24 h
    const hasPhoto = Boolean(
      (typeof inc.mediaUrl === "string" &&
        inc.mediaUrl.trim().length > 0 &&
        inc.mediaType !== "VIDEO" &&
        inc.mediaType !== "TEXT") ||
      (Array.isArray(inc.media) &&
        inc.media.some(
          (m: any) =>
            m &&
            (m.type === "PHOTO" || !m.type) &&
            typeof m.url === "string" &&
            m.url.trim().length > 0
        )) ||
      (Array.isArray(inc.photos) && inc.photos.length > 0) ||
      inc.hasPhoto === true
    );
    const isAtLeast24hOld = nowMs - createdAtMs >= TRUST_PHOTO_UNCONTESTED_DELAY_MS;
    const isUncontested = distinctOtherContesters.size === 0 && !isMarkedFalseByFounder;

    if (hasPhoto && isAtLeast24hOld && isUncontested) {
      rawScore += TRUST_PHOTO_UNCONTESTED_24H_BONUS;
    }

    // -5 par signalement contesté par au moins 3 citoyens distincts
    if (distinctOtherContesters.size >= TRUST_MIN_DISTINCT_CONTESTERS) {
      contestedCount += 1;
      rawScore -= TRUST_CONTESTED_PENALTY;
    }

    // -15 par signalement marqué faux par le fondateur
    if (isMarkedFalseByFounder) {
      falseCount += 1;
      rawScore -= TRUST_FALSE_REPORT_PENALTY;
    }
  }

  // 3. Bornage entre 0 et 100
  const boundedRawScore = Math.max(TRUST_MIN_SCORE, Math.min(TRUST_MAX_SCORE, rawScore));

  // 4. Lecture de la valeur de la veille pour limiter la variation à ±10 points par jour
  let existingRecord: UserTrustRecord | null = null;
  if (options?.previousRecord !== undefined) {
    existingRecord = options.previousRecord;
  } else if (inMemoryUserTrustStore.has(cleanUid)) {
    existingRecord = inMemoryUserTrustStore.get(cleanUid) || null;
  } else if (targetDb && !process.env.VITEST) {
    try {
      const trustSnap = await targetDb.collection("userTrust").doc(cleanUid).get();
      if (trustSnap && trustSnap.exists) {
        existingRecord = trustSnap.data() as UserTrustRecord;
      }
    } catch (readErr) {
      console.warn(`[UserTrust] Impossible de lire userTrust/${cleanUid}:`, readErr);
    }
  }

  let finalScore = boundedRawScore;
  let dailyReferenceScore = boundedRawScore;
  const dailyReferenceDate = todayDateKey;

  if (existingRecord && typeof existingRecord.score === "number") {
    const existingUpdatedDay = typeof existingRecord.updatedAt === "string"
      ? existingRecord.updatedAt.slice(0, 10)
      : "";
    const existingRefDate = existingRecord.dailyReferenceDate || existingUpdatedDay;

    // Si on est le même jour qu'un recalcul précédent ayant déjà fixé la référence de la veille, on garde cette référence ;
    // sinon, le score précédent devient la valeur de la veille.
    const previousDayValue =
      existingRefDate === todayDateKey && typeof existingRecord.dailyReferenceScore === "number"
        ? existingRecord.dailyReferenceScore
        : existingRecord.score;

    dailyReferenceScore = previousDayValue;
    const minToday = Math.max(TRUST_MIN_SCORE, previousDayValue - TRUST_DAILY_MAX_DELTA);
    const maxToday = Math.min(TRUST_MAX_SCORE, previousDayValue + TRUST_DAILY_MAX_DELTA);
    finalScore = Math.max(minToday, Math.min(maxToday, boundedRawScore));
  }

  const resultRecord: UserTrustRecord = {
    score: finalScore,
    updatedAt: nowIso,
    confirmedCount,
    contestedCount,
    falseCount,
    reportsCount
  };

  // 5. Persistance dans userTrust/{uid}
  if (shouldPersist) {
    const docPayload = {
      ...resultRecord,
      dailyReferenceScore,
      dailyReferenceDate
    };
    inMemoryUserTrustStore.set(cleanUid, docPayload);

    if (targetDb && !process.env.VITEST) {
      await targetDb.collection("userTrust").doc(cleanUid).set(docPayload, { merge: true });
    } else if (options?.db) {
      await options.db.collection("userTrust").doc(cleanUid).set(docPayload, { merge: true });
    }
  }

  return resultRecord;
}

// Tâche périodique (toutes les heures, setInterval, une seule instance à la fois)
let isUserTrustRecalcRunning = false;
let lastUserTrustRecalcIso: string | null = null;

async function runUserTrustPeriodicRecalculation(options?: {
  db?: any;
  nowMs?: number;
}): Promise<{ processedAuthors: number; skipped: boolean }> {
  if (isUserTrustRecalcRunning) {
    console.log("[UserTrust Cron] Ignoré : une instance du recalcul est déjà en cours.");
    return { processedAuthors: 0, skipped: true };
  }

  const targetDb = options?.db !== undefined ? options.db : deps.getAdminDb();
  if (!targetDb && inMemoryTrustIncidents.size === 0) {
    return { processedAuthors: 0, skipped: true };
  }

  isUserTrustRecalcRunning = true;
  const passStartMs = typeof options?.nowMs === "number" ? options.nowMs : Date.now();
  const passStartIso = new Date(passStartMs).toISOString();
  const sinceIso =
    lastUserTrustRecalcIso || new Date(passStartMs - TRUST_WINDOW_MS).toISOString();

  try {
    const authorUids = new Set<string>();

    if (inMemoryTrustIncidents.size > 0 && (!options?.db && process.env.VITEST)) {
      for (const inc of inMemoryTrustIncidents.values()) {
        if (!inc || typeof inc.authorId !== "string" || !inc.authorId.trim()) continue;
        const createdIso = String(inc.createdAt || "");
        const updatedIso = String(inc.updatedAt || inc.createdAt || "");
        if (createdIso >= sinceIso || updatedIso >= sinceIso) {
          authorUids.add(inc.authorId.trim());
          if (authorUids.size >= TRUST_RECALC_MAX_AUTHORS_PER_PASS) break;
        }
      }
    } else if (targetDb) {
      const [createdSnap, updatedSnap] = await Promise.all([
        targetDb
          .collection("incidents")
          .where("createdAt", ">=", sinceIso)
          .limit(TRUST_RECALC_MAX_AUTHORS_PER_PASS * 2)
          .get()
          .catch(() => ({ docs: [] })),
        targetDb
          .collection("incidents")
          .where("updatedAt", ">=", sinceIso)
          .limit(TRUST_RECALC_MAX_AUTHORS_PER_PASS * 2)
          .get()
          .catch(() => ({ docs: [] }))
      ]);

      for (const d of [...(createdSnap.docs || []), ...(updatedSnap.docs || [])]) {
        const data = typeof d.data === "function" ? d.data() : d;
        const authorId = typeof data?.authorId === "string" ? data.authorId.trim() : "";
        if (authorId && authorId !== "usr_me") {
          authorUids.add(authorId);
          if (authorUids.size >= TRUST_RECALC_MAX_AUTHORS_PER_PASS) break;
        }
      }
    }

    const authorsToProcess = Array.from(authorUids).slice(0, TRUST_RECALC_MAX_AUTHORS_PER_PASS);
    let processedCount = 0;

    for (const authorUid of authorsToProcess) {
      try {
        await computeUserTrust(authorUid, {
          db: options?.db,
          nowMs: passStartMs,
          persist: true
        });
        processedCount += 1;
      } catch (authorErr: any) {
        console.error(
          `[UserTrust Cron] Erreur recalcul pour l'auteur ${authorUid} :`,
          authorErr?.message || authorErr
        );
      }
    }

    lastUserTrustRecalcIso = passStartIso;
    return { processedAuthors: processedCount, skipped: false };
  } catch (err: any) {
    console.error("[UserTrust Cron] Erreur globale lors du passage périodique :", err?.message || err);
    return { processedAuthors: 0, skipped: false };
  } finally {
    isUserTrustRecalcRunning = false;
  }
}

if (!isBackgroundJobsDisabled && !process.env.VITEST) {
  setInterval(() => {
    runUserTrustPeriodicRecalculation().catch((err) => {
      console.error("[UserTrust Cron] Erreur non interceptée :", err?.message || err);
    });
  }, TRUST_RECALC_INTERVAL_MS);
}

// Route 1 : GET /api/trust/me (authentifié, retourne son propre score)
async function handleGetMyTrust(req: express.Request, res: express.Response) {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    const uid = authUser.uid;
    let record: UserTrustRecord | null = null;

    if (inMemoryUserTrustStore.has(uid)) {
      record = inMemoryUserTrustStore.get(uid) || null;
    } else if (deps.getAdminDb() && !process.env.VITEST) {
      const snap = await deps.getAdminDb().collection("userTrust").doc(uid).get();
      if (snap.exists) {
        record = snap.data() as UserTrustRecord;
      }
    }

    if (!record || typeof record.score !== "number") {
      res.json({
        exists: false,
        score: null,
        updatedAt: null,
        confirmedCount: 0,
        contestedCount: 0,
        falseCount: 0
      });
      return;
    }

    res.json({
      exists: true,
      score: record.score,
      updatedAt: record.updatedAt,
      confirmedCount: record.confirmedCount ?? 0,
      contestedCount: record.contestedCount ?? 0,
      falseCount: record.falseCount ?? 0,
      reportsCount: typeof record.reportsCount === "number" ? record.reportsCount : null
    });
  } catch (err: any) {
    console.error("[GET /api/trust/me Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors de la lecture du score de fiabilité." });
  }
}

app.get("/api/trust/me", handleGetMyTrust);

// Route publique (connecté) : indicateurs de confiance affichables sur le profil public d'un auteur.
// Ne renvoie que des chiffres agrégés : indice de fiabilité /100 et part de signalements confirmés.
app.get("/api/trust/public/:uid", async (req, res) => {
  try {
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser?.uid) return res.status(401).json({ error: "Authentification requise." });
    const targetUid = String(req.params?.uid || "").trim().slice(0, 128);
    if (!targetUid) return res.status(400).json({ error: "Identifiant requis." });
    // Le Fondateur est affiché à 99 sur les deux indicateurs.
    if (targetUid === FOUNDER_UID) {
      return res.json({ exists: true, founder: true, reliability: 99, communityPct: 99, confirmedCount: null, contestedCount: null, reportsCount: null });
    }
    if (!deps.getAdminDb()) return res.json({ exists: false });
    try {
      const rl = await consumeFirestoreRateLimit({ scope: "trust_public", subject: authUser.uid, max: 120, windowMs: 60 * 60 * 1000 } as any);
      if (!rl.allowed) return res.status(429).json({ error: "Trop de demandes." });
    } catch { /* anti-abus indisponible : on continue sans bloquer la lecture */ }
    const snap = await deps.getAdminDb().collection("userTrust").doc(targetUid).get();
    if (!snap.exists) return res.json({ exists: false });
    const r = snap.data() as UserTrustRecord;
    const reports = typeof r.reportsCount === "number" ? r.reportsCount : null;
    const confirmed = r.confirmedCount ?? 0;
    const communityPct = reports && reports > 0 ? Math.max(0, Math.min(100, Math.round((confirmed / reports) * 100))) : null;
    return res.json({
      exists: typeof r.score === "number",
      founder: false,
      reliability: typeof r.score === "number" ? r.score : null,
      communityPct,
      confirmedCount: confirmed,
      contestedCount: r.contestedCount ?? 0,
      reportsCount: reports
    });
  } catch (err: any) {
    console.error("[GET /api/trust/public Error]:", err?.message || err);
    return res.status(500).json({ error: "Erreur serveur." });
  }
});

// Route 2 : GET /api/admin/trust/:uid (réservé au fondateur)
async function handleGetAdminUserTrust(req: express.Request, res: express.Response) {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    let isFounder = Boolean(authUser.supremeFounder === true || authUser.uid === FOUNDER_UID);
    if (!isFounder && !process.env.VITEST) {
      const founderUids = await getFounderUids(authUser);
      isFounder = founderUids.has(authUser.uid);
    }

    if (!isFounder) {
      res.status(403).json({ error: "Accès réservé au fondateur." });
      return;
    }

    const targetUid = String(req.params?.uid || "").trim();
    if (!targetUid) {
      res.status(400).json({ error: "Identifiant utilisateur (uid) requis." });
      return;
    }

    let record: UserTrustRecord | null = null;
    if (inMemoryUserTrustStore.has(targetUid)) {
      record = inMemoryUserTrustStore.get(targetUid) || null;
    } else if (deps.getAdminDb() && !process.env.VITEST) {
      const snap = await deps.getAdminDb().collection("userTrust").doc(targetUid).get();
      if (snap.exists) {
        record = snap.data() as UserTrustRecord;
      }
    }

    if (!record || typeof record.score !== "number") {
      res.json({
        exists: false,
        uid: targetUid,
        score: null,
        updatedAt: null,
        confirmedCount: 0,
        contestedCount: 0,
        falseCount: 0
      });
      return;
    }

    res.json({
      exists: true,
      uid: targetUid,
      score: record.score,
      updatedAt: record.updatedAt,
      confirmedCount: record.confirmedCount ?? 0,
      contestedCount: record.contestedCount ?? 0,
      falseCount: record.falseCount ?? 0
    });
  } catch (err: any) {
    console.error("[GET /api/admin/trust/:uid Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors de la lecture du score de fiabilité utilisateur." });
  }
}

app.get("/api/admin/trust/:uid", handleGetAdminUserTrust);

// Route 3 : POST /api/admin/incidents/:id/mark-false (réservé au fondateur)
async function handleMarkIncidentFalse(req: express.Request, res: express.Response): Promise<void> {
  try {
    const authUser =
      (req as any).trustTestAuthUser !== undefined
        ? (req as any).trustTestAuthUser
        : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ error: "Authentification requise." });
      return;
    }

    let isFounder = Boolean(authUser.supremeFounder === true || authUser.uid === FOUNDER_UID);
    if (!isFounder && !process.env.VITEST) {
      const founderUids = await getFounderUids(authUser);
      isFounder = founderUids.has(authUser.uid);
    }

    if (!isFounder) {
      res.status(403).json({ error: "Accès réservé au fondateur." });
      return;
    }

    const incidentId = String(req.params?.id || "").trim();
    if (!incidentId) {
      res.status(400).json({ error: "Identifiant du signalement (id) requis." });
      return;
    }

    const nowIso = new Date().toISOString();
    let authorId: string | null = null;
    let found = false;

    // Mise à jour Firestore Admin SDK si disponible
    if (deps.getAdminDb() && !process.env.VITEST) {
      const incRef = deps.getAdminDb().collection("incidents").doc(incidentId);
      const incSnap = await incRef.get();
      if (!incSnap.exists) {
        res.status(404).json({ error: "Signalement introuvable." });
        return;
      }
      found = true;
      const data = incSnap.data() || {};
      authorId = typeof data.authorId === "string" ? data.authorId : null;
      await incRef.update({
        founderVerdict: "FALSE",
        founderVerdictAt: nowIso,
        status: "REJECTED",
        confidenceStatus: "rejete",
        updatedAt: nowIso
      });
    }

    // Mise à jour in-memory pour les tests ou environnement de dev
    if (inMemoryTrustIncidents.has(incidentId)) {
      found = true;
      const inc = inMemoryTrustIncidents.get(incidentId)!;
      authorId = inc.authorId || authorId;
      inMemoryTrustIncidents.set(incidentId, {
        ...inc,
        founderVerdict: "FALSE",
        founderVerdictAt: nowIso,
        status: "REJECTED",
        confidenceStatus: "rejete",
        updatedAt: nowIso
      });
    }

    if (!found && process.env.VITEST && !deps.getAdminDb()) {
      res.status(404).json({ error: "Signalement introuvable." });
      return;
    }

    // Recalcul du score de confiance de l'auteur
    let updatedTrustRecord: UserTrustRecord | null = null;
    if (authorId) {
      try {
        updatedTrustRecord = await computeUserTrust(authorId, { persist: true });
      } catch (trustErr) {
        console.warn(`[handleMarkIncidentFalse] Erreur recalcul score de confiance auteur ${authorId}:`, trustErr);
      }
    }

    res.json({
      success: true,
      incidentId,
      founderVerdict: "FALSE",
      founderVerdictAt: nowIso,
      authorId,
      newAuthorTrustScore: updatedTrustRecord?.score ?? null
    });
  } catch (err: any) {
    console.error("[POST /api/admin/incidents/:id/mark-false Error]:", err?.message || err);
    res.status(500).json({ error: "Erreur lors du marquage du signalement comme faux." });
  }
}

app.post("/api/admin/incidents/:id/mark-false", handleMarkIncidentFalse);


  return { resetInMemoryUserTrustStore, seedInMemoryTrustIncident, seedInMemoryUserTrustRecord, getInMemoryUserTrustRecord, getInMemoryTrustIncident, computeUserTrust, runUserTrustPeriodicRecalculation, handleGetMyTrust, handleGetAdminUserTrust, handleMarkIncidentFalse };
}
