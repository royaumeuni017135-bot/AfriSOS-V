import { NotificationItem } from '../types';
import { INITIAL_NOTIFICATIONS } from '../data/mockData';
import { isMockIncident } from './IncidentRepository';
import { parseTimestampToMs, formatTimeAgo, getNotificationTimeAgo } from '../utils/timeAgo';

const NOTIFS_STORAGE_KEY_V2 = 'afrisos_notifs_v2';
const LEGACY_NOTIFS_STORAGE_KEY_V1 = 'afrisos_notifs_v1';

export class NotificationRepository {
  /** Notifications visibles (hors corbeille). */
  static getAll(): NotificationItem[] {
    return this.getAllIncludingTrashed().filter(n => !n.trashedAt);
  }

  /** Notifications en corbeille, les plus récemment supprimées d'abord. */
  static getTrashed(): NotificationItem[] {
    return this.getAllIncludingTrashed()
      .filter(n => Boolean(n.trashedAt))
      .sort((a, b) => String(b.trashedAt).localeCompare(String(a.trashedAt)));
  }

  /** Lecture simple du stockage, sans initialisation (évite toute boucle). */
  private static readStoredTrashed(): NotificationItem[] {
    try {
      const raw = localStorage.getItem(NOTIFS_STORAGE_KEY_V2);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((n: any) => n && n.id && n.trashedAt) : [];
    } catch {
      return [];
    }
  }

  static getAllIncludingTrashed(): NotificationItem[] {
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(LEGACY_NOTIFS_STORAGE_KEY_V1)) {
        localStorage.removeItem(LEGACY_NOTIFS_STORAGE_KEY_V1);
      }

