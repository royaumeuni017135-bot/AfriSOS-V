import { storeOfflineMediaFile, getOfflineMediaFile, deleteOfflineMediaFile } from './OfflineReportQueue';
import { compressVideoBeforeUpload } from '../utils/videoCompression';
import { MediaUploadService } from './MediaUploadService';
import { PublicationService } from './PublicationService';
import { addIncident } from '../utils/storage';
import { NotificationService } from './NotificationService';
import { MediaItem } from '../types';
import { IncidentRepository } from '../repositories/IncidentRepository';

export type MediaJobState = 'en_attente' | 'compression' | 'envoi' | 'publié' | 'échec';

export interface MediaJobPayload {
  sourceForm: 'REPORT' | 'SOVEREIGN_REPORT' | 'HOME_QUICK';
  title?: string;
  description?: string;
  caption?: string;
  type?: any;
  subtype?: string;
  details?: string;
  location?: any;
  severity?: any;
  city?: string;
  district?: string;
  authorId?: string;
  authorName?: string;
  authorPseudo?: string;
  authorAvatar?: string;
  authorLevel?: string;
  authorHasPass?: boolean;
  isOfficial?: boolean;
  isIndefinite?: boolean;
  validFrom?: string;
  validUntil?: string;
  likesDisabled?: boolean;
  commentsDisabled?: boolean;
  allowLikes?: boolean;
  allowComments?: boolean;
  // Médias photos déjà prêts
  photos?: { type: 'PHOTO'; url: string; posterUrl?: string }[];
  // Photos à téléverser
  photosToUpload?: {
    id: string;
    storageKey: string;
    name: string;
    size: number;
    finalUrl?: string;
    finalPosterUrl?: string;
  }[];
  // Vidéos à traiter
  videos: {
    id: string;
    storageKey: string;
    name: string;
    size: number;
    duration?: number;
    compressedBlobUrl?: string; // Cache temporaire mémoire si compressé
    finalUrl?: string;
    finalPosterUrl?: string;
  }[];
}

export interface MediaJob {
  id: string;
  state: MediaJobState;
  progress: number; // 0 - 100
  attempts: number;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  payload: MediaJobPayload;
}

const STORAGE_KEY = 'afrisos_media_job_queue_v1';

export class MediaJobQueueService {
  private jobs: MediaJob[] = [];
  private subscribers: Set<(jobs: MediaJob[]) => void> = new Set();
  private isCompressing = false;
  private isProcessingLoopRunning = false;
  private memoryFiles = new Map<string, File>();

