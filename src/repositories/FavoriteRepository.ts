import { FavoritePlace } from '../types';
import { INITIAL_FAVORITES } from '../data/mockData';

const FAVORITES_STORAGE_KEY = 'afrisos_favorites_v1';

export class FavoriteRepository {
  static getAll(): FavoritePlace[] {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!raw) {
        this.saveAll(INITIAL_FAVORITES);
        return INITIAL_FAVORITES;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_FAVORITES;
    }
  }

  static saveAll(favorites: FavoritePlace[]): void {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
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
