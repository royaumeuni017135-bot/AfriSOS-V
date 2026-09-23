import { db } from '../config/firebase';
import { doc, getDoc, setDoc, getDocs, collection, deleteDoc } from 'firebase/firestore';
import { 
  RaphaelProgress, 
  RaphaelEvolutionStage, 
  RAPHAEL_SKILLS_CATALOG, 
  RaphaelFeature, 
  INITIAL_FEATURES 
} from '../types/raphaelProgress';
import { UserRepository } from '../repositories/UserRepository';

const PROGRESS_STORAGE_KEY_PREFIX = 'afrisos_raphael_progress_v1';
const FEATURES_STORAGE_KEY = 'afrisos_raphael_features_v1';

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
    RAPHAEL_SKILLS_CATALOG.forEach(skill => {
      initialSkills[skill.id] = skill.levelRequired <= 1;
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
   */
  static async getProgress(): Promise<RaphaelProgress> {
    const user = UserRepository.get();
    const userId = user?.id || 'guest_user_id';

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

    // 2. Fetch from Firestore for logged in users
    try {
      const docRef = doc(db, 'users', userId, 'raphaelProgress', 'state');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const remoteProgress = docSnap.data() as RaphaelProgress;
        // Update cache
        localStorage.setItem(cacheKey, JSON.stringify(remoteProgress));
        return remoteProgress;
      }
    } catch (e) {
      console.error('[RaphaelProgressService] Error fetching progress from Firestore:', e);
    }

    // 3. Fallback: If not found in Firestore, use local cache or initialize new progress
    if (localProgress) {
      // Sync local state to Firestore asynchronously if online
      this.syncToFirestore(localProgress).catch(() => {});
      return localProgress;
    }

    const newProgress = this.generateInitialProgress(userId);
    localStorage.setItem(cacheKey, JSON.stringify(newProgress));
    this.syncToFirestore(newProgress).catch(() => {});
    return newProgress;
  }

  /**
   * Save progress to LocalStorage cache and Firestore.
   */
  private static async saveProgress(progress: RaphaelProgress): Promise<void> {
    const cacheKey = `${PROGRESS_STORAGE_KEY_PREFIX}_${progress.userId}`;
    progress.updatedAt = new Date().toISOString();
    localStorage.setItem(cacheKey, JSON.stringify(progress));

    if (progress.userId !== 'guest_user_id' && db) {
      await this.syncToFirestore(progress);
    }
  }

  /**
   * Safely write document to Firestore.
   */
  private static async syncToFirestore(progress: RaphaelProgress): Promise<void> {
    try {
      const docRef = doc(db, 'users', progress.userId, 'raphaelProgress', 'state');
      await setDoc(docRef, progress, { merge: true });
    } catch (e) {
      console.warn('[RaphaelProgressService] Firestore sync offline or failed:', e);
    }
  }

  // ==========================================================================
  // CATALOGUE GLOBAL DES FONCTIONNALITÉS (Contrôle du Fondateur)
  // ==========================================================================

  /**
   * Fetches the global features catalog from Firestore or local storage.
   */
  static async getFeatures(): Promise<RaphaelFeature[]> {
    // 1. Try local cache first for speedy rendering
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

    // 2. Load from global firestore path `/raphaelFeatures`
    try {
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

    // 3. Fallback to cached features or initial seed
    if (cachedFeatures.length > 0) return cachedFeatures;
    localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(INITIAL_FEATURES));
    return INITIAL_FEATURES;
  }

  /**
   * Allows the Founder to create, modify or deploy a global feature in the catalog.
   */
  static async saveFeatureByFounder(feature: RaphaelFeature): Promise<void> {
    feature.updatedAt = new Date().toISOString();
    
    // Save locally
    const current = await this.getFeatures();
    const updated = current.filter(f => f.id !== feature.id);
    updated.push(feature);
    localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(updated));

    // Save to Firestore global collection
    if (db) {
      try {
        const docRef = doc(db, 'raphaelFeatures', feature.id);
        await setDoc(docRef, feature, { merge: true });
      } catch (err) {
        console.error('[RaphaelProgressService] Founder save to firestore failed:', err);
      }
    }
  }

  /**
   * Allows the Founder to delete a global feature.
   */
  static async deleteFeatureByFounder(featureId: string): Promise<void> {
    const current = await this.getFeatures();
    const updated = current.filter(f => f.id !== featureId);
    localStorage.setItem(FEATURES_STORAGE_KEY, JSON.stringify(updated));

    if (db) {
      try {
        const docRef = doc(db, 'raphaelFeatures', featureId);
        await deleteDoc(docRef);
      } catch (err) {
        console.error('[RaphaelProgressService] Founder deletion failed:', err);
      }
    }
  }

  // ==========================================================================
  // LOGIQUE DE DÉBLOCAGE INDIVIDUEL (Évaluation Server-Side/Service)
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

  /**
   * Scans and unlocks all features that the user has unlocked based on meeting conditions.
   */
  static async checkAndAutoUnlockFeatures(progress: RaphaelProgress): Promise<boolean> {
    const globalFeatures = await this.getFeatures();
    let updated = false;

    globalFeatures.forEach(feature => {
      const status = this.evaluateFeatureUnlockStatus(feature, progress);
      if (status === 'UNLOCKED' && !progress.unlockedFeatures.includes(feature.id)) {
        progress.unlockedFeatures.push(feature.id);
        updated = true;
      }
    });

    return updated;
  }

  // ==========================================================================
  // PROGRESSION UTILISATEUR & GESTIONNAIRE D'XP
  // ==========================================================================

  /**
   * Add XP to user's Raphaël progress. Returns true if leveled up.
   */
  static async addXp(amount: number, reason: string): Promise<{ leveledUp: boolean; newProgress: RaphaelProgress }> {
    if (amount <= 0) return { leveledUp: false, newProgress: await this.getProgress() };

    const progress = await this.getProgress();
    const oldLevel = progress.level;
    progress.xp += amount;

    // Level up calculation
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

    // Auto-unlock skills that meet the level requirement
    RAPHAEL_SKILLS_CATALOG.forEach(skill => {
      if (skill.levelRequired <= currentLevel) {
        progress.skills[skill.id] = true;
      }
    });

    // Run feature auto-unlock sweep
    await this.checkAndAutoUnlockFeatures(progress);

    await this.saveProgress(progress);
    console.log(`[RaphaelProgressService] Added ${amount} XP for "${reason}". Level: ${currentLevel} (Evolution: ${progress.evolution})`);

    return { leveledUp, newProgress: progress };
  }

  /**
   * Complete a specific mission and gain associated XP.
   */
  static async completeMission(missionId: string, xpReward: number): Promise<{ leveledUp: boolean; newProgress: RaphaelProgress }> {
    const progress = await this.getProgress();
    if (progress.missionsCompleted.includes(missionId)) {
      return { leveledUp: false, newProgress: progress };
    }

    progress.missionsCompleted.push(missionId);
    await this.checkAndAutoUnlockFeatures(progress);
    return this.addXp(xpReward, `Mission complétée: ${missionId}`);
  }

  /**
   * Tracks user interaction counts to assist custom features unlock conditions.
   */
  static async incrementConditionCount(key: string, amount = 1): Promise<RaphaelProgress> {
    const progress = await this.getProgress();
    if (!progress.conditionsProgress) {
      progress.conditionsProgress = {};
    }
    const current = progress.conditionsProgress[key] || 0;
    progress.conditionsProgress[key] = current + amount;

    await this.checkAndAutoUnlockFeatures(progress);
    await this.saveProgress(progress);
    return progress;
  }

  // ==========================================================================
  // ACTION TRIGGER HELPERS (Real actions only, zero fake XP)
  // ==========================================================================

  static async triggerConversationUse(): Promise<void> {
    await this.incrementConditionCount('conversation_queries', 1);
    await this.addXp(15, 'Utilisation de Raphaël (Conversation)');
  }

  static async triggerSafetyAction(): Promise<void> {
    await this.incrementConditionCount('safety_actions_verified', 1);
    await this.addXp(30, 'Action utile avec Raphaël (Vérification de sécurité)');
  }

  static async triggerRegularCheckin(): Promise<void> {
    const user = UserRepository.get();
    const userId = user?.id || 'guest_user_id';
    const checkinKey = `afrisos_raphael_last_checkin_${userId}`;
    const today = new Date().toDateString();
    const lastCheckin = localStorage.getItem(checkinKey);

    if (lastCheckin !== today) {
      localStorage.setItem(checkinKey, today);
      await this.incrementConditionCount('daily_checkins', 1);
      await this.addXp(25, 'Utilisation quotidienne régulière de Raphaël');
    }
  }
}
