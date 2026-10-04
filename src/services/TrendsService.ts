import { doc, getDoc, setDoc, onSnapshot, collection, addDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { TrendsConfig, PinnedTrend } from '../types';
import { VigilanceFeedItem } from '../hooks/useUnifiedFeed';

export const DEFAULT_TRENDS_CONFIG: TrendsConfig = {
  enabled: true,
  maxCards: 5,
  autoEnabled: true,
  autoMinConfirmations: 5,
  autoWindowHours: 24,
  pinned: [],
  hidden: [],
  includeRaphaelSummary: false,
  includeEditorial: false,
  updatedAt: new Date().toISOString(),
  updatedBy: 'system'
};

/**
 * Service Souverain de Gestion du Module Tendances (publicConfig/trends)
 */
export class TrendsService {
  /**
   * Souscription temps réel aux paramètres des tendances
   */
  static subscribeConfig(onUpdate: (config: TrendsConfig) => void): () => void {
    const docRef = doc(db, 'publicConfig', 'trends');
    return onSnapshot(docRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as Partial<TrendsConfig>;
        onUpdate({
          ...DEFAULT_TRENDS_CONFIG,
          ...data,
          pinned: Array.isArray(data.pinned) ? data.pinned : [],
          hidden: Array.isArray(data.hidden) ? data.hidden : []
        });
      } else {
        onUpdate(DEFAULT_TRENDS_CONFIG);
      }
    }, (err) => {
      console.warn('[TrendsService] Subscription warning, fallback default:', err);
      onUpdate(DEFAULT_TRENDS_CONFIG);
    });
  }

  /**
   * Lecture asynchrone unique
   */
  static async getConfig(): Promise<TrendsConfig> {
    try {
      const docRef = doc(db, 'publicConfig', 'trends');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as Partial<TrendsConfig>;
        return {
          ...DEFAULT_TRENDS_CONFIG,
          ...data,
          pinned: Array.isArray(data.pinned) ? data.pinned : [],
          hidden: Array.isArray(data.hidden) ? data.hidden : []
        };
      }
    } catch (err) {
      console.warn('[TrendsService] getConfig error:', err);
    }
    return DEFAULT_TRENDS_CONFIG;
  }

  /**
   * Sauvegarde souveraine Fondateur avec journalisation audit trail
   */
  static async saveConfig(
    updatedConfig: Partial<TrendsConfig>,
    founderEmail: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const current = await this.getConfig();
      const finalConfig: TrendsConfig = {
        ...current,
        ...updatedConfig,
        updatedAt: new Date().toISOString(),
        updatedBy: founderEmail
      };

      const docRef = doc(db, 'publicConfig', 'trends');
      await setDoc(docRef, finalConfig);

      // Journalisation obligatoire dans deploymentAuditLogs
      try {
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: new Date().toISOString(),
          who: founderEmail,
          action: 'UPDATE_TRENDS_CONFIG',
          targetId: 'publicConfig/trends',
          details: `Mise à jour configuration tendances: enabled=${finalConfig.enabled}, maxCards=${finalConfig.maxCards}, autoEnabled=${finalConfig.autoEnabled}, pinnedCount=${finalConfig.pinned.length}, hiddenCount=${finalConfig.hidden.length}`
        });
      } catch (auditErr) {
        console.warn('[TrendsService] Audit log creation non-blocking error:', auditErr);
      }

      return { success: true };
    } catch (err: any) {
      console.error('[TrendsService] saveConfig error:', err);
      return { success: false, error: err?.message || 'Échec de l\'enregistrement dans publicConfig/trends' };
    }
  }

  /**
   * Formule de calcul du score de tendance automatique.
   * Score = confirmationsHumaines * (1 - (ageEnHeures / autoWindowHours))
   */
  static calculateTrendScore(
    humanConfirmationsCount: number,
    createdAtIso: string,
    autoWindowHours: number
  ): number {
    if (humanConfirmationsCount <= 0 || autoWindowHours <= 0) return 0;
    const createdTime = new Date(createdAtIso).getTime();
    if (isNaN(createdTime)) return 0;

    const ageMs = Date.now() - createdTime;
    const ageHours = ageMs / (1000 * 3600);

    if (ageHours < 0 || ageHours > autoWindowHours) return 0;

    const freshness = 1 - (ageHours / autoWindowHours); // Décroissance linéaire de 1 à 0
    return Math.max(0, humanConfirmationsCount * freshness);
  }

  /**
   * Calcul du nombre de confirmations humaines authentiques (exclut l'auteur)
   */
  static getHumanConfirmationsCount(item: VigilanceFeedItem): number {
    if (item.itemType === 'PUBLICATION' && item.publicationData) {
      const pub = item.publicationData;
      const rawCount = pub.likesCount || pub.likedBy?.length || 0;
      const authorSelfLiked = pub.likedBy && pub.authorId && pub.likedBy.includes(pub.authorId);
      return Math.max(0, rawCount - (authorSelfLiked ? 1 : 0));
    }

    if (item.itemType === 'INCIDENT' && item.incidentData) {
      const inc = item.incidentData;
      const rawCount = inc.confirmationsCount || 0;
      const authorSelfConfirmed = inc.confirmerIds && inc.authorId && inc.confirmerIds.includes(inc.authorId);
      return Math.max(0, rawCount - (authorSelfConfirmed ? 1 : 0));
    }

    return 0;
  }
}
