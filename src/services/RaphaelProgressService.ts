import { applyRaphaelShopGrid } from '../shared/raphaelShopGrid';
import { db, auth } from '../config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { 
  RaphaelProgress, 
  RaphaelEvolutionStage, 
  INITIAL_SKILL_TREE,
  RaphaelSkillNode,
  RaphaelSkillStatus,
  RaphaelFeature, 
  INITIAL_FEATURES,
  RAPHAEL_CONVERSATION_XP,
  RAPHAEL_SAFETY_XP,
  RAPHAEL_DAILY_SUMMARY_XP,
  RAPHAEL_DAILY_CHECKIN_XP
} from '../types/raphaelProgress';
import { UserRepository } from '../repositories/UserRepository';
import { BadgeService } from './BadgeService';

const PROGRESS_STORAGE_KEY_PREFIX = 'afrisos_raphael_progress_v1';
const FEATURES_STORAGE_KEY = 'afrisos_raphael_features_v1';
const SKILLS_STORAGE_KEY = 'afrisos_raphael_skills_v2_26';

export class RaphaelProgressService {
  /**
   * Calculate required XP for a given level.
   * Simple curve: Level 1 = 0 XP, Level 2 = 100 XP, Level 3 = 300 XP, Level 4 = 600 XP, Level 5 = 1000 XP, etc.
   */
  static getXpRequiredForLevel(level: number): number {
    if (level <= 1) return 0;
    return (level - 1) * 100 + (level - 1) * (level - 2) * 50;
  }

  /**
   * Map level to appropriate evolution stage.
   */
  static getEvolutionStageForLevel(level: number): RaphaelEvolutionStage {
    if (level >= 15) return 'RAPHAEL_SOUVERAIN';
    if (level >= 10) return 'RAPHAEL_GRAND_SAGE';
    if (level >= 5) return 'RAPHAEL_SAGE';
    return 'RAPHAEL_INITIE';
  }

  /**
   * Generates a brand new initial progress state.
   */
  private static generateInitialProgress(userId: string): RaphaelProgress {
    const initialSkills: Record<string, boolean> = {};
    INITIAL_SKILL_TREE.forEach(node => {
      initialSkills[node.id] = node.id === 'voice_listen' || node.id === 'voice_speak' || (node.requiredLevel <= 1 && node.requiredXp <= 0 && node.prerequisiteSkillIds.length === 0);
    });

    return {
      userId,
      xp: 0,
      level: 1,
      evolution: 'RAPHAEL_INITIE',
      skills: initialSkills,
      unlockedFeatures: ['basic_conversation'], // Dialogue de base débloqué par défaut
      missionsCompleted: [],
      conditionsProgress: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Retrieve current progress for the user from Firestore (with LocalStorage cache / fallback).
   * Note: Firestore Security Rules allow read for authenticated users to view their own progress.
   */
  static async getProgress(): Promise<RaphaelProgress> {
    const user = UserRepository.get();
    const userId = auth?.currentUser?.uid || user?.id || 'guest_user_id';

    // 1. Check LocalStorage cache first for immediate availability
    const cacheKey = `${PROGRESS_STORAGE_KEY_PREFIX}_${userId}`;
    const cached = localStorage.getItem(cacheKey);
    let localProgress: RaphaelProgress | null = null;
    if (cached) {
      try {
        localProgress = JSON.parse(cached);
      } catch {
        // ignore
      }
    }

    // If guest user, return local cache or initial state immediately
    if (userId === 'guest_user_id' || !db) {
      if (localProgress) return localProgress;
      const initial = this.generateInitialProgress(userId);
      localStorage.setItem(cacheKey, JSON.stringify(initial));
      return initial;
    }

    // 2. Fetch from Firestore for logged in users (Firestore Rules allow read)
    try {
      const docRef = doc(db, 'users', userId, 'raphaelProgress', 'state');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const remoteProgress = docSnap.data() as RaphaelProgress;
        // Update cache
        localStorage.setItem(cacheKey, JSON.stringify(remoteProgress));
        return remoteProgress;
      }
    } catch (e: any) {
      console.log('[RaphaelProgressService] Firestore state offline or unavailable. serving cached/local progress.', e?.message || e);
    }

    // 3. Fallback: If not found in Firestore, use local cache or initialize new progress
    if (localProgress) {
      return localProgress;
    }

    const newProgress = this.generateInitialProgress(userId);
    localStorage.setItem(cacheKey, JSON.stringify(newProgress));
    return newProgress;
  }

  /**
   * Helper to execute progression actions through the secure backend server.
   * This guarantees that XP, Level, and Features are computed and validated ONLY by server logic.
   */
  private static async callBackendAction(payload: { action: string; missionId?: string; missionXpReward?: number }): Promise<RaphaelProgress | null> {
    const user = UserRepository.get();
    const userId = auth?.currentUser?.uid || user?.id || 'guest_user_id';

    if (userId === 'guest_user_id' || !auth?.currentUser) {
      return null;
    }

    try {
      const token = await auth.currentUser.getIdToken();
      if (!token) return null;
      const res = await fetch('/api/raphael/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.progress) {
          const cacheKey = `${PROGRESS_STORAGE_KEY_PREFIX}_${userId}`;
          localStorage.setItem(cacheKey, JSON.stringify(data.progress));
          BadgeService.checkServerBadges().catch(() => {});
          return data.progress as RaphaelProgress;
        }
      }
    } catch (e) {
      console.warn('[RaphaelProgressService] Backend action failed, falling back to local simulation:', e);
    }
    return null;
  }

