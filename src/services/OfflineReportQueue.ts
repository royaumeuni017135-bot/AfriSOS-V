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

const DB_NAME = 'afrisos_offline_db';
const DB_VERSION = 1;
const STORE_REPORTS = 'queued_reports';
const STORE_MEDIA = 'media_files';
const STORE_PROCESSED = 'processed_keys';

const LEGACY_STORAGE_QUEUE_KEY = 'afrisos_pending_reports_v1';
const LEGACY_STORAGE_PROCESSED_KEY = 'afrisos_processed_report_keys_v1';

/**
 * Gestionnaire natif IndexedDB sans dépendance externe
 */
function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB indisponible dans cet environnement'));
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_REPORTS)) {
        db.createObjectStore(STORE_REPORTS, { keyPath: 'reportKey' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA);
      }
      if (!db.objectStoreNames.contains(STORE_PROCESSED)) {
        db.createObjectStore(STORE_PROCESSED);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ============================================================================
// GESTION DU STOCKAGE BINAIRE DES FICHIERS MÉDIAS HORS-LIGNE (IndexedDB)
// ============================================================================

export async function storeOfflineMediaFile(key: string, file: File): Promise<void> {
  const db = await openOfflineDB();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  const store = tx.objectStore(STORE_MEDIA);

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { tx.abort(); } catch (_) {}
      reject(new Error('Délai d\'écriture IndexedDB dépassé (8s)'));
    }, 8000);

    const cleanup = () => {
      settled = true;
      clearTimeout(timer);
    };

    tx.oncomplete = () => {
      if (settled) return;
      cleanup();
      resolve();
    };

    tx.onerror = () => {
      if (settled) return;
      cleanup();
      reject(tx.error || new Error('Erreur de transaction IndexedDB'));
    };

    tx.onabort = () => {
      if (settled) return;
      cleanup();
      reject(tx.error || new Error('Transaction IndexedDB interrompue (onabort)'));
    };

    try {
      const putReq = store.put(file, key);
      putReq.onerror = () => {
        if (settled) return;
        cleanup();
        reject(putReq.error || new Error('Erreur store.put IndexedDB'));
      };
    } catch (putErr) {
      if (settled) return;
      cleanup();
      reject(putErr);
    }
  });
}

export async function getOfflineMediaFile(key: string): Promise<File | null> {
  try {
    const db = await openOfflineDB();
    const tx = db.transaction(STORE_MEDIA, 'readonly');
    const store = tx.objectStore(STORE_MEDIA);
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
    const db = await openOfflineDB();
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    const store = tx.objectStore(STORE_MEDIA);
    store.delete(key);
  } catch {
    // ignore
  }
}

// ============================================================================
// CLASSE PRINCIPALE : FILE D'ATTENTE HORS-LIGNE BASÉE SUR INDEXEDDB (V2.0)
// ============================================================================

export class OfflineReportQueue {
  private static isSyncing = false;
  // Miroir en mémoire pour compatibilité avec les appels synchrones de l'interface
  private static inMemoryQueue: QueuedReportPayload[] = [];
  private static processedKeysSet: Set<string> = new Set();
  private static initialized = false;

