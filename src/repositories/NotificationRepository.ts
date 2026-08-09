import { NotificationItem } from '../types';
import { INITIAL_NOTIFICATIONS } from '../data/mockData';

const NOTIFS_STORAGE_KEY = 'afrisos_notifs_v1';

export class NotificationRepository {
  static getAll(): NotificationItem[] {
    try {
      const raw = localStorage.getItem(NOTIFS_STORAGE_KEY);
      if (!raw) {
        this.saveAll(INITIAL_NOTIFICATIONS);
        return INITIAL_NOTIFICATIONS;
      }
      return JSON.parse(raw);
    } catch {
      return INITIAL_NOTIFICATIONS;
    }
  }

  static saveAll(notifs: NotificationItem[]): void {
    try {
      localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(notifs));
    } catch (e) {
      console.error('Failed to save notifications repository', e);
    }
  }

  static add(notifData: Omit<NotificationItem, 'id' | 'timeAgo' | 'read'>): NotificationItem[] {
    const all = this.getAll();
    const newNotif: NotificationItem = {
      ...notifData,
      id: `notif_${Date.now()}`,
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