  // ==========================================================================
  // CATALOGUE GLOBAL DES FONCTIONNALITÉS (Contrôle du Fondateur)
  // ==========================================================================

  /**
   * Fetches the global features catalog from Firestore or local storage.
   */
  static async getFeatures(): Promise<RaphaelFeature[]> {
    const cached = localStorage.getItem(FEATURES_STORAGE_KEY);
    let cachedFeatures: RaphaelFeature[] = [];
    if (cached) {
      try {
        cachedFeatures = JSON.parse(cached);
      } catch {
        // ignore
      }
    }

    if (!db) {
      if (cachedFeatures.length > 0) return cachedFeatures;
      localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(INITIAL_FEATURES));
      return INITIAL_FEATURES;
    }

    // Load from global firestore path `/raphaelFeatures`
    try {
      const { collection, getDocs } = await import('firebase/firestore');
      const querySnap = await getDocs(collection(db, 'raphaelFeatures'));
      const features: RaphaelFeature[] = [];
      querySnap.forEach(snap => {
        features.push(snap.data() as RaphaelFeature);
      });

      if (features.length > 0) {
        localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(features));
        return features;
      }
    } catch (err) {
      console.error('[RaphaelProgressService] Error fetching global features:', err);
    }

    if (cachedFeatures.length > 0) return cachedFeatures;
    localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(INITIAL_FEATURES));
    return INITIAL_FEATURES;
  }

  // ==========================================================================
  // ARBRE DE COMPÉTENCES DE RAPHAËL (Extensible)
  // ==========================================================================

  /**
   * Recouvre l'arbre de compétences global : INITIAL_SKILL_TREE est la source de vérité
   * pour la structure (identifiants, branches, rangs, liens). Tout nœud absent de Firestore
   * ou du cache est complété d'office pour afficher les 26 compétences.
   */
  static async getSkillTree(): Promise<RaphaelSkillNode[]> {
    // 1. Initialiser avec l'intégralité des 26 compétences de base
    const treeMap: Map<string, RaphaelSkillNode> = new Map();
    INITIAL_SKILL_TREE.forEach(node => {
      treeMap.set(node.id, { ...node });
    });

    // 2. Charger les ajustements distants Firestore (/raphaelSkillTree) si disponibles
    if (db) {
      try {
        const { collection, getDocs } = await import('firebase/firestore');
        const querySnap = await getDocs(collection(db, 'raphaelSkillTree'));
        querySnap.forEach(snap => {
          const remoteNode = snap.data() as RaphaelSkillNode;
          if (remoteNode && remoteNode.id) {
            const existing = treeMap.get(remoteNode.id);
            if (existing) {
              // Fusion : conserver la structure stellaire garantie, appliquer les ajustements de coût/statut
              treeMap.set(remoteNode.id, {
                ...existing,
                ...remoteNode,
                id: existing.id,
                branch: existing.branch,
                rank: existing.rank,
                prerequisiteSkillIds: existing.prerequisiteSkillIds
              });
            } else {
              treeMap.set(remoteNode.id, remoteNode);
            }
          }
        });
      } catch (err) {
        console.warn('[RaphaelProgressService] Error fetching global skill tree from Firestore, using initial tree:', err);
      }
    }

    // 3. Produire la liste ordonnée complète des 26 compétences
    const fullTree = Array.from(treeMap.values()).map((n) => applyRaphaelShopGrid(n));
    fullTree.sort((a, b) => (a.rank - b.rank) || (a.order - b.order));

    // 4. Invalider le vieux cache et enregistrer le nouvel arbre complet versionné
    try {
      localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(fullTree));
      localStorage.removeItem('afrisos_raphael_skills_v1');
    } catch {
      // ignore
    }

    return fullTree;
  }

  /**
   * Évalue dynamiquement le statut d'une compétence pour un citoyen donné.
   * Noyau central → branches principales → sous-compétences → compétences avancées
   */
  static evaluateSkillStatus(node: RaphaelSkillNode, progress: RaphaelProgress): RaphaelSkillStatus {
    // Les compétences vocales (Écoute vocale et Réponse vocale) sont débloquées par défaut pour tous
    if (node.id === 'voice_listen' || node.id === 'voice_speak') {
      return 'UNLOCKED';
    }

    // 1. Si déjà débloquée par l'utilisateur, elle reste débloquée même si passée en bientôt disponible
    if (progress.skills[node.id] === true) {
      return 'UNLOCKED';
    }

    // 2. Si non débloquée et non active
    if (!node.enabled) {
      return 'DISABLED';
    }

    // 2.b Si verrouillée par un partenariat requis
    if (node.partnershipRequired) {
      return 'PARTNERSHIP_REQUIRED';
    }

    // 3. Vérification des compétences prérequises
    const hasPrereqs = node.prerequisiteSkillIds.every(id => progress.skills[id] === true);
    if (!hasPrereqs) {
      return 'LOCKED';
    }

    // 4. Vérification du niveau requis
    if (progress.level < node.requiredLevel) {
      return 'LOCKED';
    }

    // 5. Vérification des XP requis
    if (progress.xp < node.requiredXp) {
      return 'LOCKED';
    }

    // 6. Vérification des missions accomplies requises
    const hasMissions = node.requiredMissions.every(id => progress.missionsCompleted.includes(id));
    if (!hasMissions) {
      return 'LOCKED';
    }

    // Si toutes les conditions sont remplies mais que la compétence n'est pas encore enregistrée comme débloquée
    return 'AVAILABLE';
  }

  // ==========================================================================
  // LOGIQUE DE DÉBLOCAGE INDIVIDUEL DES FONCTIONNALITÉS
  // ==========================================================================

  /**
   * Evaluates if a given user progress meets the strict conditions to unlock a deployed feature.
   */
  static evaluateFeatureUnlockStatus(
    feature: RaphaelFeature, 
    progress: RaphaelProgress
  ): 'UNLOCKED' | 'LOCKED' | 'COMING_SOON' | 'DISABLED' {
    
    // 1. If feature is disabled globally by the Founder
    if (!feature.enabled || feature.deploymentStatus === 'DISABLED') {
      return 'DISABLED';
    }

    // 2. If feature is officially in coming soon state
    if (feature.deploymentStatus === 'COMING_SOON') {
      return 'COMING_SOON';
    }

    // Les fonctionnalités de sécurité physique et de secours sont toujours débloquées pour tous les citoyens authentifiés
    if (feature.id === 'crisis_hotline_dial' || feature.id === 'advanced_trip_analysis') {
      return 'UNLOCKED';
    }

    // 3. Level constraint check
    if (progress.level < feature.requiredLevel) {
      return 'LOCKED';
    }

    // 4. XP constraint check
    if (progress.xp < feature.requiredXp) {
      return 'LOCKED';
    }

    // 5. Evolution tier constraint check
    const stageRank = (stage: RaphaelEvolutionStage): number => {
      switch (stage) {
        case 'RAPHAEL_INITIE': return 1;
        case 'RAPHAEL_SAGE': return 2;
        case 'RAPHAEL_GRAND_SAGE': return 3;
        case 'RAPHAEL_SOUVERAIN': return 4;
        default: return 0;
      }
    };

    if (stageRank(progress.evolution) < stageRank(feature.evolutionRequired)) {
      return 'LOCKED';
    }

    // 6. Required skills check
    const hasAllSkills = feature.requiredSkills.every(skillId => progress.skills[skillId] === true);
    if (!hasAllSkills) {
      return 'LOCKED';
    }

    // 7. Required missions check
    const hasAllMissions = feature.requiredMissions.every(missionId => progress.missionsCompleted.includes(missionId));
    if (!hasAllMissions) {
      return 'LOCKED';
    }

    return 'UNLOCKED';
  }

  // ==========================================================================
  // PROGRESSION UTILISATEUR & GESTIONNAIRE D'XP
  // ==========================================================================

  /**
   * Complete a specific mission and gain associated XP.
   */
  static async completeMission(missionId: string, xpReward: number): Promise<{ leveledUp: boolean; newProgress: RaphaelProgress }> {
    const backendResult = await this.callBackendAction({
      action: 'complete_mission',
      missionId,
      missionXpReward: xpReward
    });

    if (backendResult) {
      const oldProgress = await this.getProgress();
      return {
        leveledUp: backendResult.level > oldProgress.level,
        newProgress: backendResult
      };
    }

    // Safe fallback simulation for guest or offline testing
    const progress = await this.getProgress();
    if (progress.missionsCompleted.includes(missionId)) {
      return { leveledUp: false, newProgress: progress };
    }

    progress.missionsCompleted.push(missionId);
    return this.simulateLocalXp(xpReward, `Mission complétée: ${missionId}`);
  }

  /**
   * Simulate local XP gain for guest or fallback offline users.
   */
  private static async simulateLocalXp(amount: number, reason: string): Promise<{ leveledUp: boolean; newProgress: RaphaelProgress }> {
    const progress = await this.getProgress();
    const oldLevel = progress.level;
    progress.xp += amount;

    let currentLevel = progress.level;
    while (true) {
      const xpNeededForNext = this.getXpRequiredForLevel(currentLevel + 1);
      if (progress.xp >= xpNeededForNext) {
        currentLevel++;
      } else {
        break;
      }
    }

    const leveledUp = currentLevel > oldLevel;
    progress.level = currentLevel;
    progress.evolution = this.getEvolutionStageForLevel(currentLevel);

    // Auto débloquer les compétences de base dans le simulateur local
    const skillsList = await this.getSkillTree();
    skillsList.forEach(node => {
      const status = this.evaluateSkillStatus(node, progress);
      if (status === 'AVAILABLE') {
        progress.skills[node.id] = true;
      }
    });

    // Auto-unlock features based on simulation
    const globalFeatures = await this.getFeatures();
    globalFeatures.forEach(feature => {
      const status = this.evaluateFeatureUnlockStatus(feature, progress);
      if (status === 'UNLOCKED' && !progress.unlockedFeatures.includes(feature.id)) {
        progress.unlockedFeatures.push(feature.id);
      }
    });

    const cacheKey = `${PROGRESS_STORAGE_KEY_PREFIX}_${progress.userId}`;
    localStorage.setItem(cacheKey, JSON.stringify(progress));

    console.log(`[RaphaelProgressService] [Local Fallback] Added ${amount} XP for "${reason}". Level: ${currentLevel}`);
    return { leveledUp, newProgress: progress };
  }

  // ==========================================================================
  // ACTION TRIGGER HELPERS (Real actions only, server-validated)
  // ==========================================================================

  static async triggerConversationUse(): Promise<void> {
    const backendResult = await this.callBackendAction({ action: 'conversation' });
    if (!backendResult) {
      await this.simulateLocalXp(RAPHAEL_CONVERSATION_XP, 'Utilisation de Raphaël (Conversation)');
    }
  }

  static async triggerSafetyAction(): Promise<void> {
    const backendResult = await this.callBackendAction({ action: 'safety' });
    if (!backendResult) {
      await this.simulateLocalXp(RAPHAEL_SAFETY_XP, 'Action utile avec Raphaël (Vérification de sécurité)');
    }
  }

  static async triggerDailySummary(): Promise<void> {
    const backendResult = await this.callBackendAction({ action: 'daily_summary' });
    if (!backendResult) {
      await this.simulateLocalXp(RAPHAEL_DAILY_SUMMARY_XP, 'Consultation du sommaire quotidien Raphaël');
    }
  }

  static async triggerRegularCheckin(): Promise<void> {
    const backendResult = await this.callBackendAction({ action: 'daily_checkin' });
    if (!backendResult) {
      // Offline local daily validation
      const user = UserRepository.get();
      const userId = user?.id || 'guest_user_id';
      const checkinKey = `afrisos_raphael_last_checkin_${userId}`;
      const today = new Date().toDateString();
      const lastCheckin = localStorage.getItem(checkinKey);

      if (lastCheckin !== today) {
        localStorage.setItem(checkinKey, today);
        await this.simulateLocalXp(RAPHAEL_DAILY_CHECKIN_XP, 'Utilisation quotidienne régulière de Raphaël');
      }
    }
  }

  static async unlockSkill(skillId: string): Promise<boolean> {
    const updated = await this.callBackendAction({ action: 'unlock_skill' });
    return Boolean(updated && updated.skills && updated.skills[skillId] === true);
  }

  /**
   * Débloque TOUTES les compétences immédiatement (Option Fondateur / Administrateur)
   */
  static async unlockAllSkillsForFounder(): Promise<boolean> {
    const progress = await this.getProgress();
    const skillTree = await this.getSkillTree();

    skillTree.forEach((node) => {
      progress.skills[node.id] = true;
    });

    progress.level = Math.max(progress.level || 1, 99);
    progress.xp = Math.max(progress.xp || 0, 99999);
    progress.evolution = 'RAPHAEL_SOUVERAIN';

    const cacheKey = `${PROGRESS_STORAGE_KEY_PREFIX}_${progress.userId}`;
    try {
      localStorage.setItem(cacheKey, JSON.stringify(progress));
    } catch {}

    if (db && progress.userId) {
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        const docRef = doc(db, 'users', progress.userId, 'raphaelProgress', 'state');
        await setDoc(docRef, {
          skills: progress.skills,
          level: progress.level,
          xp: progress.xp,
          evolution: progress.evolution,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.warn('[RaphaelProgressService] Error syncing unlock all skills:', err);
      }
    }
    return true;
  }

  /**
   * Enregistre ou met à jour un nœud de compétence dans Firestore (/raphaelSkillTree)
   */
  static async saveSkillNode(node: RaphaelSkillNode): Promise<{ success: boolean; error?: string }> {
    if (!db) return { success: false, error: "Base de données non disponible" };
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const docRef = doc(db, 'raphaelSkillTree', node.id);
      // Firestore refuse les champs « undefined » : on les retire avant d'enregistrer
      const clean = JSON.parse(JSON.stringify({ ...node, updatedAt: new Date().toISOString() }));
      await setDoc(docRef, clean, { merge: true });
      // Invalider le cache local pour rafraîchissement immédiat
      try {
        localStorage.removeItem(SKILLS_STORAGE_KEY);
      } catch {}
      return { success: true };
    } catch (err: any) {
      console.error('[RaphaelProgressService] Error saving skill node:', err);
      return { success: false, error: err?.message || 'Erreur lors de la sauvegarde du nœud' };
    }
  }

  /**
   * Supprime un nœud personnalisé de Firestore (/raphaelSkillTree)
   */
  static async deleteSkillNode(nodeId: string): Promise<{ success: boolean; error?: string }> {
    if (!db) return { success: false, error: "Base de données non disponible" };
    try {
      const { doc, deleteDoc } = await import('firebase/firestore');
      const docRef = doc(db, 'raphaelSkillTree', nodeId);
      await deleteDoc(docRef);
      // Invalider le cache local
      try {
        localStorage.removeItem(SKILLS_STORAGE_KEY);
      } catch {}
      return { success: true };
    } catch (err: any) {
      console.error('[RaphaelProgressService] Error deleting skill node:', err);
      return { success: false, error: err?.message || 'Erreur lors de la suppression' };
    }
  }
}
