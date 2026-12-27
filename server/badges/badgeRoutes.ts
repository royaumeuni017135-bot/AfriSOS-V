import type express from "express";
import crypto from "crypto";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

export function registerBadgeRoutes(app: express.Application, deps: any) {
  const { adminAuth, authenticateFirebaseRequest, FOUNDER_UID, SERVER_ALL_BADGES, FieldValue, getGeminiClient, ThinkingLevel } = deps;
// ============================================================================
// GESTION SOUVERAINE DES BADGES CITIYENS (Attribution & Célébration serveur)
// ============================================================================

const inMemoryBadgeUsers = new Map<string, any>();

async function generateBadgeCongrats(badgeName: string, defaultMessage: string): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) return defaultMessage;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const prompt = `Génère une phrase courte et chaleureuse de félicitations (maximum 160 caractères, en français) pour un citoyen de l'application de sécurité communautaire AfriSOS qui vient de débloquer le badge "${badgeName}". Sois encourageant et sobre. Réponds uniquement avec le texte.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        abortSignal: controller.signal,
        systemInstruction: "Tu es le système de félicitations civiques de l'application citoyenne AfriSOS.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      }
    });

    clearTimeout(timeoutId);
    const text = response?.text?.trim();
    if (text && text.length > 0 && text.length <= 200) {
      return text;
    }
    return defaultMessage;
  } catch (err: any) {
    console.warn(`[Badges] Message de félicitations de secours pour ${badgeName}:`, err?.message || err);
    return defaultMessage;
  }
}

const badgesCheckRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 heure
  max: 10, // Maximum 10 vérifications de badges par heure par utilisateur
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const uid =
      (req as any).badgeTestAuthUser?.uid ||
      (req as any).trustTestAuthUser?.uid ||
      (req as any).authUser?.uid ||
      (req.headers.authorization ? crypto.createHash("md5").update(req.headers.authorization).digest("hex") : ipKeyGenerator(req.ip || ""));
    return `badges_check_${uid}`;
  },
  handler: (_req, res) => {
    res.setHeader("Retry-After", "3600");
    res.status(429).json({
      success: false,
      error: "Limite atteinte : maximum 10 vérifications de badges par heure par utilisateur.",
      retryAfterSec: 3600
    });
  }
});

async function handleCheckBadges(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST) && process.env.NODE_ENV !== "production";
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const uid = authUser.uid;
    let userData: any = null;
    let userRef: any = null;

    if (isVitest && inMemoryBadgeUsers.has(uid)) {
      userData = inMemoryBadgeUsers.get(uid);
    } else if (deps.getAdminDb()) {
      userRef = deps.getAdminDb().collection("users").doc(uid);
      const snap = await userRef.get();
      if (snap.exists) {
        userData = snap.data();
      }
    }

    if (!userData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur non trouvé." });
      return;
    }

    userData = userData || {};

    // =========================================================================
    // SÉCURISATION SOUVERAINE DES DONNÉES POUR L'ATTRIBUTION DES BADGES
    // Les champs manipulables par le client dans users/{uid} sont STRICTEMENT IGNORÉS.
    // Seuls les champs protégés par firestore.rules (points, xp, contributions, trustScore)
    // sont acceptés. Toutes les autres métriques proviennent EXCLUSIVEMENT de l'Admin SDK.
    // =========================================================================

    // 1. Points / XP (protégé par firestore.rules)
    const points = typeof userData.points === "number" ? userData.points : (typeof userData.xp === "number" ? userData.xp : 0);

    // 2. Score de confiance citoyen (protégé par firestore.rules)
    // Source de vérité : indice calculé par le serveur (userTrust/{uid}). L'ancien champ users.trustScore (10 par défaut, jamais recalculé) n'est plus lu en production.
    let trustScore = isVitest ? (typeof userData.trustScore === "number" ? userData.trustScore : 50) : 0;

    let totalReports = 0;
    let totalConfirmations = 0;
    let seniorityDays = 0;
    let publicationsCount = 0;
    let scamReportsCount = 0;
    let serviceRequestsCount = 0;
    let sharedLocationsCount = 0;
    let raphaelLevel = 1;
    let raphaelCheckins = 0;
    let founderGrantedBadgeIds: string[] = [];

    if (!isVitest) {
      // ----------------- MODE PRODUCTION (Admin SDK uniquement) -----------------

      if (deps.getAdminDb()) {
        try {
          const trustSnap = await deps.getAdminDb().collection("userTrust").doc(uid).get();
          const tv = trustSnap.exists ? trustSnap.data()?.score : null;
          if (typeof tv === "number") trustScore = tv;
        } catch (trustErr: any) {
          console.warn("[Badges] userTrust illisible, badges de confiance non évalués:", trustErr?.message || trustErr);
        }
      }

      // A. Signalements réels (incidents où authorId == uid)
      if (deps.getAdminDb()) {
        try {
          // Seuls les signalements non rejetés comptent : sans ce filtre, créer 25 faux
          // signalements suffirait à débloquer un badge « validés ». Filtrage en mémoire
          // (pas d'index composite requis), borné à 500 documents.
          const incSnap = await deps.getAdminDb().collection("incidents")
            .where("authorId", "==", uid)
            .select("confidenceStatus")
            .limit(500)
            .get();
          totalReports = incSnap.docs.filter((d: any) => {
            const st = d.get("confidenceStatus");
            return st !== "rejete" && st !== "peu_fiable";
          }).length;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count incidents:", e);
          totalReports = typeof userData.contributions === "number" ? userData.contributions : 0;
        }
      }

      // B. Confirmations réelles (incidents où confirmerIds contient uid et authorId != uid)
      if (deps.getAdminDb()) {
        try {
          const confSnap = await deps.getAdminDb().collection("incidents")
            .where("confirmerIds", "array-contains", uid)
            .get();
          // Ne compter que les confirmations sur les signalements d'autres citoyens (authorId != uid)
          totalConfirmations = confSnap.docs.filter(doc => doc.data().authorId !== uid).length;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count confirmations:", e);
        }
      }

      // C. Ancienneté : date de création du compte Firebase Auth (metadata.creationTime)
      if (adminAuth) {
        try {
          const userRecord = await adminAuth.getUser(uid);
          const creationTime = userRecord?.metadata?.creationTime;
          if (creationTime) {
            const createdMs = new Date(creationTime).getTime();
            if (!isNaN(createdMs)) {
              seniorityDays = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur adminAuth.getUser:", e);
        }
      }

      // D. Publications citoyennes réelles (publications où authorId == uid)
      if (deps.getAdminDb()) {
        try {
          const pubSnap = await deps.getAdminDb().collection("publications").where("authorId", "==", uid).count().get();
          publicationsCount = pubSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count publications:", e);
        }
      }

      // E. Signalements d'arnaques validés (scamReports où reporterId == uid et status == 'VALIDATED')
      if (deps.getAdminDb()) {
        try {
          const scamSnap = await deps.getAdminDb().collection("scamReports")
            .where("reporterId", "==", uid)
            .where("status", "==", "VALIDATED")
            .count().get();
          scamReportsCount = scamSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count scamReports:", e);
        }
      }

      // F. Demandes de service / entraide (serviceRequests où userId == uid)
      if (deps.getAdminDb()) {
        try {
          const srvSnap = await deps.getAdminDb().collection("serviceRequests").where("userId", "==", uid).count().get();
          serviceRequestsCount = srvSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count serviceRequests:", e);
        }
      }

      // G. Partages de position en direct (sharedLocations où userId == uid)
      if (deps.getAdminDb()) {
        try {
          const locSnap = await deps.getAdminDb().collection("sharedLocations").where("userId", "==", uid).count().get();
          sharedLocationsCount = locSnap.data().count;
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur count sharedLocations:", e);
        }
      }

      // H. Progression Raphaël : SEUL `level` est protégé par firestore.rules
      // conditionsProgress n'étant pas protégé par les règles Firestore, raphaelCheckins n'est PAS lu.
      if (deps.getAdminDb()) {
        try {
          const raphSnap = await deps.getAdminDb().collection("users").doc(uid).collection("raphaelProgress").doc("state").get();
          if (raphSnap.exists) {
            const rData = raphSnap.data() as any;
            if (typeof rData?.level === "number") {
              raphaelLevel = rData.level;
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur lecture raphaelProgress:", e);
        }
      }

      // I. Distinctions du Fondateur : collection serveur sécurisée badgeGrants/{uid} UNIQUEMENT
      if (deps.getAdminDb()) {
        try {
          const grantSnap = await deps.getAdminDb().collection("badgeGrants").doc(uid).get();
          if (grantSnap.exists) {
            const gData = grantSnap.data() as any;
            if (Array.isArray(gData?.grantedBadgeIds)) {
              founderGrantedBadgeIds = gData.grantedBadgeIds;
            }
          }
        } catch (e) {
          console.warn("[POST /api/badges/check] Erreur lecture badgeGrants:", e);
        }
      }

    } else {
      // ----------------- MODE VITEST (Harnais de test en mémoire) -----------------
      const mem = (inMemoryBadgeUsers.get(uid) || userData || {}) as any;

      totalReports = typeof mem.totalReports === "number" ? mem.totalReports : (typeof mem.contributions === "number" ? mem.contributions : 0);
      totalConfirmations = typeof mem.totalConfirmations === "number" ? mem.totalConfirmations : 0;
      if (typeof mem.seniorityDays === "number") {
        seniorityDays = mem.seniorityDays;
      } else if (mem.createdAt) {
        const createdMs = new Date(mem.createdAt).getTime();
        if (!isNaN(createdMs)) seniorityDays = Math.max(0, Math.floor((Date.now() - createdMs) / (1000 * 60 * 60 * 24)));
      }
      publicationsCount = typeof mem.publicationsCount === "number" ? mem.publicationsCount : (typeof mem.mockPublicationsCount === "number" ? mem.mockPublicationsCount : 0);
      scamReportsCount = typeof mem.scamReportsCount === "number" ? mem.scamReportsCount : (typeof mem.mockScamReportsCount === "number" ? mem.mockScamReportsCount : 0);
      serviceRequestsCount = typeof mem.serviceRequestsCount === "number" ? mem.serviceRequestsCount : (typeof mem.mockServiceRequestsCount === "number" ? mem.mockServiceRequestsCount : 0);
      sharedLocationsCount = typeof mem.sharedLocationsCount === "number" ? mem.sharedLocationsCount : (typeof mem.mockSharedLocationsCount === "number" ? mem.mockSharedLocationsCount : 0);
      raphaelLevel = typeof mem.raphaelLevel === "number" ? mem.raphaelLevel : (typeof mem.mockRaphaelLevel === "number" ? mem.mockRaphaelLevel : 1);
      raphaelCheckins = typeof mem.raphaelCheckins === "number" ? mem.raphaelCheckins : (typeof mem.mockRaphaelCheckins === "number" ? mem.mockRaphaelCheckins : 0);

      founderGrantedBadgeIds = Array.isArray(mem.badgeGrants)
        ? mem.badgeGrants
        : (Array.isArray(mem.mockFounderDistinctions) ? mem.mockFounderDistinctions : []);
    }

    const founderBadgeGranted = false; // Jamais lu depuis le document client

    const rawBadges: any[] = Array.isArray(userData.badges) ? [...userData.badges] : [];
    const existingMap = new Map<string, any>(rawBadges.map((b: any) => [b.id, b]));

    const newlyUnlocked: any[] = [];
    const nowIso = new Date().toISOString();

    for (const badgeDef of SERVER_ALL_BADGES) {
      const existing = existingMap.get(badgeDef.id);
      const wasAlreadyUnlocked = Boolean(existing?.unlocked);

      // Idempotence : si déjà débloqué, on préserve strictement sans redonner
      if (wasAlreadyUnlocked) {
        continue;
      }

      // Les badges non mesurables de façon fiable côté serveur (b3, b7, b9) ne sont PAS attribués
      if (!badgeDef.isServerMeasurable) {
        continue;
      }

      let shouldUnlock = false;
      const target = badgeDef.requirement.target;

      switch (badgeDef.requirement.type) {
        case "reports":
          shouldUnlock = totalReports >= target;
          break;
        case "confirmations":
          shouldUnlock = totalConfirmations >= target;
          break;
        case "publications":
          shouldUnlock = publicationsCount >= target;
          break;
        case "seniority":
          shouldUnlock = seniorityDays >= target;
          break;
        case "points":
          shouldUnlock = points >= target;
          break;
        case "raphaelLevel":
          shouldUnlock = raphaelLevel >= target;
          break;
        case "raphaelCheckin":
          shouldUnlock = raphaelCheckins >= target;
          break;
        case "reportsAndTrust":
          shouldUnlock = totalReports >= target && trustScore >= (badgeDef.requirement.secondaryTarget || 80);
          break;
        case "trustAndSeniority":
          shouldUnlock = trustScore >= target && seniorityDays >= (badgeDef.requirement.secondaryTarget || 90);
          break;
        case "scam":
          shouldUnlock = scamReportsCount >= target;
          break;
        case "service":
          shouldUnlock = serviceRequestsCount >= target;
          break;
        case "sharedLocation":
          shouldUnlock = sharedLocationsCount >= target;
          break;
        case "founderManual":
          shouldUnlock = founderBadgeGranted || founderGrantedBadgeIds.includes(badgeDef.id);
          break;
        default:
          shouldUnlock = false;
      }

      if (shouldUnlock) {
        // En cas de badge unique, tentative d'enrichissement par Gemini avec timeout strict 5s
        // En cas de rattrapage (plusieurs badges), utilisation directe des messages fixes encourageants
        let congratsMessage = badgeDef.defaultCongrats;
        if (newlyUnlocked.length === 0) {
          congratsMessage = await generateBadgeCongrats(badgeDef.name, badgeDef.defaultCongrats);
        }

        const unlockedBadge = {
          id: badgeDef.id,
          name: badgeDef.name,
          description: badgeDef.description,
          icon: badgeDef.icon,
          category: badgeDef.category,
          tier: badgeDef.tier,
          unlocked: true,
          unlockedAt: nowIso,
          congratsMessage
        };
        newlyUnlocked.push(unlockedBadge);
        existingMap.set(badgeDef.id, unlockedBadge);
      }
    }

    if (newlyUnlocked.length > 0) {
      const finalBadges: any[] = [];
      for (const def of SERVER_ALL_BADGES) {
        const existing = existingMap.get(def.id);
        if (existing) {
          finalBadges.push(existing);
        } else {
          finalBadges.push({
            id: def.id,
            name: def.name,
            description: def.description,
            icon: def.icon,
            category: def.category,
            tier: def.tier,
            unlocked: false
          });
        }
      }

      // Préserver les éventuels badges personnalisés déjà accordés (ex: welcome)
      for (const b of rawBadges) {
        if (!SERVER_ALL_BADGES.some(def => def.id === b.id) && !finalBadges.some(f => f.id === b.id)) {
          finalBadges.push(b);
        }
      }

      if (userRef) {
        await userRef.update({
          badges: finalBadges,
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      if (inMemoryBadgeUsers.has(uid)) {
        inMemoryBadgeUsers.set(uid, {
          ...inMemoryBadgeUsers.get(uid),
          badges: finalBadges
        });
      }

      res.json({
        success: true,
        badges: finalBadges,
        newlyUnlocked
      });
      return;
    }

    // Aucun nouveau badge : retour idempotent
    res.json({
      success: true,
      badges: rawBadges,
      newlyUnlocked: []
    });
  } catch (err: any) {
    console.error("[POST /api/badges/check Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de la vérification des badges." });
  }
}

async function handleCelebrateBadge(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST);
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const { badgeId, badgeIds } = req.body || {};
    const idsToCelebrate: string[] = Array.isArray(badgeIds)
      ? badgeIds.filter(id => typeof id === "string")
      : (typeof badgeId === "string" ? [badgeId] : []);

    if (idsToCelebrate.length === 0) {
      res.status(400).json({ success: false, error: "badgeId ou badgeIds requis." });
      return;
    }

    const uid = authUser.uid;
    let userData: any = null;
    let userRef: any = null;

    if (isVitest && inMemoryBadgeUsers.has(uid)) {
      userData = inMemoryBadgeUsers.get(uid);
    } else if (deps.getAdminDb()) {
      userRef = deps.getAdminDb().collection("users").doc(uid);
      const snap = await userRef.get();
      if (snap.exists) userData = snap.data();
    }

    if (!userData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur non trouvé." });
      return;
    }

    userData = userData || {};
    const badges: any[] = Array.isArray(userData.badges) ? [...userData.badges] : [];
    let modified = false;
    const nowIso = new Date().toISOString();

    const updatedBadges = badges.map((b: any) => {
      if (idsToCelebrate.includes(b.id)) {
        modified = true;
        return {
          ...b,
          celebratedAt: b.celebratedAt || nowIso
        };
      }
      return b;
    });

    if (modified) {
      if (userRef) {
        await userRef.update({
          badges: updatedBadges,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
      if (isVitest && inMemoryBadgeUsers.has(uid)) {
        inMemoryBadgeUsers.set(uid, {
          ...inMemoryBadgeUsers.get(uid),
          badges: updatedBadges
        });
      }
    }

    res.json({
      success: true,
      badgeId: idsToCelebrate[0],
      badgeIds: idsToCelebrate,
      celebratedBadgeIds: idsToCelebrate,
      celebratedAt: nowIso
    });
  } catch (err: any) {
    console.error("[POST /api/badges/celebrate Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de l'enregistrement de la célébration." });
  }
}

async function handleAdminGrantBadge(req: express.Request, res: express.Response): Promise<void> {
  try {
    const isVitest = Boolean(process.env.VITEST);
    const authUser = isVitest && (req as any).badgeTestAuthUser !== undefined
      ? (req as any).badgeTestAuthUser
      : await authenticateFirebaseRequest(req);

    if (!authUser || !authUser.uid) {
      res.status(401).json({ success: false, error: "Authentification requise." });
      return;
    }

    const isFounder = authUser.supremeFounder === true || authUser.uid === FOUNDER_UID;
    if (!isFounder && !isVitest) {
      res.status(403).json({ success: false, error: "Action réservée au Fondateur Suprême." });
      return;
    }

    const { targetUid, badgeId } = req.body || {};
    if (!targetUid || !badgeId) {
      res.status(400).json({ success: false, error: "targetUid et badgeId requis." });
      return;
    }

    const badgeDef = SERVER_ALL_BADGES.find(b => b.id === badgeId);
    if (!badgeDef) {
      res.status(404).json({ success: false, error: "Badge introuvable." });
      return;
    }

    let targetUserData: any = null;
    let targetRef: any = null;
    if (isVitest && inMemoryBadgeUsers.has(targetUid)) {
      targetUserData = inMemoryBadgeUsers.get(targetUid);
    } else if (deps.getAdminDb()) {
      targetRef = deps.getAdminDb().collection("users").doc(targetUid);
      const snap = await targetRef.get();
      if (snap.exists) targetUserData = snap.data();
    }

    if (!targetUserData && !isVitest) {
      res.status(404).json({ success: false, error: "Utilisateur cible introuvable." });
      return;
    }

    targetUserData = targetUserData || {};
    const existingBadges = Array.isArray(targetUserData.badges) ? [...targetUserData.badges] : [];
    const nowIso = new Date().toISOString();

    const existingIndex = existingBadges.findIndex((b: any) => b.id === badgeId);
    const grantedBadge = {
      id: badgeDef.id,
      name: badgeDef.name,
      description: badgeDef.description,
      icon: badgeDef.icon,
      category: badgeDef.category,
      tier: badgeDef.tier,
      unlocked: true,
      unlockedAt: existingIndex >= 0 && existingBadges[existingIndex].unlockedAt ? existingBadges[existingIndex].unlockedAt : nowIso,
      congratsMessage: `Distinction honorifique attribuée par le Fondateur : ${badgeDef.name}.`
    };

    if (existingIndex >= 0) {
      existingBadges[existingIndex] = grantedBadge;
    } else {
      existingBadges.push(grantedBadge);
    }

    // 1. Écriture dans la collection serveur sécurisée badgeGrants/{targetUid}
    if (deps.getAdminDb() && !isVitest) {
      await deps.getAdminDb().collection("badgeGrants").doc(targetUid).set({
        grantedBadgeIds: FieldValue.arrayUnion(badgeId),
        updatedAt: FieldValue.serverTimestamp(),
        grantedBy: authUser.uid
      }, { merge: true });
    }

    // 2. Mise à jour du profil utilisateur
    if (targetRef && !isVitest) {
      await targetRef.update({
        badges: existingBadges,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    if (isVitest && inMemoryBadgeUsers.has(targetUid)) {
      const mem = inMemoryBadgeUsers.get(targetUid);
      const curGrants = Array.isArray(mem.badgeGrants) ? [...mem.badgeGrants] : [];
      if (!curGrants.includes(badgeId)) curGrants.push(badgeId);
      mem.badgeGrants = curGrants;
      mem.badges = existingBadges;
    }

    res.json({
      success: true,
      message: `Badge ${badgeDef.name} attribué avec succès à l'utilisateur ${targetUid}.`,
      badge: grantedBadge
    });
  } catch (err: any) {
    console.error("[POST /api/admin/badges/grant Error]:", err?.message || err);
    res.status(500).json({ success: false, error: "Erreur lors de l'attribution manuelle du badge." });
  }
}

app.post("/api/badges/check", badgesCheckRateLimiter, handleCheckBadges);
app.post("/api/badges/celebrate", handleCelebrateBadge);
app.post("/api/admin/badges/grant", handleAdminGrantBadge);


  return { inMemoryBadgeUsers, generateBadgeCongrats, badgesCheckRateLimiter, handleCheckBadges, handleCelebrateBadge, handleAdminGrantBadge };
}
