import { FavoritePlace } from '../types';
import { INITIAL_FAVORITES } from '../data/mockData';
import { UserRepository } from './UserRepository';
import { db, auth } from '../config/firebase';
import { collection, doc, setDoc, getDocs, deleteDoc } from 'firebase/firestore';

const FAVORITES_STORAGE_KEY = 'afrisos_favorites_v1';
const SYNCED_IDS_KEY = 'afrisos_favorites_synced_ids_v1';
// Collection à part (et non « favoritePlaces ») : les lieux surveillés de cette dernière déclenchent des alertes serveur.
const REMOTE_COLLECTION = 'profileFavorites';

export const MAX_FAVORITES = 30;
const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
export const isValidCoord = (lat: unknown, lng: unknown): boolean =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) &&
  Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

export class FavoriteRepository {
  /** Raison du refus (texte pour la personne) ou null si l'ajout est possible. */
  static addRefusal(fav: Pick<FavoritePlace, 'label' | 'address' | 'lat' | 'lng' | 'customName'>): string | null {
    if (!isValidCoord(fav.lat, fav.lng)) return "Cette adresse n'a pas pu être localisée. Ajoute le quartier ou la ville.";
    const all = this.getAll();
    if (all.length >= MAX_FAVORITES) return `Tu as atteint la limite de ${MAX_FAVORITES} lieux favoris. Supprime-en un pour en ajouter.`;
    if (all.some(f => norm(f.address) === norm(fav.address) && norm(f.label) === norm(fav.label) && norm(f.customName) === norm(fav.customName))) {
      return 'Ce lieu est déjà dans tes favoris.';
    }
    return null;
  }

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
    if (this.addRefusal(fav as any)) return all;
    const newFav: FavoritePlace = {
      ...fav,
      id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    };
    const updated = [newFav, ...all];
    this.saveAll(updated);
    void this.pushRemote(newFav);
    return updated;
  }

  static update(id: string, updates: Partial<FavoritePlace>): FavoritePlace[] {
    const all = this.getAll();
    const updated = all.map(f => f.id === id ? { ...f, ...updates } : f);
    this.saveAll(updated);
    const changed = updated.find(f => f.id === id);
    if (changed) void this.pushRemote(changed);
    return updated;
  }

  static delete(id: string): FavoritePlace[] {
    const all = this.getAll();
    const updated = all.filter(f => f.id !== id);
    this.saveAll(updated);
    void this.removeRemote(id);
    return updated;
  }

  static resetDemoData(): FavoritePlace[] {
    this.saveAll(INITIAL_FAVORITES);
    return INITIAL_FAVORITES;
  }

  // ------------------------------------------------------------------
  // Synchronisation entre téléphones (compte connecté seulement).
  // Le téléphone reste prioritaire et fonctionne hors ligne : une erreur réseau ne bloque jamais l'écran.
  // ------------------------------------------------------------------
  private static currentUid(): string | null {
    const uid = auth?.currentUser?.uid;
    return uid && uid !== 'guest_user_id' ? uid : null;
  }

  private static getSyncedIds(uid: string): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(`${SYNCED_IDS_KEY}_${uid}`) || '[]');
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch { return []; }
  }

  private static setSyncedIds(uid: string, ids: string[]): void {
    try { localStorage.setItem(`${SYNCED_IDS_KEY}_${uid}`, JSON.stringify(Array.from(new Set(ids)))); } catch { /* ignore */ }
  }

  private static async pushRemote(fav: FavoritePlace): Promise<void> {
    const uid = this.currentUid();
    if (!uid || !db) return;
    try {
      const clean = JSON.parse(JSON.stringify({ ...fav, userId: uid }));
      await setDoc(doc(db, `users/${uid}/${REMOTE_COLLECTION}/${fav.id}`), clean, { merge: true });
      this.setSyncedIds(uid, [...this.getSyncedIds(uid), fav.id]);
    } catch (err) {
      console.warn('[FavoriteRepository] sync (écriture) impossible pour le moment:', err);
    }
  }

  private static async removeRemote(id: string): Promise<void> {
    const uid = this.currentUid();
    if (!uid || !db) return;
    try {
      await deleteDoc(doc(db, `users/${uid}/${REMOTE_COLLECTION}/${id}`));
      this.setSyncedIds(uid, this.getSyncedIds(uid).filter((x) => x !== id));
    } catch (err) {
      console.warn('[FavoriteRepository] sync (suppression) impossible pour le moment:', err);
    }
  }

  /**
   * Fusionne les favoris du compte (en ligne) avec ceux du téléphone :
   * - un favori en ligne absent du téléphone est ajouté ;
   * - un favori du téléphone jamais envoyé est envoyé ;
   * - un favori déjà synchronisé avant mais disparu en ligne a été supprimé sur un autre téléphone : il est retiré ici.
   */
  static async syncFromRemote(): Promise<FavoritePlace[]> {
    const local = this.getAll();
    const uid = this.currentUid();
    if (!uid || !db) return local;
    try {
      const snap = await getDocs(collection(db, `users/${uid}/${REMOTE_COLLECTION}`));
      const remote = new Map<string, FavoritePlace>();
      snap.forEach((d) => {
        const data: any = d.data();
        if (data && (data.id || d.id)) remote.set(String(data.id || d.id), { ...data, id: String(data.id || d.id) } as FavoritePlace);
      });
      const syncedBefore = new Set(this.getSyncedIds(uid));
      const merged = new Map<string, FavoritePlace>();
      const toPush: FavoritePlace[] = [];
      for (const l of local) {
        if (remote.has(l.id)) merged.set(l.id, remote.get(l.id)!);
        else if (syncedBefore.has(l.id)) continue; // supprimé ailleurs
        else { merged.set(l.id, l); toPush.push(l); }
      }
      remote.forEach((r, id) => { if (!merged.has(id)) merged.set(id, r); });
      const result = Array.from(merged.values());
      this.saveAll(result);
      this.setSyncedIds(uid, Array.from(remote.keys()));
      for (const f of toPush) await this.pushRemote(f);
      return result;
    } catch (err) {
      console.warn('[FavoriteRepository] synchronisation impossible pour le moment:', err);
      return local;
    }
  }
}