  /**
   * Initialise le cache en mémoire depuis IndexedDB et effectue la migration depuis localStorage
   */
  public static async init(): Promise<void> {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    try {
      // 1. Charger les clés déjà traitées
      const db = await openOfflineDB();
      const txProcessed = db.transaction(STORE_PROCESSED, 'readonly');
      const storeProcessed = txProcessed.objectStore(STORE_PROCESSED);
      const processedReq = storeProcessed.getAllKeys();

      await new Promise<void>((resolve) => {
        processedReq.onsuccess = () => {
          (processedReq.result || []).forEach(k => this.processedKeysSet.add(String(k)));
          resolve();
        };
        processedReq.onerror = () => resolve();
      });

      // 2. Migration des anciennes clés de localStorage si existantes
      try {
        const legacyProcessed = localStorage.getItem(LEGACY_STORAGE_PROCESSED_KEY);
        if (legacyProcessed) {
          const keys: string[] = JSON.parse(legacyProcessed);
          for (const k of keys) {
            this.markReportKeyProcessed(k);
          }
          localStorage.removeItem(LEGACY_STORAGE_PROCESSED_KEY);
        }
      } catch {}

      // 3. Charger les signalements depuis IndexedDB
      const txReports = db.transaction(STORE_REPORTS, 'readonly');
      const storeReports = txReports.objectStore(STORE_REPORTS);
      const reportsReq = storeReports.getAll();

      await new Promise<void>((resolve) => {
        reportsReq.onsuccess = () => {
          this.inMemoryQueue = ((reportsReq.result as QueuedReportPayload[]) || []).filter(r => {
            const txt = [r.reportKey || '', r.title || '', r.description || ''].join(' ').toLowerCase();
            return !txt.includes('test signalement') && !txt.includes('test-signalement') && !txt.includes('palmerale');
          });
          resolve();
        };
        reportsReq.onerror = () => resolve();
      });

      // 4. Migration des anciens signalements de localStorage si existants
      try {
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_QUEUE_KEY);
        if (legacyRaw) {
          const legacyItems: QueuedReportPayload[] = JSON.parse(legacyRaw);
          for (const item of legacyItems) {
            if (!this.inMemoryQueue.some(r => r.reportKey === item.reportKey)) {
              await this.enqueueReport(item);
            }
          }
          localStorage.removeItem(LEGACY_STORAGE_QUEUE_KEY);
        }
      } catch {}

    } catch (err) {
      console.warn('[OfflineReportQueue] Erreur initialisation IndexedDB:', err);
    }
  }

  /**
   * Récupère la file d'attente (instantané en mémoire)
   */
  public static getQueuedReports(): QueuedReportPayload[] {
    return [...this.inMemoryQueue];
  }

  /**
   * Récupère la file d'attente directement depuis IndexedDB (asynchrone garanti)
   */
  public static async getQueuedReportsAsync(): Promise<QueuedReportPayload[]> {
    try {
      const db = await openOfflineDB();
      const tx = db.transaction(STORE_REPORTS, 'readonly');
      const store = tx.objectStore(STORE_REPORTS);
      const req = store.getAll();
      return new Promise((resolve) => {
        req.onsuccess = () => {
          const items = (req.result as QueuedReportPayload[]) || [];
          this.inMemoryQueue = items;
          resolve(items);
        };
        req.onerror = () => resolve(this.getQueuedReports());
      });
    } catch {
      return this.getQueuedReports();
    }
  }

  /**
   * Enregistre un signalement ou une publication dans IndexedDB avec son fichier média
   */
  public static async enqueueReport(payload: QueuedReportPayload, mediaFile?: File | null): Promise<void> {
    await this.init();

    if (this.inMemoryQueue.some(r => r.reportKey === payload.reportKey) || this.hasProcessedReportKey(payload.reportKey)) {
      console.warn('[OfflineReportQueue] Élément déjà présent ou déjà traité:', payload.reportKey);
      return;
    }

    // 1. Stockage binaire du média s'il existe
    if (mediaFile) {
      await storeOfflineMediaFile(payload.reportKey, mediaFile);
    }

    // 2. Écriture dans IndexedDB
    try {
      const db = await openOfflineDB();
      const tx = db.transaction(STORE_REPORTS, 'readwrite');
      const store = tx.objectStore(STORE_REPORTS);
      store.put(payload);

      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      // 3. Mise à jour du miroir mémoire
      this.inMemoryQueue = [payload, ...this.inMemoryQueue];

      // Émission d'événement pour l'interface réactive
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_offline_queue_updated', { detail: this.inMemoryQueue }));
      }

      const isPub = payload.itemType === 'PUBLICATION';
      NotificationService.dispatchNotification({
        title: isPub ? '📶 Publication conservée hors-ligne' : '📶 Signalement conservé hors-ligne',
        message: `Votre ${isPub ? 'publication' : 'signalement'} "${payload.title || payload.description.slice(0, 30)}" a été sauvegardé localement dans IndexedDB. Il sera envoyé dès le retour de la connexion.`,
        type: 'system',
        severity: 'faible'
      });
    } catch (err) {
      console.error('[OfflineReportQueue] Erreur d\'écriture dans IndexedDB:', err);
    }
  }

  /**
   * Supprime un signalement traité de IndexedDB et supprime son éventuel média
   */
  public static async removeQueuedReport(reportKey: string): Promise<void> {
    try {
      const db = await openOfflineDB();
      const tx = db.transaction(STORE_REPORTS, 'readwrite');
      const store = tx.objectStore(STORE_REPORTS);
      store.delete(reportKey);
    } catch (e) {
      console.warn('[OfflineReportQueue] Erreur suppression rapport IndexedDB:', e);
    }

    this.inMemoryQueue = this.inMemoryQueue.filter(r => r.reportKey !== reportKey);
    await deleteOfflineMediaFile(reportKey);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos_offline_queue_updated', { detail: this.inMemoryQueue }));
    }
  }

  /**
   * Vide entièrement la file d'attente
   */
  public static async clearQueue(): Promise<void> {
    try {
      const db = await openOfflineDB();
      const tx = db.transaction([STORE_REPORTS, STORE_MEDIA], 'readwrite');
      tx.objectStore(STORE_REPORTS).clear();
      tx.objectStore(STORE_MEDIA).clear();
    } catch (e) {
      console.warn('[OfflineReportQueue] Erreur vidage file IndexedDB:', e);
    }
    this.inMemoryQueue = [];
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos_offline_queue_updated', { detail: [] }));
    }
  }

  public static hasProcessedReportKey(reportKey: string): boolean {
    return this.processedKeysSet.has(reportKey);
  }

  public static markReportKeyProcessed(reportKey: string): void {
    this.processedKeysSet.add(reportKey);
    try {
      openOfflineDB().then(db => {
        const tx = db.transaction(STORE_PROCESSED, 'readwrite');
        tx.objectStore(STORE_PROCESSED).put(true, reportKey);
      }).catch(() => {});
    } catch {}
  }

  /**
   * Synchronise l'ensemble de la file d'attente lors du retour du réseau
   */
  public static async syncOfflineQueue(): Promise<{ syncedCount: number; errors: number }> {
    if (this.isSyncing) return { syncedCount: 0, errors: 0 };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { syncedCount: 0, errors: 0 };
    }

    await this.init();
    const queue = await this.getQueuedReportsAsync();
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

        // Téléversement du média stocké dans IndexedDB vers R2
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
            continue; // Garder en file d'attente pour la prochaine reconnexion
          }
        }

        if (report.itemType === 'PUBLICATION') {
          const effectiveAuthorId = report.authorId || 'citoyen_offline';
          const pubRes = await PublicationService.createPublication({
            authorId: effectiveAuthorId,
            authorName: report.authorName || 'Citoyen AfriSOS',
            authorPseudo: generateStablePublicPseudo(effectiveAuthorId, undefined, report.authorName),
            authorAvatar: report.authorAvatar,
            authorLevel: report.authorLevel,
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

// Initialisation immédiate et écoute automatique de l'événement "online"
if (typeof window !== 'undefined') {
  OfflineReportQueue.init().catch(() => {});

  window.addEventListener('online', () => {
    OfflineReportQueue.syncOfflineQueue().catch(err => {
      console.warn('[OfflineReportQueue] Erreur de sync auto online:', err);
    });
  });
}