      const raw = localStorage.getItem(NOTIFS_STORAGE_KEY_V2);
      if (!raw) {
        this.saveAll(INITIAL_NOTIFICATIONS);
        return INITIAL_NOTIFICATIONS;
      }
      const parsed: NotificationItem[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const nowMs = Date.now();
        return parsed
          .filter(n => !n.incidentId || !isMockIncident(n.incidentId))
          .map(n => {
            const directMs = parseTimestampToMs(n.createdAt) ?? parseTimestampToMs((n as any).timestamp);
            let resolvedCreatedAt = n.createdAt;
            if (directMs !== null) {
              resolvedCreatedAt = new Date(directMs).toISOString();
            } else if (typeof n.id === 'string') {
              const match = n.id.match(/^notif_(\d{10,15})(?:_|$)/);
              if (match) {
                const idMs = parseTimestampToMs(Number(match[1]));
                if (idMs !== null) {
                  resolvedCreatedAt = new Date(idMs).toISOString();
                }
              }
            }
            return {
              ...n,
              ...(resolvedCreatedAt ? { createdAt: resolvedCreatedAt } : {}),
              timeAgo: getNotificationTimeAgo({ ...n, createdAt: resolvedCreatedAt }, nowMs)
            };
          });
      }
      return [];
    } catch {
      return INITIAL_NOTIFICATIONS;
    }
  }

  static saveAll(notifs: NotificationItem[]): void {
    try {
      const cleanNotifs = (notifs || []).filter(n => !n.incidentId || !isMockIncident(n.incidentId));
      // Les notifications en corbeille sont conservées même si la liste reçue ne les contient pas
      const incomingIds = new Set(cleanNotifs.map(n => n.id));
      const keptTrash = this.readStoredTrashed().filter(n => !incomingIds.has(n.id));
      localStorage.setItem(NOTIFS_STORAGE_KEY_V2, JSON.stringify([...cleanNotifs, ...keptTrash]));
    } catch (e) {
      console.error('Failed to save notifications repository', e);
    }
  }

  static add(notifData: Omit<NotificationItem, 'id' | 'timeAgo' | 'read'> & { id?: string }): NotificationItem[] {
    if (notifData.id) {
      const existingById = this.getAll().find(n => n.id === notifData.id);
      if (existingById) {
        if (existingById.title === notifData.title && existingById.message === notifData.message && !existingById.read) {
          return this.getAll();
        }
        return this.upsert({ ...notifData, id: notifData.id });
      }
    }

    const all = this.getAll();
    // Anti-duplication immédiate (même titre, même message non lu)
    const isDuplicate = all.some(
      n => n.title === notifData.title && n.message === notifData.message && !n.read
    );
    if (isDuplicate) {
      return all;
    }

    const nowMs = Date.now();
    const createdAtMs = parseTimestampToMs(notifData.createdAt) ?? parseTimestampToMs((notifData as any).timestamp) ?? nowMs;
    const createdAtIso = new Date(createdAtMs).toISOString();

    const newNotif: NotificationItem = {
      ...notifData,
      id: notifData.id || `notif_${nowMs}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: createdAtIso,
      timeAgo: formatTimeAgo(createdAtMs, nowMs),
      read: false
    };
    const updated = [newNotif, ...all];
    this.saveAll(updated);
    return updated;
  }

  static upsert(notifData: Omit<NotificationItem, 'id' | 'timeAgo' | 'read'> & { id: string; read?: boolean }): NotificationItem[] {
    const all = this.getAllIncludingTrashed();
    const nowMs = Date.now();
    const createdAtMs = parseTimestampToMs(notifData.createdAt) ?? parseTimestampToMs((notifData as any).timestamp) ?? nowMs;
    const createdAtIso = new Date(createdAtMs).toISOString();

    const existing = all.find(n => n.id === notifData.id);
    const mergedNotif: NotificationItem = {
      ...(existing || {}),
      ...notifData,
      id: notifData.id,
      createdAt: createdAtIso,
      timeAgo: formatTimeAgo(createdAtMs, nowMs),
      read: typeof notifData.read === 'boolean' ? notifData.read : false
    };

    const remaining = all.filter(n => n.id !== notifData.id);
    const updated = [mergedNotif, ...remaining];
    this.saveAll(updated);
    return updated.filter(n => !n.trashedAt);
  }

  /** Vrai si la notification existe, même en corbeille. */
  static hasAnyById(id: string): boolean {
    return this.getAllIncludingTrashed().some(n => n.id === id);
  }

  /** Met des notifications à la corbeille (récupérables 30 jours). */
  static moveToTrash(ids: string[]): NotificationItem[] {
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    const all = this.getAllIncludingTrashed().map(n =>
      idSet.has(n.id) && !n.trashedAt ? { ...n, trashedAt: nowIso } : n
    );
    this.saveAll(all);
    return all.filter(n => !n.trashedAt);
  }

  static restoreFromTrash(ids: string[]): NotificationItem[] {
    const idSet = new Set(ids);
    const all = this.getAllIncludingTrashed().map(n => {
      if (!idSet.has(n.id) || !n.trashedAt) return n;
      const { trashedAt, ...rest } = n;
      return rest as NotificationItem;
    });
    this.saveAll(all);
    return all.filter(n => !n.trashedAt);
  }

  /** Suppression définitive (uniquement ce qui est déjà en corbeille). */
  static deleteForever(ids: string[]): void {
    const idSet = new Set(ids);
    const all = this.getAllIncludingTrashed().filter(n => !(idSet.has(n.id) && n.trashedAt));
    try {
      localStorage.setItem(NOTIFS_STORAGE_KEY_V2, JSON.stringify(all));
    } catch (e) {
      console.error('Failed to delete notifications', e);
    }
  }

  static emptyTrash(): void {
    this.deleteForever(this.getTrashed().map(n => n.id));
  }

  /** Durée de conservation de la corbeille choisie par la personne (7, 15 ou 30 jours ; 30 par défaut). */
  static getTrashRetentionDays(): number {
    try {
      const v = parseInt(localStorage.getItem('afrisos_trash_days') || '', 10);
      return v === 7 || v === 15 || v === 30 ? v : 30;
    } catch { return 30; }
  }

  static setTrashRetentionDays(days: 7 | 15 | 30): void {
    try { localStorage.setItem('afrisos_trash_days', String(days)); } catch { /* stockage indisponible */ }
  }

  /** Efface définitivement ce qui est en corbeille depuis plus de N jours (réglage de la personne). */
  static purgeOldTrash(days: number = this.getTrashRetentionDays()): void {
    const limit = Date.now() - days * 24 * 60 * 60 * 1000;
    const old = this.getTrashed().filter(n => {
      const t = new Date(n.trashedAt as string).getTime();
      return !isNaN(t) && t < limit;
    });
    if (old.length > 0) this.deleteForever(old.map(n => n.id));
  }

  static markAllRead(): NotificationItem[] {
    const all = this.getAll();
    const updated = all.map(n => ({ ...n, read: true }));
    this.saveAll(updated);
    return updated;
  }

  static resetDemoData(): NotificationItem[] {
    this.saveAll(INITIAL_NOTIFICATIONS);
    return INITIAL_NOTIFICATIONS;
  }
}
