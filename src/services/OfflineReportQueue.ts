import { IncidentType } from '../types';
import { addIncident } from '../utils/storage';
import { NotificationService } from './NotificationService';

export interface QueuedReportPayload {
  reportKey: string;
  type: IncidentType;
  title: string;
  description: string;
  location: {
    lat: number;
    lng: number;
    addressName: string;
    city: string;
    district?: string;
  };
  severity: 'faible' | 'modere' | 'eleve' | 'critique';
  mediaUrl?: string;
  queuedAt: string;
}

const OFFLINE_QUEUE_KEY = 'afrisos_pending_reports_v1';
const PROCESSED_KEYS_KEY = 'afrisos_processed_report_keys_v1';

export class OfflineReportQueue {
  private static isSyncing = false;

  public static getQueuedReports(): QueuedReportPayload[] {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  public static saveQueuedReports(reports: QueuedReportPayload[]): void {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(reports));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_offline_queue_updated', { detail: reports }));
      }
    } catch (e) {
      console.error('[OfflineReportQueue] Erreur de sauvegarde dans le localStorage:', e);
    }
  }

  public static enqueueReport(payload: QueuedReportPayload): void {
    const queue = this.getQueuedReports();
    // Anti-duplicate check
    if (queue.some(r => r.reportKey === payload.reportKey) || this.hasProcessedReportKey(payload.reportKey)) {
      console.warn('[OfflineReportQueue] Signalement déjà présent ou déjà traité:', payload.reportKey);
      return;
    }
    const updated = [payload, ...queue];
    this.saveQueuedReports(updated);

    NotificationService.dispatchNotification({
      title: '📶 Signalement conservé hors-ligne',
      message: `Votre signalement "${payload.title}" a été sauvegardé localement. Il sera resynchronisé dès le retour du réseau.`,
      type: 'system',
      severity: 'faible'
    });
  }

  public static removeQueuedReport(reportKey: string): void {
    const queue = this.getQueuedReports();
    const updated = queue.filter(r => r.reportKey !== reportKey);
    this.saveQueuedReports(updated);
  }

  public static hasProcessedReportKey(reportKey: string): boolean {
    try {
      const raw = localStorage.getItem(PROCESSED_KEYS_KEY);
      if (!raw) return false;
      const keys: string[] = JSON.parse(raw);
      return keys.includes(reportKey);
    } catch {
      return false;
    }
  }

  public static markReportKeyProcessed(reportKey: string): void {
    try {
      const raw = localStorage.getItem(PROCESSED_KEYS_KEY);
      const keys: string[] = raw ? JSON.parse(raw) : [];
      if (!keys.includes(reportKey)) {
        keys.push(reportKey);
        // Keep last 200 keys
        const trimmed = keys.slice(-200);
        localStorage.setItem(PROCESSED_KEYS_KEY, JSON.stringify(trimmed));
      }
    } catch (e) {
      console.error('[OfflineReportQueue] Erreur d\'enregistrement de la clé traitée:', e);
    }
  }

  public static async syncOfflineQueue(): Promise<{ syncedCount: number; errors: number }> {
    if (this.isSyncing) return { syncedCount: 0, errors: 0 };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { syncedCount: 0, errors: 0 };
    }

    const queue = this.getQueuedReports();
    if (queue.length === 0) return { syncedCount: 0, errors: 0 };

    this.isSyncing = true;
    let syncedCount = 0;
    let errors = 0;

    for (const report of queue) {
      if (this.hasProcessedReportKey(report.reportKey)) {
        this.removeQueuedReport(report.reportKey);
        continue;
      }

      try {
        addIncident({
          type: report.type,
          title: report.title,
          description: report.description,
          location: report.location,
          severity: report.severity,
          mediaUrl: report.mediaUrl
        });

        this.markReportKeyProcessed(report.reportKey);
        this.removeQueuedReport(report.reportKey);
        syncedCount++;

        NotificationService.dispatchNotification({
          title: `✅ Signalement resynchronisé : ${report.title}`,
          message: `Votre signalement enregistré hors-ligne a été réexpédié et publié sur la carte.`,
          type: 'community',
          severity: 'faible'
        });
      } catch (err) {
        console.error('[OfflineReportQueue] Échec de resynchronisation du signalement:', report.reportKey, err);
        errors++;
      }
    }

    this.isSyncing = false;
    return { syncedCount, errors };
  }
}

// Global window event listener for automatic reconnect sync
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    OfflineReportQueue.syncOfflineQueue().catch(err => {
      console.warn('[OfflineReportQueue] Erreur de sync auto online:', err);
    });
  });
}
