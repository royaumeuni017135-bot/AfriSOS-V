import { SentinelleUser } from '../types';
import { CURRENT_USER } from '../data/mockData';

const USER_STORAGE_KEY = 'afrisos_user_v1';

export class UserRepository {
  /**
   * Enforces global reset rules for citizen profiles:
   * - Non-Sentinel citizens: trustScore = 10/100, eligibility progress counters = 0.
   * - Approved Sentinels & Founder: Preserved intact.
   */
  static sanitizeUser(user: SentinelleUser): SentinelleUser {
    if (!user) return user;
    
    const emailNorm = (user.email || '').toLowerCase().trim();
    const isFounder = 
      emailNorm === 'jhs.kmj7@gmail.com' || 
      emailNorm === 'royaumeuni017135@gmail.com' || 
      user.role === 'FOUNDER' || 
      (user as any).displayRole === 'COFOUNDER' || 
      (user as any).isCoFounder === true || 
      (user as any).isFounder === true;

    if (isFounder) {
      return {
        ...user,
        role: 'FOUNDER',
        displayRole: (user as any).displayRole || 'COFOUNDER',
        isOfficialNeighborhoodSentinelle: true
      };
    }

    const isSentinel = 
      user.role === 'SENTINEL' || 
      user.role === 'SENIOR_SENTINEL' || 
      user.role === 'LEAD_SENTINEL' || 
      user.isOfficialNeighborhoodSentinelle;

    if (!isSentinel) {
      return {
        ...user,
        trustScore: 10,
        totalReports: 0,
        totalConfirmations: 0,
        usefulIncidentsCount: 0
      };
    }
    return user;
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