  constructor() {
    this.loadFromStorage();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.processQueue();
      });
      // Reprise au démarrage
      setTimeout(() => {
        this.resetTransientStatesAndProcess();
      }, 1000);
    }
  }

  private loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        this.jobs = JSON.parse(raw);
      }
    } catch (e) {
      console.warn('[MediaJobQueue] Erreur de lecture localStorage:', e);
      this.jobs = [];
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.jobs));
      this.notifySubscribers();
    } catch (e) {
      console.error('[MediaJobQueue] Erreur sauvegarde localStorage:', e);
    }
  }

  private notifySubscribers() {
    const copy = [...this.jobs];
    this.subscribers.forEach(cb => {
      try {
        cb(copy);
      } catch (err) {
        console.error('[MediaJobQueue] Erreur subscriber:', err);
      }
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos_media_job_queue_updated', { detail: copy }));
    }
  }

  public subscribe(callback: (jobs: MediaJob[]) => void): () => void {
    this.subscribers.add(callback);
    callback([...this.jobs]);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  public getJobs(): MediaJob[] {
    return [...this.jobs];
  }

  public getJob(id: string): MediaJob | undefined {
    return this.jobs.find(j => j.id === id);
  }

  private resetTransientStatesAndProcess() {
    let changed = false;
    for (const job of this.jobs) {
      if (job.state === 'compression' || job.state === 'envoi') {
        job.state = 'en_attente';
        job.progress = 0;
        job.updatedAt = Date.now();
        changed = true;
      }
    }
    if (changed) {
      this.saveToStorage();
    }
    this.processQueue();
  }

  public async enqueue(
    payload: MediaJobPayload,
    filesMap?: Map<string, File>
  ): Promise<string> {
    const id = `job_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    
    // Sauvegarder les fichiers originaux dans IndexedDB (ne jamais les supprimer avant 'publié')
    if (filesMap) {
      for (const [key, file] of filesMap.entries()) {
        this.memoryFiles.set(key, file);
        try {
          await storeOfflineMediaFile(key, file);
        } catch (idbErr) {
          console.warn(`[MediaJobQueue] Échec ou expiration d'écriture IndexedDB pour ${key}, fichier maintenu en mémoire vive:`, idbErr);
        }
      }
    }

    const newJob: MediaJob = {
      id,
      state: 'en_attente',
      progress: 0,
      attempts: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      payload
    };

    this.jobs.unshift(newJob);
    this.saveToStorage();
    this.processQueue();

    return id;
  }

  public retry(id: string): void {
    const job = this.jobs.find(j => j.id === id);
    if (!job) return;
    job.state = 'en_attente';
    job.errorMessage = undefined;
    job.attempts = 0;
    job.progress = 0;
    job.updatedAt = Date.now();
    this.saveToStorage();
    this.processQueue();
  }

  public getIsCompressing(): boolean {
    return this.isCompressing;
  }

  public resetCompressingForTests(): void {
    this.isCompressing = false;
  }

  public async remove(id: string): Promise<void> {
    const job = this.jobs.find(j => j.id === id);
    if (job) {
      // Nettoyage IndexedDB des fichiers associés
      for (const v of job.payload.videos) {
        if (v.storageKey) {
          this.memoryFiles.delete(v.storageKey);
          await deleteOfflineMediaFile(v.storageKey);
        }
      }
      if (job.payload.photosToUpload) {
        for (const p of job.payload.photosToUpload) {
          if (p.storageKey) {
            this.memoryFiles.delete(p.storageKey);
            await deleteOfflineMediaFile(p.storageKey);
          }
        }
      }
    }
    this.jobs = this.jobs.filter(j => j.id !== id);
    this.saveToStorage();
  }

  private async getFile(storageKey: string): Promise<File | null> {
    if (this.memoryFiles.has(storageKey)) {
      return this.memoryFiles.get(storageKey)!;
    }
    const fromIdb = await getOfflineMediaFile(storageKey);
    if (fromIdb) {
      this.memoryFiles.set(storageKey, fromIdb);
      return fromIdb;
    }
    return null;
  }

  private async processQueue() {
    if (this.isProcessingLoopRunning) return;
    this.isProcessingLoopRunning = true;

    try {
      while (true) {
        // Trouver le prochain job à traiter
        const job = this.jobs.find(j => j.state === 'en_attente');
        if (!job) {
          break;
        }

        await this.processJob(job);
      }
    } finally {
      this.isProcessingLoopRunning = false;
    }
  }

  private async processJob(job: MediaJob) {
    try {
      // 0. PHASE DE TÉLÉVERSEMENT DES PHOTOS (SI PRÉSENTES)
      if (job.payload.photosToUpload && job.payload.photosToUpload.length > 0) {
        job.state = 'envoi';
        this.saveToStorage();

        for (let i = 0; i < job.payload.photosToUpload.length; i++) {
          const p = job.payload.photosToUpload[i];
          if (p.finalUrl) continue;

          const photoFile = await this.getFile(p.storageKey);
          if (!photoFile) {
            console.warn('[MediaJobQueue] Photo introuvable dans le stockage local:', p.storageKey);
            job.state = 'échec';
            job.errorMessage = "La photo n'a pas pu être envoyée";
            job.updatedAt = Date.now();
            this.saveToStorage();
            return;
          }

          const folder = job.payload.sourceForm === 'REPORT' ? 'reports/images' : 'publications/images';
          try {
            const uploadRes = await MediaUploadService.uploadFile(
              photoFile,
              folder,
              (_status, pct) => {
                const totalPhotos = job.payload.photosToUpload!.length;
                const basePct = Math.round((i / totalPhotos) * 45);
                const stepPct = Math.round((pct / totalPhotos) * 0.45);
                job.progress = Math.min(45, basePct + stepPct);
                this.notifySubscribers();
              }
            );

            if (!uploadRes.success || !uploadRes.mediaUrl) {
              throw new Error(uploadRes.error || 'Erreur téléversement photo');
            }

            p.finalUrl = uploadRes.mediaUrl;
            p.finalPosterUrl = uploadRes.posterUrl;
            if (!job.payload.photos) job.payload.photos = [];
            if (!job.payload.photos.some(existing => existing.url === uploadRes.mediaUrl)) {
              job.payload.photos.push({
                type: 'PHOTO',
                url: uploadRes.mediaUrl,
                posterUrl: uploadRes.posterUrl
              });
            }
            this.saveToStorage();
          } catch (uploadErr: any) {
            console.error('[MediaJobQueue] Échec téléversement photo:', uploadErr);
            job.state = 'échec';
            job.errorMessage = uploadErr?.message || 'Erreur lors du téléversement de la photo.';
            job.updatedAt = Date.now();
            this.saveToStorage();
            return;
          }
        }
      }

      // 1. PHASE DE COMPRESSION DES VIDÉOS
      for (let i = 0; i < job.payload.videos.length; i++) {
        const v = job.payload.videos[i];
        if (v.finalUrl) continue; // déjà envoyé

        const originalFile = await this.getFile(v.storageKey);
        if (!originalFile) {
          job.state = 'échec';
          job.errorMessage = 'Vidéo introuvable dans le stockage local.';
          job.updatedAt = Date.now();
          this.saveToStorage();
          return;
        }

        if (originalFile.size > 150 * 1024 * 1024) {
          job.state = 'échec';
          job.errorMessage = 'Fichier trop lourd (max 150 Mo)';
          job.updatedAt = Date.now();
          this.saveToStorage();
          return;
        }

        // Vérifier si une compression est nécessaire
        let fileToUpload = originalFile;

        // Règle : saute FFmpeg quand la vidéo pèse 40 Mo ou moins et que le téléphone l'a déjà enregistrée en mp4 ou mov
        const isMp4OrMov =
          originalFile.type === 'video/mp4' ||
          originalFile.type === 'video/quicktime' ||
          /\.(mp4|mov)$/i.test(originalFile.name);
        const isUnder40Mb = originalFile.size <= 40 * 1024 * 1024;

        if (isUnder40Mb && isMp4OrMov) {
          console.log('[MediaJobQueue] Vidéo <= 40 Mo en format MP4/MOV : envoi direct sans compression FFmpeg.');
          fileToUpload = originalFile;
        } else {
          // Au-dessus de 40 Mo ou format exotique : tente la compression avec un délai maximum de 60 secondes
          while (this.isCompressing) {
            await new Promise(r => setTimeout(r, 500));
          }

          this.isCompressing = true;
          job.state = 'compression';
          job.progress = 5;
          job.updatedAt = Date.now();
          this.saveToStorage();

          try {
            let compressionTimer: ReturnType<typeof setTimeout> | undefined;
            const timeoutPromise = new Promise<never>((_, reject) => {
              compressionTimer = setTimeout(() => {
                const timeoutErr: any = new Error('Délai maximal de compression dépassé (60s)');
                timeoutErr.code = 'COMPRESSION_TIMEOUT';
                reject(timeoutErr);
              }, 60000);
            });

            const executeCompression = async (): Promise<File> => {
              job.attempts++;
              try {
                // Essai 1 : 1080p
                return await compressVideoBeforeUpload(originalFile, (pct) => {
                  job.progress = Math.round(5 + (pct * 0.45)); // 5% à 50%
                  this.notifySubscribers();
                });
              } catch (firstErr) {
                console.warn('[MediaJobQueue] Essai 1 (1080p) échoué, essai en 720p...', firstErr);
                job.attempts++;
                // Essai 2 : 720p
                return await compressVideoBeforeUpload(originalFile, (pct) => {
                  job.progress = Math.round(5 + (pct * 0.45));
                  this.notifySubscribers();
                }, 720);
              }
            };

            try {
              fileToUpload = await Promise.race([executeCompression(), timeoutPromise]);
            } catch (compressionErr: any) {
              console.warn('[MediaJobQueue] Compression vidéo échouée ou expirée (60s) :', compressionErr?.message || compressionErr);
              // À l'expiration, ou en cas d'erreur, envoie l'original s'il pèse 80 Mo ou moins (limite d'envoi)
              if (originalFile.size <= 80 * 1024 * 1024) {
                console.log('[MediaJobQueue] Repli sur le fichier original sans compression.');
                fileToUpload = originalFile;
              } else {
                job.state = 'échec';
                job.errorMessage = 'Vidéo impossible à compresser et trop lourde (max 80 Mo) : raccourcissez-la.';
                job.updatedAt = Date.now();
                this.saveToStorage();
                return;
              }
            } finally {
              if (compressionTimer !== undefined) {
                clearTimeout(compressionTimer);
              }
            }
          } finally {
            this.isCompressing = false;
          }
        }

        // 2. PHASE D'ENVOI
        job.state = 'envoi';
        job.progress = 50;
        job.updatedAt = Date.now();
        this.saveToStorage();

        const folder = job.payload.sourceForm === 'REPORT' ? 'reports/videos' : 'publications/videos';
        
        try {
          const uploadRes = await MediaUploadService.uploadFile(
            fileToUpload,
            folder,
            (_status, pct) => {
              job.progress = Math.round(50 + (pct * 0.45)); // 50% à 95%
              this.notifySubscribers();
            }
          );

          if (!uploadRes.success || !uploadRes.mediaUrl) {
            throw new Error(uploadRes.error || 'Erreur inconnue upload');
          }

          v.finalUrl = uploadRes.mediaUrl;
          v.finalPosterUrl = uploadRes.posterUrl;
          this.saveToStorage();
        } catch (uploadErr: any) {
          console.error('[MediaJobQueue] Échec de l\'envoi:', uploadErr);
          job.state = 'échec';
          if (!navigator.onLine || 
              uploadErr?.message?.toLowerCase().includes('network') || 
              uploadErr?.message?.toLowerCase().includes('fetch') ||
              uploadErr?.message?.toLowerCase().includes('cors') ||
              uploadErr?.message?.toLowerCase().includes('interrompue')) {
            job.errorMessage = 'Connexion perdue pendant l\'envoi. Vérifie ta connexion et réessaie.';
          } else {
            // Préserver le message technique original (ex: Échec R2 HTTP 403)
            job.errorMessage = uploadErr?.message || 'Erreur du serveur, réessaie plus tard';
          }
          job.updatedAt = Date.now();
          this.saveToStorage();
          return;
        }
      }

      // 3. PHASE DE CRÉATION DE LA PUBLICATION / SIGNALEMENT
      await this.finalizePublication(job);

    } catch (globalErr: any) {
      console.error('[MediaJobQueue] Erreur globale traitement job:', globalErr);
      job.state = 'échec';
      job.errorMessage = globalErr?.message || 'Erreur du serveur, réessaie plus tard';
      job.updatedAt = Date.now();
      this.saveToStorage();
    }
  }

  private async finalizePublication(job: MediaJob) {
    const allFinalMedia: MediaItem[] = [];

    // Ajouter les photos déjà prêtes (sans doublon)
    if (job.payload.photos) {
      for (const p of job.payload.photos) {
        if (!allFinalMedia.some(m => m.url === p.url)) {
          allFinalMedia.push({
            type: 'PHOTO',
            url: p.url,
            posterUrl: p.posterUrl
          });
        }
      }
    }

    // Ajouter les vidéos téléversées (sans doublon)
    for (const v of job.payload.videos) {
      if (v.finalUrl && !allFinalMedia.some(m => m.url === v.finalUrl)) {
        allFinalMedia.push({
          type: 'VIDEO',
          url: v.finalUrl,
          posterUrl: v.finalPosterUrl
        });
      }
    }

    const hadSelectedPhoto = Boolean(
      (job.payload.photosToUpload && job.payload.photosToUpload.length > 0) ||
      (job.payload.photos && job.payload.photos.length > 0)
    );
    const hasUploadedPhoto = allFinalMedia.some(m => m.type === 'PHOTO' && Boolean(m.url));
    if (hadSelectedPhoto && !hasUploadedPhoto) {
      job.state = 'échec';
      job.errorMessage = "La photo n'a pas pu être envoyée";
      job.updatedAt = Date.now();
      this.saveToStorage();
      return;
    }

    if (job.payload.sourceForm === 'REPORT') {
      const primaryMedia = allFinalMedia[0];
      const isVideo = primaryMedia?.type === 'VIDEO' || primaryMedia?.url?.includes('/videos/') || primaryMedia?.url?.endsWith('.mp4');
      const mediaType = isVideo ? 'VIDEO' : (primaryMedia?.url ? 'PHOTO' : 'TEXT');

      const reportPayload = {
        type: job.payload.type || 'autre',
        subtype: job.payload.subtype,
        title: job.payload.title || 'Signalement citoyen',
        details: job.payload.details,
        description: job.payload.description || '',
        location: job.payload.location || {
          lat: 5.359952,
          lng: -4.008256,
          addressName: 'Abidjan',
          city: job.payload.city || 'Abidjan',
          district: job.payload.district
        },
        severity: job.payload.severity || 'modere',
        city: job.payload.city || job.payload.location?.city || 'Abidjan',
        district: job.payload.district || job.payload.location?.district,
        photos: allFinalMedia.filter(m => m.type === 'PHOTO'),
        media: allFinalMedia.length > 0 ? allFinalMedia : undefined,
        mediaUrl: primaryMedia?.url,
        mediaType: mediaType as any,
        posterUrl: primaryMedia?.posterUrl,
        authorHasPass: job.payload.authorHasPass,
        allowLikes: job.payload.allowLikes !== false && !job.payload.likesDisabled,
        allowComments: job.payload.allowComments !== false && !job.payload.commentsDisabled,
        likesDisabled: Boolean(job.payload.likesDisabled || job.payload.allowLikes === false),
        commentsDisabled: Boolean(job.payload.commentsDisabled || job.payload.allowComments === false)
      };

      console.log('[MediaJobQueue] Création incident :', {
        mediaUrl: reportPayload.mediaUrl,
        mediaType: reportPayload.mediaType
      });

      const result = addIncident(reportPayload as any);

      // Timeout maximal de 45s sur la synchronisation Firestore
      // Le message « publié avec succès » n'est affiché QUE si l'enregistrement est confirmé.
      let confirmedPublished = !result.newIncident;
      if (result.newIncident) {
        try {
          const syncRes = await IncidentRepository.syncToFirestoreWithTimeout(result.newIncident, 45000);
          if (syncRes.synced) {
            confirmedPublished = true;
          } else if (syncRes.denied) {
            // Refusé par le serveur : pas de faux succès, on explique et on garde le texte pour réessayer
            IncidentRepository.discardRefused(result.newIncident.id);
            job.state = 'échec';
            job.errorMessage = syncRes.deniedMessage || "Ton signalement n'a pas pu être publié. Réessaie dans quelques secondes.";
            job.updatedAt = Date.now();
            this.saveToStorage();
            return;
          } else if (syncRes.timedOut) {
            console.warn('[MediaJobQueue] Envoi lent : synchronisation Firestore différée pour', result.newIncident.id);
            job.errorMessage = 'Envoi lent : ton signalement sera envoyé dès que la connexion le permet';
          }
        } catch (syncErr) {
          console.warn('[MediaJobQueue] Avertissement synchronisation Firestore:', syncErr);
        }
      }

      if (confirmedPublished) {
        NotificationService.dispatchNotification({
          title: `📢 Signalement publié : ${job.payload.title || 'Signalement citoyen'}`,
          message: 'Votre signalement a été enregistré avec succès et apparaît sur le fil.',
          type: 'community',
          severity: 'faible',
          incidentId: result.newIncident?.id
        });
      }

    } else if (job.payload.sourceForm === 'HOME_QUICK') {
      const primaryMedia = allFinalMedia[0];
      const isVideo = primaryMedia?.type === 'VIDEO' || primaryMedia?.url?.includes('/videos/') || primaryMedia?.url?.endsWith('.mp4');
      const dynamicMediaType = isVideo ? 'VIDEO' : (primaryMedia?.url ? 'PHOTO' : 'TEXT');

      console.log('[MediaJobQueue] Création publication (HOME_QUICK) :', {
        mediaUrl: primaryMedia?.url,
        mediaType: dynamicMediaType
      });

      const result = await PublicationService.createPublication({
        authorId: job.payload.authorId || 'citizen',
        authorName: job.payload.authorName || 'Citoyen AfriSOS',
        authorPseudo: job.payload.authorPseudo,
        ...(job.payload.authorAvatar ? { authorAvatar: job.payload.authorAvatar } : {}),
        authorLevel: job.payload.authorLevel || 'Citoyen Actif',
        caption: job.payload.caption || job.payload.title || '',
        mediaType: dynamicMediaType as any,
        mediaUrl: primaryMedia?.url,
        ...(primaryMedia?.posterUrl ? { posterUrl: primaryMedia.posterUrl } : {}),
        ...(allFinalMedia.length > 0 ? { media: allFinalMedia } : {}),
        location: job.payload.location || {
          city: job.payload.city || 'Abidjan',
          district: job.payload.district || 'Abidjan',
          zone: job.payload.city || 'Abidjan',
          addressName: job.payload.district ? `${job.payload.district}, ${job.payload.city}` : 'Abidjan',
          lat: 5.359952,
          lng: -4.008256,
          isGpsConfirmed: false
        },
        visibility: 'PUBLIC',
        ...(job.payload.allowLikes !== undefined ? { allowLikes: job.payload.allowLikes } : {}),
        ...(job.payload.allowComments !== undefined ? { allowComments: job.payload.allowComments } : {}),
        ...(job.payload.likesDisabled ? { likesDisabled: true } : {}),
        ...(job.payload.commentsDisabled ? { commentsDisabled: true } : {})
      });

      if (!result.success) {
        throw new Error(result.error || 'Erreur lors de la création de la publication.');
      }

      NotificationService.dispatchNotification({
        title: '✅ Publication citoyenne en ligne',
        message: `Votre publication ${isVideo ? 'vidéo' : 'photo'} a été envoyée avec succès sur le fil.`,
        type: 'community',
        severity: 'faible'
      });

    } else if (job.payload.sourceForm === 'SOVEREIGN_REPORT') {
      const primaryMedia = allFinalMedia[0];
      const isVideo = primaryMedia?.type === 'VIDEO' || primaryMedia?.url?.includes('/videos/') || primaryMedia?.url?.endsWith('.mp4');
      const dynamicMediaType = isVideo ? 'VIDEO' : (primaryMedia?.url ? 'PHOTO' : 'TEXT');

      console.log('[MediaJobQueue] Création publication (SOVEREIGN_REPORT) :', {
        mediaUrl: primaryMedia?.url,
        mediaType: dynamicMediaType
      });

      const result = await PublicationService.createPublication({
        authorId: job.payload.authorId || 'founder',
        authorName: 'AfriSOS officiel',
        authorLevel: 'Fondateur Suprême',
        caption: job.payload.caption || job.payload.title || '',
        title: job.payload.title ? (job.payload.title.startsWith('👑') ? job.payload.title : `👑 [OFFICIEL] ${job.payload.title}`) : '👑 [OFFICIEL]',
        ...(job.payload.description ? { description: job.payload.description } : {}),
        ...(job.payload.authorAvatar ? { authorAvatar: job.payload.authorAvatar } : {}),
        mediaType: dynamicMediaType as any,
        mediaUrl: primaryMedia?.url,
        ...(primaryMedia?.posterUrl ? { posterUrl: primaryMedia.posterUrl } : {}),
        ...(allFinalMedia.length > 0 ? { media: allFinalMedia } : {}),
        location: job.payload.location,
        visibility: 'PUBLIC',
        isOfficial: true,
        isIndefinite: job.payload.isIndefinite,
        ...(!job.payload.isIndefinite && job.payload.validFrom ? { validFrom: job.payload.validFrom } : {}),
        ...(!job.payload.isIndefinite && job.payload.validUntil ? { validUntil: job.payload.validUntil } : {}),
        ...(job.payload.allowLikes !== undefined ? { allowLikes: job.payload.allowLikes } : {}),
        ...(job.payload.allowComments !== undefined ? { allowComments: job.payload.allowComments } : {}),
        ...(job.payload.likesDisabled ? { likesDisabled: true } : {}),
        ...(job.payload.commentsDisabled ? { commentsDisabled: true } : {})
      });

      if (!result.success) {
        throw new Error(result.error || 'Erreur lors de la création du rapport souverain.');
      }
    }

    // Marquer comme publié et nettoyer les fichiers d'IndexedDB
    job.state = 'publié';
    job.progress = 100;
    job.updatedAt = Date.now();

    for (const v of job.payload.videos) {
      if (v.storageKey) {
        this.memoryFiles.delete(v.storageKey);
        await deleteOfflineMediaFile(v.storageKey);
      }
    }

    if (job.payload.photosToUpload) {
      for (const p of job.payload.photosToUpload) {
        if (p.storageKey) {
          this.memoryFiles.delete(p.storageKey);
          await deleteOfflineMediaFile(p.storageKey);
        }
      }
    }

    this.saveToStorage();
  }
}

export const MediaJobQueue = new MediaJobQueueService();
