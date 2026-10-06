import { IncidentType } from '../types';
import { addIncident } from '../utils/storage';
import { NotificationService } from './NotificationService';
import { MediaUploadService } from './MediaUploadService';
import { PublicationService } from './PublicationService';
import { generateStablePublicPseudo } from '../utils/publicIdentity';

export interface QueuedReportPayload {
  reportKey: string;
  itemType?: 'INCIDENT' | 'PUBLICATION';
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
  mediaType?: 'PHOTO' | 'VIDEO';
  authorId?: string;
  authorName?: string;
  authorAvatar?: string;
  authorLevel?: string;
  emergencyEventId?: string;
  emergencyTitle?: string;
  queuedAt: string;
}

const OFFLINE_QUEUE_KEY = 'afrisos_pending_reports_v1';
const PROCESSED_KEYS_KEY = 'afrisos_processed_report_keys_v1';

// Zero-dependency IndexedDB helper for storing offline binary files safely
function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB indisponible'));
    }
    const req = window.indexedDB.open('afrisos_offline_media_db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('media_files')) {
        db.createObjectStore('media_files');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function storeOfflineMediaFile(key: string, file: File): Promise<void> {
  try {
    const db = await openMediaDB();
    const tx = db.transaction('media_files', 'readwrite');
    const store = tx.objectStore('media_files');
    store.put(file, key);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('[OfflineReportQueue] IndexedDB save media warning:', e);
  }
}

export async function getOfflineMediaFile(key: string): Promise<File | null> {
  try {
    const db = await openMediaDB();
    const tx = db.transaction('media_files', 'readonly');
    const store = tx.objectStore('media_files');
    const req = store.get(key);
    return new Promise((resolve) => {
      req.onsuccess = () => resolve((req.result as File) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteOfflineMediaFile(key: string): Promise<void> {
  try {
    const db = await openMediaDB();
    const tx = db.transaction('media_files', 'readwrite');
    const store = tx.objectStore('media_files');
    store.delete(key);
  } catch {
    // ignore
  }
}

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

  public static async enqueueReport(payload: QueuedReportPayload, mediaFile?: File | null): Promise<void> {
    const queue = this.getQueuedReports();
    if (queue.some(r => r.reportKey === payload.reportKey) || this.hasProcessedReportKey(payload.reportKey)) {
      console.warn('[OfflineReportQueue] Élément déjà présent ou déjà traité:', payload.reportKey);
      return;
    }

    if (mediaFile) {
      await storeOfflineMediaFile(payload.reportKey, mediaFile);
    }

    const updated = [payload, ...queue];
    this.saveQueuedReports(updated);

    const isPub = payload.itemType === 'PUBLICATION';
    NotificationService.dispatchNotification({
      title: isPub ? '📶 Publication conservée hors-ligne' : '📶 Signalement conservé hors-ligne',
      message: `Votre ${isPub ? 'publication' : 'signalement'} "${payload.title || payload.description.slice(0, 30)}" a été sauvegardé localement. Il sera envoyé dès le retour de la connexion.`,
      type: 'system',
      severity: 'faible'
    });
  }

  public static async removeQueuedReport(reportKey: string): Promise<void> {
    const queue = this.getQueuedReports();
    const updated = queue.filter(r => r.reportKey !== reportKey);
    this.saveQueuedReports(updated);
    await deleteOfflineMediaFile(reportKey);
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
        await this.removeQueuedReport(report.reportKey);
        continue;
      }

      try {
        let finalMediaUrl = report.mediaUrl;

        // Try uploading offline stored binary media file if present
        const offlineFile = await getOfflineMediaFile(report.reportKey);
        if (offlineFile && !finalMediaUrl) {
          console.log(`[OfflineReportQueue] Téléversement R2 du média hors-ligne pour ${report.reportKey}...`);
          const folder = report.itemType === 'PUBLICATION' 
            ? (report.mediaType === 'VIDEO' ? 'publications/videos' : 'publications/images')
            : (report.mediaType === 'VIDEO' ? 'reports/videos' : 'reports/images');

          const uploadRes = await MediaUploadService.uploadFile(offlineFile, folder);
          if (uploadRes.success && uploadRes.mediaUrl) {
            finalMediaUrl = uploadRes.mediaUrl;
          } else {
            console.warn(`[OfflineReportQueue] Échec téléversement média hors-ligne, nouvel essai ultérieur:`, uploadRes.error);
            errors++;
            continue; // Garder en file d'attente pour le prochain essai
          }
        }

        if (report.itemType === 'PUBLICATION') {
          const effectiveAuthorId = report.authorId || 'citoyen_offline';
          const pubRes = await PublicationService.createPublication({
            authorId: effectiveAuthorId,
            authorName: report.authorName || 'Citoyen AfriSOS',
            authorPseudo: generateStablePublicPseudo(effectiveAuthorId, undefined, report.authorName),
            authorAvatar: report.authorAvatar,
            authorLevel: report.authorLevel || 'Sentinelle Citoyenne',
            caption: report.description,
            mediaType: report.mediaType || 'PHOTO',
            mediaUrl: finalMediaUrl || '',
            location: {
              city: report.location.city,
              district: report.location.district || report.location.city,
              zone: report.location.city,
              addressName: report.location.addressName,
              lat: report.location.lat,
              lng: report.location.lng,
              latitude: report.location.lat,
              longitude: report.location.lng,
              isGpsConfirmed: true
            },
            emergencyEventId: report.emergencyEventId,
            emergencyTitle: report.emergencyTitle
          });

          if (!pubRes.success) {
            throw new Error(pubRes.error || 'Erreur lors de la création de la publication.');
          }
        } else {
          addIncident({
            type: report.type,
            title: report.title,
            description: report.description,
            location: report.location,
            severity: report.severity,
            mediaUrl: finalMediaUrl
          });
        }

        this.markReportKeyProcessed(report.reportKey);
        await this.removeQueuedReport(report.reportKey);
        syncedCount++;

        NotificationService.dispatchNotification({
          title: `✅ ${report.itemType === 'PUBLICATION' ? 'Publication' : 'Signalement'} resynchronisé(e)`,
          message: `Votre ${report.itemType === 'PUBLICATION' ? 'témoignage' : 'signalement'} enregistré hors-ligne a été réexpédié et publié sur le réseau.`,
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

