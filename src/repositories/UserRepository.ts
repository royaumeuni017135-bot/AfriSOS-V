import { SentinelleUser } from '../types';
import { CURRENT_USER } from '../data/mockData';
import { isSupremeFounder } from '../config/founder';
import { isFounderOrCofounder } from '../utils/publicIdentity';

const USER_STORAGE_KEY = 'afrisos_user_v1';

export class UserRepository {
  /**
   * Enforces global reset rules for citizen profiles:
   * - Non-Sentinel citizens: trustScore = 10/100, eligibility progress counters = 0.
   * - Approved Sentinels & Founder: Preserved intact.
   */
  static sanitizeUser(user: SentinelleUser): SentinelleUser {
    if (!user) return user;
    
    const userId = user.id || (user as any).uid || (user as any).authorId;
    const hasSupremeClaim = 
      (user as any).claims?.supremeFounder === true || 
      (user as any).tokenClaims?.supremeFounder === true || 
      (user as any).supremeFounder === true;
    
    const isStrictSupremeFounder = userId === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' || hasSupremeClaim;
    
    if (isStrictSupremeFounder) {
      const isCo = user.role === 'COFOUNDER' || (user as any).displayRole === 'COFOUNDER';
      return {
        ...user,
        role: isCo ? ('COFOUNDER' as any) : 'FOUNDER',
        displayRole: isCo ? 'COFOUNDER' : 'FOUNDER',
        isOfficialNeighborhoodSentinelle: true,
        publicAvatar: user.avatar || user.publicAvatar || (user as any).photoURL || user.publicAvatar
      };
    }

    // Pour tout autre compte : ignorer et purger les prétentions de rôle ou badge fondateur venant du cache local
    const cleanedRole = (user.role === 'FOUNDER' || user.role === 'COFOUNDER') ? 'USER' : user.role;
    const rawBadge = (user as any).badgeTitle || '';
    const cleanedBadgeTitle = (rawBadge.includes('Fondateur') || rawBadge.includes('👑')) ? 'Membre AfriSOS' : (user as any).badgeTitle;

    const cleanedUser: SentinelleUser = {
      ...user,
      role: cleanedRole as any,
      displayRole: (user as any).displayRole === 'COFOUNDER' || (user as any).displayRole === 'FOUNDER' ? undefined : (user as any).displayRole,
      badgeTitle: cleanedBadgeTitle
    };
    delete (cleanedUser as any).isFounder;
    delete (cleanedUser as any).isCoFounder;

    const isSentinel = 
      cleanedUser.role === 'SENTINEL' || 
      cleanedUser.role === 'SENIOR_SENTINEL' || 
      cleanedUser.role === 'LEAD_SENTINEL' || 
      cleanedUser.isOfficialNeighborhoodSentinelle === true;

    if (!isSentinel) {
      return {
        ...cleanedUser,
        trustScore: typeof cleanedUser.trustScore === 'number' ? cleanedUser.trustScore : 10,
        totalReports: typeof cleanedUser.totalReports === 'number' ? cleanedUser.totalReports : 0,
        totalConfirmations: typeof cleanedUser.totalConfirmations === 'number' ? cleanedUser.totalConfirmations : 0,
        usefulIncidentsCount: typeof cleanedUser.usefulIncidentsCount === 'number' ? cleanedUser.usefulIncidentsCount : 0
      };
    }
    return cleanedUser;
  }

  static get(): SentinelleUser | null {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      return this.sanitizeUser(parsed);
    } catch {
      return null;
    }
  }

  static save(user: SentinelleUser): void {
    try {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } catch (e) {
      console.error('Failed to save user repository', e);
    }
  }

  static clear(): void {
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch (e) {
      console.error('Failed to clear user repository', e);
    }
  }

  static resetDemoData(): SentinelleUser {
    this.save(CURRENT_USER);
    return CURRENT_USER;
  }
}
