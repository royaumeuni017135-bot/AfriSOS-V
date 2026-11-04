import { NotificationItem } from '../types';
import { INITIAL_NOTIFICATIONS } from '../data/mockData';
import { isMockIncident } from './IncidentRepository';
import { parseTimestampToMs, formatTimeAgo, getNotificationTimeAgo } from '../utils/timeAgo';

const NOTIFS_STORAGE_KEY_V2 = 'afrisos_notifs_v2';
const LEGACY_NOTIFS_STORAGE_KEY_V1 = 'afrisos_notifs_v1';

export class NotificationRepository {
  static getAll(): NotificationItem[] {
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
      localStorage.setItem(NOTIFS_STORAGE_KEY_V2, JSON.stringify(cleanNotifs));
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
    const all = this.getAll();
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
    return updated;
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
