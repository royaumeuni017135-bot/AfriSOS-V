/**
 * Progression sécurisée de Raphaël.
 * La logique XP est isolée de server.ts; les accès au serveur sont injectés
 * afin de conserver les mocks de test et l'état Firestore dynamique.
 */
export interface RaphaelProgressDeps {
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  getAdminDb: () => any;
  getCurrentRaphaelSkillsMode: () => string;
  getGlobalSkillsTree: () => Promise<any[]>;
  getServerInitialSkillTree: () => any[];
  publicErrorMessage: (error: any, fallback?: string) => string;
}

export const SERVER_RAPHAEL_MISSIONS_XP: Record<string, number> = {
  m1: 25,
  m2: 25,
  m3: 30,
  first_checkin: 25,
  first_safety_check: 30,
  first_route_protection: 50,
  community_guardian: 50,
  scam_alert_verified: 40
};

export const RAPHAEL_CONVERSATION_XP = 10;
export const RAPHAEL_CONVERSATION_DAILY_LIMIT = 3;
export const RAPHAEL_CONVERSATION_COOLDOWN_MS = 60 * 1000;
export const RAPHAEL_DAILY_SUMMARY_XP = 10;
export const RAPHAEL_SAFETY_XP = 20;
export const RAPHAEL_SAFETY_DAILY_LIMIT = 2;
export const RAPHAEL_DAILY_CHECKIN_XP = 10;
export const RAPHAEL_DAILY_XP_CAP = 70;

interface ServerRaphaelProgress {
  userId: string;
  xp: number;
  level: number;
  evolution: string;
  skills: Record<string, boolean>;
  unlockedFeatures: string[];
  missionsCompleted: string[];
  conditionsProgress: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  dailyStats?: {
    date: string;
    conversationCount: number;
    summaryViewed: boolean;
    safetyCount: number;
    xpEarnedToday: number;
  };
}

export function getXpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * 100 + (level - 1) * (level - 2) * 50;
}

export function getEvolutionStageForLevel(level: number): string {
  if (level >= 15) return 'RAPHAEL_SOUVERAIN';
  if (level >= 10) return 'RAPHAEL_GRAND_SAGE';
  if (level >= 5) return 'RAPHAEL_SAGE';
  return 'RAPHAEL_INITIE';
}

