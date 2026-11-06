import { Badge, SentinelleUser, Incident } from '../types';
import { ALL_BADGES, BadgeDefinition, computeBadgeProgress, BADGE_CATEGORY_LABELS } from '../shared/badges';
import { auth } from '../config/firebase';

export { ALL_BADGES, computeBadgeProgress, BADGE_CATEGORY_LABELS };
export type { BadgeDefinition };

export interface ServerBadgesCheckResponse {
  success: boolean;
  badges?: Badge[];
  newlyUnlocked?: Badge[];
  error?: string;
}

export class BadgeService {
  private static isChecking = false;
  private static lastCheckTime = 0;
  private static localCelebratedIds = new Set<string>();

  /**
   * Appelle l'attribution et la synchronisation des badges côté serveur (/api/badges/check).
   * Uniquement pour un utilisateur connecté.
   * Protégé contre les appels simultanés ou redondants rapprochés (throttle 2s).
   */
  public static async checkServerBadges(force = false): Promise<Badge[]> {
    const currentUser = auth.currentUser;
    if (!currentUser) return [];

    const now = Date.now();
    if (!force && this.isChecking) return [];
    if (!force && now - this.lastCheckTime < 2000) return [];

    this.isChecking = true;
    this.lastCheckTime = now;

    try {
      const token = await currentUser.getIdToken();
      if (!token) return [];

      const res = await fetch('/api/badges/check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        if (res.status === 429) {
          // Le rate-limit (10/h) ne doit pas bloquer l'ouverture du profil : aucune alerte ni erreur utilisateur
          return [];
        }
        return [];
      }

      const data: ServerBadgesCheckResponse = await res.json();
      if (data.success && Array.isArray(data.newlyUnlocked) && data.newlyUnlocked.length > 0) {
        // Filtrer les badges déjà célébrés dans la session courante ou ayant déjà celebratedAt
        const uncelebrated = data.newlyUnlocked.filter(b => !b.celebratedAt && !this.localCelebratedIds.has(b.id));
        if (uncelebrated.length > 0) {
          uncelebrated.forEach(b => this.localCelebratedIds.add(b.id));
          // Émettre un événement pour la modale de félicitations globale
          window.dispatchEvent(new CustomEvent('afrisos_celebrate_badges', {
            detail: { badges: uncelebrated }
          }));
        }
      }

      return data.badges || [];
    } catch {
      return [];
    } finally {
      this.isChecking = false;
    }
  }

  /**
   * Enregistre côté serveur qu'un ou plusieurs badges ont été célébrés dans l'UI (celebratedAt).
   */
  public static async markBadgeCelebrated(badgeId: string): Promise<boolean> {
    return this.markBadgesCelebrated([badgeId]);
  }

  public static async markBadgesCelebrated(badgeIds: string[]): Promise<boolean> {
    if (!badgeIds || badgeIds.length === 0) return true;
    badgeIds.forEach(id => this.localCelebratedIds.add(id));
    const currentUser = auth.currentUser;
    if (!currentUser) return false;

    try {
      const token = await currentUser.getIdToken();
      if (!token) return false;

      const res = await fetch('/api/badges/celebrate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ badgeIds })
      });

      return res.ok;
    } catch (err) {
      console.warn('[BadgeService] Échec appel /api/badges/celebrate:', err);
      return false;
    }
  }
}

/**
 * Rétro-compatibilité pour les appels locaux (ex: tests offline / fallback mémoire).
 * Ne persiste pas en base de données (seul le serveur Admin SDK peut écrire badges).
 */
export function checkAndUnlockBadges(user: SentinelleUser, _userIncidents?: Incident[]): { updatedBadges: Badge[]; newlyUnlocked: Badge[] } {
  const currentBadgesMap = new Map((user.badges || []).map(b => [b.id, b]));
  const newlyUnlocked: Badge[] = [];

  const updatedBadges: Badge[] = ALL_BADGES.map((badgeDef) => {
    const existing = currentBadgesMap.get(badgeDef.id);
    let shouldUnlock = existing ? existing.unlocked : false;

    // Seuls les badges mesurables côté serveur sont évalués
    if (!shouldUnlock && badgeDef.isServerMeasurable) {
      if (badgeDef.id === 'b1' && (user.totalReports || 0) >= 1) shouldUnlock = true;
      if (badgeDef.id === 'b2' && (user.totalReports || 0) >= 5) shouldUnlock = true;
      if (badgeDef.id === 'b4' && (user.totalConfirmations || 0) >= 5) shouldUnlock = true;
      if (badgeDef.id === 'b5' && (user.totalReports || 0) >= 10 && (user.trustScore || 0) >= 80) shouldUnlock = true;
      if (badgeDef.id === 'b6' && (user.points || 0) >= 500) shouldUnlock = true;
      if (badgeDef.id === 'b8' && (user.points || 0) >= 1000) shouldUnlock = true;
    }

    const isNowUnlocked = shouldUnlock;
    const unlockedAt = isNowUnlocked ? (existing?.unlockedAt || new Date().toISOString()) : undefined;

    const finalBadge: Badge = {
      ...badgeDef,
      unlocked: isNowUnlocked,
      unlockedAt,
      celebratedAt: existing?.celebratedAt,
      congratsMessage: existing?.congratsMessage || badgeDef.defaultCongrats
    };

    if (isNowUnlocked && (!existing || !existing.unlocked)) {
      newlyUnlocked.push(finalBadge);
    }

    return finalBadge;
  });

  return { updatedBadges, newlyUnlocked };
}
