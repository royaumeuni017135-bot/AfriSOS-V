import { NotificationItem } from '../types';
import { INITIAL_NOTIFICATIONS } from '../data/mockData';
import { isMockIncident } from './IncidentRepository';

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
        return parsed.filter(n => !n.incidentId || !isMockIncident(n.incidentId));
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

  static add(notifData: Omit<NotificationItem, 'id' | 'timeAgo' | 'read'>): NotificationItem[] {
    const all = this.getAll();
    // Anti-duplication immédiate (même titre, même message non lu)
    const isDuplicate = all.some(
      n => n.title === notifData.title && n.message === notifData.message && !n.read
    );
    if (isDuplicate) {
      return all;
    }

    const newNotif: NotificationItem = {
      ...notifData,
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timeAgo: 'À l\'instant',
      read: false
    };
    const updated = [newNotif, ...all];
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
