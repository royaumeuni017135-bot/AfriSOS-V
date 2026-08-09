import { SentinelleUser } from '../types';
import { CURRENT_USER } from '../data/mockData';

const USER_STORAGE_KEY = 'afrisos_user_v1';

export class UserRepository {
  static get(): SentinelleUser {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      if (!raw) {
        this.save(CURRENT_USER);
        return CURRENT_USER;
      }
      return JSON.parse(raw);
    } catch {
      return CURRENT_USER;
    }
  }

  static save(user: SentinelleUser): void {
    try {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } catch (e) {
      console.error('Failed to save user repository', e);
    }
  }

  static resetDemoData(): SentinelleUser {
    this.save(CURRENT_USER);
    return CURRENT_USER;
  }
}