export function createRaphaelProgressHandlers(deps: RaphaelProgressDeps) {
const inMemoryRaphaelProgress: Record<string, ServerRaphaelProgress> = {};

function resetInMemoryRaphaelProgress(): void {
  for (const key of Object.keys(inMemoryRaphaelProgress)) {
    delete inMemoryRaphaelProgress[key];
  }
}

async function handleRaphaelAction(req: any, res: any) {
  try {
    const adminDb = deps.getAdminDb();
    const currentRaphaelSkillsMode = deps.getCurrentRaphaelSkillsMode();
    const isTestMockAuth = Boolean(process.env.VITEST && (req as any).raphaelTestAuthUser !== undefined);
    const authUser = isTestMockAuth
      ? (req as any).raphaelTestAuthUser
      : await deps.authenticateFirebaseRequest(req);
    if (!authUser) {
      res.status(401).json({ error: "Authentification requise pour enregistrer une action Raphaël." });
      return;
    }

    const { action, missionId } = req.body || {};
    if (!action) {
      res.status(400).json({ error: "Le paramètre 'action' est requis." });
      return;
    }

    if (action === "unlock_skill" || action === "unlock") {
      if (currentRaphaelSkillsMode !== "ACTIVE") {
        res.status(403).json({ error: "Cette fonctionnalité n'est pas disponible pour le moment." });
        return;
      }
    }

    const userId = authUser.uid;
    let useInMemoryFallback = !adminDb || isTestMockAuth;

    // Fetch skill tree dynamically from Firestore, fall back to deps.getServerInitialSkillTree()
    let globalSkills = isTestMockAuth ? [...deps.getServerInitialSkillTree()] : await deps.getGlobalSkillsTree();

    let progress: ServerRaphaelProgress;

    try {
      if (useInMemoryFallback || !adminDb) {
        throw new Error("Firestore Admin reference is null or in-memory fallback requested");
      }
      const docRef = adminDb.collection("users").doc(userId).collection("raphaelProgress").doc("state");
      const docSnap = await docRef.get();
      if (docSnap.exists) {
        progress = docSnap.data() as ServerRaphaelProgress;
      } else {
        // Initialize fresh progress
        const skills: Record<string, boolean> = {};
        globalSkills.forEach(sk => {
          skills[sk.id] = sk.requiredLevel <= 1 && sk.requiredXp <= 0 && (!sk.prerequisiteSkillIds || sk.prerequisiteSkillIds.length === 0);
        });
        progress = {
          userId,
          xp: 0,
          level: 1,
          evolution: 'RAPHAEL_INITIE',
          skills,
          unlockedFeatures: ['basic_conversation'],
          missionsCompleted: [],
          conditionsProgress: {},
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }
    } catch (dbErr: any) {
      const errMsg = dbErr?.message || dbErr?.toString() || "Firestore unavailable";
      if (!isTestMockAuth) {
        console.log(`[Raphael Action API] Firestore progress read skipped (using in-memory fallback). Detail: ${errMsg.split('\n')[0]}`);
      }
      useInMemoryFallback = true;
      if (inMemoryRaphaelProgress[userId]) {
        progress = inMemoryRaphaelProgress[userId];
      } else {
        const skills: Record<string, boolean> = {};
        globalSkills.forEach(sk => {
          skills[sk.id] = sk.requiredLevel <= 1 && sk.requiredXp <= 0 && (!sk.prerequisiteSkillIds || sk.prerequisiteSkillIds.length === 0);
        });
        progress = {
          userId,
          xp: 0,
          level: 1,
          evolution: 'RAPHAEL_INITIE',
          skills,
          unlockedFeatures: ['basic_conversation'],
          missionsCompleted: [],
          conditionsProgress: {},
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }
    }

    // Schema guard and validation
    if (!progress.skills) progress.skills = {};
    if (!progress.unlockedFeatures) progress.unlockedFeatures = ['basic_conversation'];
    if (!progress.missionsCompleted) progress.missionsCompleted = [];
    if (!progress.conditionsProgress) progress.conditionsProgress = {};

    let xpToAdd = 0;
    let reason = "";

    const todayStr = new Date().toISOString().split('T')[0];
    if (!progress.dailyStats || progress.dailyStats.date !== todayStr) {
      progress.dailyStats = {
        date: todayStr,
        conversationCount: 0,
        summaryViewed: false,
        safetyCount: 0,
        xpEarnedToday: 0
      };
    }
    if (typeof progress.dailyStats.safetyCount !== "number") {
      progress.dailyStats.safetyCount = 0;
    }
    if (typeof progress.dailyStats.xpEarnedToday !== "number") {
      progress.dailyStats.xpEarnedToday = 0;
    }

    if (action === "conversation") {
      const nowMs = Date.now();
      const lastConvXpAt =
        typeof progress.conditionsProgress.last_conversation_xp_at === "number"
          ? progress.conditionsProgress.last_conversation_xp_at
          : 0;

      if (progress.dailyStats.conversationCount >= RAPHAEL_CONVERSATION_DAILY_LIMIT) {
        xpToAdd = 0;
        reason = `Plafond quotidien de dialogue atteint (Max ${RAPHAEL_CONVERSATION_DAILY_LIMIT} par jour)`;
      } else if (lastConvXpAt > 0 && nowMs - lastConvXpAt < RAPHAEL_CONVERSATION_COOLDOWN_MS) {
        xpToAdd = 0;
        reason = "Intervalle minimum de 60 secondes entre deux gains de conversation non respecté";
      } else {
        xpToAdd = RAPHAEL_CONVERSATION_XP;
        reason = "Utilisation de Raphaël (Conversation)";
        progress.dailyStats.conversationCount += 1;
        progress.conditionsProgress.conversation_queries = (progress.conditionsProgress.conversation_queries || 0) + 1;
        progress.conditionsProgress.last_conversation_xp_at = nowMs;
      }
    } else if (action === "daily_summary") {
      if (!progress.dailyStats.summaryViewed) {
        xpToAdd = RAPHAEL_DAILY_SUMMARY_XP;
        reason = "Consultation du sommaire quotidien Raphaël";
        progress.dailyStats.summaryViewed = true;
      } else {
        xpToAdd = 0;
        reason = "Sommaire déjà consulté aujourd'hui";
      }
    } else if (action === "safety") {
      if (progress.dailyStats.safetyCount < RAPHAEL_SAFETY_DAILY_LIMIT) {
        xpToAdd = RAPHAEL_SAFETY_XP;
        reason = "Action utile avec Raphaël (Vérification de sécurité)";
        progress.dailyStats.safetyCount += 1;
        progress.conditionsProgress.safety_actions_verified = (progress.conditionsProgress.safety_actions_verified || 0) + 1;
      } else {
        xpToAdd = 0;
        reason = `Plafond quotidien d'actions de sécurité atteint (Max ${RAPHAEL_SAFETY_DAILY_LIMIT} par jour)`;
      }
    } else if (action === "daily_checkin") {
      const lastCheckinDateStr = progress.conditionsProgress.last_daily_checkin_date;
      const todayStr = new Date().toISOString().split('T')[0]; // server date ISO string splitting for UTC day stability

      if (lastCheckinDateStr !== todayStr) {
        xpToAdd = RAPHAEL_DAILY_CHECKIN_XP;
        reason = "Utilisation quotidienne régulière de Raphaël";
        progress.conditionsProgress.last_daily_checkin_date = todayStr;
        progress.conditionsProgress.daily_checkins = (progress.conditionsProgress.daily_checkins || 0) + 1;
      } else {
        xpToAdd = 0;
        reason = "Check-in quotidien déjà effectué pour aujourd'hui (cooldown actif)";
      }
    } else if (action === "complete_mission") {
      if (
        !missionId ||
        typeof missionId !== "string" ||
        !Object.prototype.hasOwnProperty.call(SERVER_RAPHAEL_MISSIONS_XP, missionId)
      ) {
        res.status(400).json({ error: "Mission invalide ou inconnue côté serveur.", xpAdded: 0 });
        return;
      }
      if (progress.missionsCompleted.includes(missionId)) {
        xpToAdd = 0;
        reason = `Mission ${missionId} déjà validée. Pas de double attribution d'XP.`;
      } else {
        xpToAdd = SERVER_RAPHAEL_MISSIONS_XP[missionId];
        reason = `Mission complétée: ${missionId}`;
        progress.missionsCompleted.push(missionId);
      }
    } else {
      res.status(400).json({ error: "Type d'action Raphaël non supporté ou invalide." });
      return;
    }

    if (xpToAdd > 0) {
      const earnedToday = progress.dailyStats.xpEarnedToday || 0;
      const remainingDailyXp = Math.max(0, RAPHAEL_DAILY_XP_CAP - earnedToday);
      if (xpToAdd > remainingDailyXp) {
        xpToAdd = remainingDailyXp;
        if (xpToAdd === 0) {
          reason = `Plafond quotidien global d'XP atteint (Max ${RAPHAEL_DAILY_XP_CAP} XP par jour)`;
        }
      }
      progress.dailyStats.xpEarnedToday = earnedToday + xpToAdd;
    }

    let leveledUp = false;
    if (xpToAdd > 0) {
      progress.xp += xpToAdd;
      const oldLevel = progress.level;

      let currentLevel = progress.level;
      while (true) {
        const xpNeededForNext = getXpRequiredForLevel(currentLevel + 1);
        if (progress.xp >= xpNeededForNext) {
          currentLevel++;
        } else {
          break;
        }
      }

      if (currentLevel > oldLevel) {
        leveledUp = true;
        progress.level = currentLevel;
        progress.evolution = getEvolutionStageForLevel(currentLevel);
      }
    }

    // 5. SERVEUR : tant que mode n'est pas 'ACTIVE', refuse tout déblocage de compétence ou feature.
    if (currentRaphaelSkillsMode === 'ACTIVE') {
      // Auto unlock skills corresponding to the new state / prerequisites
      for (let pass = 0; pass < 10; pass++) {
        let changed = false;
        globalSkills.forEach(node => {
          if (node.enabled !== false && node.partnershipRequired !== true) {
            const meetsLevel = progress.level >= (node.requiredLevel || 1);
            const meetsXp = progress.xp >= (node.requiredXp || 0);
            const hasPrereqs = Array.isArray(node.prerequisiteSkillIds)
              ? node.prerequisiteSkillIds.every((prereqId: string) => progress.skills[prereqId] === true)
              : true;
            const hasMissions = Array.isArray(node.requiredMissions)
              ? node.requiredMissions.every((mId: string) => progress.missionsCompleted.includes(mId))
              : true;

            if (meetsLevel && meetsXp && hasPrereqs && hasMissions) {
              if (progress.skills[node.id] !== true) changed = true;
              progress.skills[node.id] = true;
            }
          }
        });
        if (!changed) break;
      }

      // Server-side Feature unlock scan
      // Fetch global features catalog directly from Firestore
      try {
        const featuresColl = adminDb.collection("raphaelFeatures");
        const featuresSnap = await featuresColl.get();
        const globalFeatures: any[] = [];
        featuresSnap.forEach(f => {
          globalFeatures.push({ id: f.id, ...f.data() });
        });

        globalFeatures.forEach(feat => {
          if (feat.enabled !== false && feat.deploymentStatus !== 'DISABLED' && feat.deploymentStatus !== 'COMING_SOON') {
            const meetsLevel = progress.level >= (feat.requiredLevel || 1);
            const meetsXp = progress.xp >= (feat.requiredXp || 0);
            
            const stageRank = (stage: string): number => {
              if (stage === 'RAPHAEL_SOUVERAIN') return 4;
              if (stage === 'RAPHAEL_GRAND_SAGE') return 3;
              if (stage === 'RAPHAEL_SAGE') return 2;
              return 1;
            };

            const meetsEvolution = stageRank(progress.evolution) >= stageRank(feat.evolutionRequired || 'RAPHAEL_INITIE');
            
            const meetsSkills = Array.isArray(feat.requiredSkills) 
              ? feat.requiredSkills.every((skId: string) => progress.skills[skId] === true)
              : true;

            const meetsMissions = Array.isArray(feat.requiredMissions)
              ? feat.requiredMissions.every((mId: string) => progress.missionsCompleted.includes(mId))
              : true;

            if (meetsLevel && meetsXp && meetsEvolution && meetsSkills && meetsMissions) {
              if (!progress.unlockedFeatures.includes(feat.id)) {
                progress.unlockedFeatures.push(feat.id);
              }
            }
          }
        });
      } catch (e: any) {
        const errMsg = e?.message || e?.toString() || "Firestore unavailable";
        console.log(`[Raphael Action API] Feature sweep fallback active. Detail: ${errMsg.split('\n')[0]}`);
      }
    } else {
      console.log(`[Raphael Action API] Mode '${currentRaphaelSkillsMode}' actif : tout déblocage automatique de compétence est suspendu.`);
    }

    progress.updatedAt = new Date().toISOString();
    
    if (useInMemoryFallback) {
      inMemoryRaphaelProgress[userId] = progress;
      console.log("[Raphael Action API] Progress state saved to in-memory fallback store.");
    } else {
      try {
        if (!adminDb) throw new Error("Firestore Admin reference is null");
        const docRef = adminDb.collection("users").doc(userId).collection("raphaelProgress").doc("state");
        await docRef.set(progress);
      } catch (writeErr: any) {
        const errMsg = writeErr?.message || writeErr?.toString() || "Firestore unavailable";
        console.log(`[Raphael Action API] Firestore write deferred, saved to in-memory fallback. Detail: ${errMsg.split('\n')[0]}`);
        inMemoryRaphaelProgress[userId] = progress;
      }
    }

    res.json({
      success: true,
      leveledUp,
      progress,
      xpAdded: xpToAdd,
      reason
    });
  } catch (error: any) {
    console.error("[Raphael Action API Error]:", error);
    res.status(500).json({ error: deps.publicErrorMessage(error, "Erreur serveur lors de l'enregistrement de l'action.") });
  }
}

  return { handleRaphaelAction, resetInMemoryRaphaelProgress };
}
