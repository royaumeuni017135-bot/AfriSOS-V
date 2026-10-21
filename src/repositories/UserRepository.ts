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
    
    if (isSupremeFounder(user) || isFounderOrCofounder(user)) {
      const isCo = user.role === 'COFOUNDER' || (user as any).displayRole === 'COFOUNDER';
      return {
        ...user,
        role: isCo ? ('COFOUNDER' as any) : 'FOUNDER',
        displayRole: isCo ? 'COFOUNDER' : 'FOUNDER',
        isOfficialNeighborhoodSentinelle: true,
        publicAvatar: user.avatar || user.publicAvatar || (user as any).photoURL || user.publicAvatar
      };
    }

    // Pour tout autre compte : ignorer les prétentions de rôle fondateur/cofondateur venant du cache local
    const cleanedRole = user.role === 'FOUNDER' ? 'USER' : user.role;
    const cleanedUser: SentinelleUser = {
      ...user,
      role: cleanedRole as any,
      displayRole: (user as any).displayRole === 'COFOUNDER' ? undefined : (user as any).displayRole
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
