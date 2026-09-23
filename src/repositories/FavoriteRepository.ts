import { FavoritePlace } from '../types';
import { INITIAL_FAVORITES } from '../data/mockData';
import { UserRepository } from './UserRepository';

const FAVORITES_STORAGE_KEY = 'afrisos_favorites_v1';

export class FavoriteRepository {
  private static getIsolatedKey(): string {
    try {
      const user = UserRepository.get();
      if (user && user.id && user.id !== 'guest_user_id') {
        return `${FAVORITES_STORAGE_KEY}_${user.id}`;
      }
    } catch {
      // ignore
    }
    return FAVORITES_STORAGE_KEY;
  }

  static getAll(): FavoritePlace[] {
    try {
      const key = this.getIsolatedKey();
      let raw = localStorage.getItem(key);
      if (!raw) {
        // Migration douce : restore from unisolated key if it exists
        const baseRaw = localStorage.getItem(FAVORITES_STORAGE_KEY);
        if (baseRaw) {
          localStorage.setItem(key, baseRaw);
          localStorage.removeItem(FAVORITES_STORAGE_KEY);
          raw = baseRaw;
        } else {
          this.saveAll(INITIAL_FAVORITES);
          return INITIAL_FAVORITES;
        }
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_FAVORITES;
    }
  }

  static saveAll(favorites: FavoritePlace[]): void {
    try {
      const key = this.getIsolatedKey();
      localStorage.setItem(key, JSON.stringify(favorites));
    } catch (e) {
      console.error('Failed to save favorites repository', e);
    }
  }

  static add(fav: Omit<FavoritePlace, 'id'>): FavoritePlace[] {
    const all = this.getAll();
    const newFav: FavoritePlace = {
      ...fav,
      id: `fav_${Date.now()}`
    };
    const updated = [newFav, ...all];
    this.saveAll(updated);
    return updated;
  }

  static update(id: string, updates: Partial<FavoritePlace>): FavoritePlace[] {
    const all = this.getAll();
    const updated = all.map(f => f.id === id ? { ...f, ...updates } : f);
    this.saveAll(updated);
    return updated;
  }

  static delete(id: string): FavoritePlace[] {
    const all = this.getAll();
    const updated = all.filter(f => f.id !== id);
    this.saveAll(updated);
    return updated;
  }

  static resetDemoData(): FavoritePlace[] {
    this.saveAll(INITIAL_FAVORITES);
    return INITIAL_FAVORITES;
  }
}

