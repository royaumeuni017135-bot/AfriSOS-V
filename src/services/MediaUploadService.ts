import { auth } from '../config/firebase';
import { isDataSaverSetting } from '../utils/dataSaver';
import { waitForAuthenticatedUser } from './AuthService';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export type R2Folder = 
  | 'reports/images' 
  | 'reports/videos' 
  | 'publications/images' 
  | 'publications/videos'
  | 'identity/sentinel-applications'
  | 'wallet/proofs'
  | 'subscriptions/proofs'
  | 'announcements/images'
  | 'announcements/videos'
  | 'missing-persons'
  | 'partners/applications'
  | 'partners/portfolio';

export interface UploadResult {
  success: boolean;
  mediaUrl?: string;
  posterUrl?: string;
  objectKey?: string;
  error?: string;
  technicalDetail?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/3gpp',
  'video/3gp',
  'video/x-m4v',
  'video/m4v',
  'video/avi'
]);

const MAX_IMAGE_SIZE = 25 * 1024 * 1024; // 25 MB
const MAX_VIDEO_SIZE = 80 * 1024 * 1024; // 80 Mo (vidéo envoyée, donc après compression)
const MAX_VIDEO_DURATION_SEC = 60; // 60 secondes max (Nouveau)

export class MediaUploadService {
  /**
   * Durée d'une vidéo en secondes (0 si impossible à lire : on ne bloque alors pas l'utilisateur).
   */
  static readVideoDuration(file: File): Promise<number> {
    return new Promise((resolve) => {
      try {
        if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return resolve(0);
        if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return resolve(0);
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        let done = false;
        const finish = (d: number) => {
          if (done) return;
          done = true;
          try { URL.revokeObjectURL(url); } catch { /* sans gravité */ }
          resolve(Number.isFinite(d) && d > 0 ? d : 0);
        };
        video.preload = 'metadata';
        video.onloadedmetadata = () => finish(video.duration);
        video.onerror = () => finish(0);
        setTimeout(() => finish(0), 4000);
        video.src = url;
      } catch {
        resolve(0);
      }
    });
  }

  /**
   * Détecte et normalise de façon robuste le type MIME du fichier.
   */
  private static detectContentType(file: File): string {
    let rawType = (file.type || '').toString().toLowerCase().split(';')[0].trim();
    if (rawType && rawType !== 'application/octet-stream' && rawType !== 'video/*') {
      if (rawType === 'video/3gp') return 'video/3gpp';
      if (rawType === 'video/m4v' || rawType === 'video/x-m4v') return 'video/mp4';
      return rawType;
    }
    const fileName = (file.name || '').toLowerCase();
    if (fileName.endsWith('.mp4') || fileName.endsWith('.m4v')) return 'video/mp4';
    if (fileName.endsWith('.webm')) return 'video/webm';
    if (fileName.endsWith('.mov') || fileName.endsWith('.qt')) return 'video/quicktime';
    if (fileName.endsWith('.3gp') || fileName.endsWith('.3gpp')) return 'video/3gpp';
    if (fileName.endsWith('.avi')) return 'video/avi';
    if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) return 'image/jpeg';
    if (fileName.endsWith('.png')) return 'image/png';
    if (fileName.endsWith('.webp')) return 'image/webp';
    if (fileName.endsWith('.gif')) return 'image/gif';
    if (fileName.endsWith('.heic')) return 'image/heic';
    if (fileName.endsWith('.heif')) return 'image/heif';

    return rawType || 'application/octet-stream';
  }

  /**
   * Détecte le dossier R2 approprié selon le type de fichier et le contexte (report ou publication).
   */
  static getFolderForFile(file: File, context: 'reports' | 'publications'): R2Folder {
    const contentType = this.detectContentType(file);
    const isVideo = contentType.startsWith('video/');
    if (context === 'reports') {
      return isVideo ? 'reports/videos' : 'reports/images';
    }
    return isVideo ? 'publications/videos' : 'publications/images';
  }

  /**
   * Téléverse un fichier binaire directement vers Cloudflare R2 via URL pré-signée.
   */
  static async uploadFile(
    file: File, 
    targetFolder?: R2Folder,
    onProgress?: (statusText: string, percent: number) => void
  ): Promise<UploadResult> {
    try {
      if (!assertEmailVerifiedForAction()) {
        return { success: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE };
      }
      if (!file) {
        return { success: false, error: 'Aucun fichier fourni pour le téléversement.' };
      }

      const isWalletProof = targetFolder === 'wallet/proofs';
      const isMissingPersonPhoto = targetFolder === 'missing-persons';
      const initialContentType = this.detectContentType(file);
      const isVideo = initialContentType.startsWith('video/');
      const maxSize = isWalletProof ? 5 * 1024 * 1024 : isMissingPersonPhoto ? 10 * 1024 * 1024 : (isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE);

      // 1. Validation de la taille initiale
      if (file.size > maxSize) {
        return {
          success: false,
          error: isVideo 
            ? "Vidéo trop lourde (max 80 Mo) : raccourcissez-la ou filmez en qualité normale." 
            : isWalletProof 
              ? "Reçu trop volumineux (maximum 5 Mo)." 
              : isMissingPersonPhoto
                ? "Photo trop volumineuse (maximum 10 Mo)."
                : "Photo trop volumineuse (maximum 25 Mo)."
        };
      }

      // 2. Validation du type MIME
      if (isWalletProof || isMissingPersonPhoto) {
        const ALLOWED_STRICT_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
        if (!ALLOWED_STRICT_IMAGE_MIMES.has(initialContentType)) {
          return {
            success: false,
            error: `Format non supporté (${initialContentType || 'inconnu'}). Formats acceptés : JPEG, PNG, WEBP.`
          };
        }
      } else if (!ALLOWED_MIME_TYPES.has(initialContentType)) {
        return {
          success: false,
          error: `Format non supporté (${initialContentType || 'inconnu'}). Formats acceptés : JPEG, PNG, WEBP, GIF, HEIC, MP4, WEBM, QuickTime, 3GP.`
        };
      }

      // 2 bis. Durée maximale d'une vidéo (60 s) : le serveur est prévenu de la durée mesurée.
      let videoDurationSec = 0;
      if (isVideo && !isWalletProof && !isMissingPersonPhoto) {
        videoDurationSec = await this.readVideoDuration(file);
        if (videoDurationSec > MAX_VIDEO_DURATION_SEC + 0.5) {
          return { success: false, error: `Vidéo trop longue (maximum ${MAX_VIDEO_DURATION_SEC} secondes).` };
        }
      }

      // 3. Compression et optimisation (photos & vidéos) avec indicateurs explicites
      let processedFile = file;
      if (initialContentType.startsWith('image/')) {
        try {
          // Photos plus légères (≈ 35 à 45 % de moins qu'avant, détails toujours lisibles).
          // « Économie de données » activée : encore un peu plus légères. Reçus de paiement : inchangés (lisibilité).
          const saver = isDataSaverSetting();
          const maxDim = isWalletProof ? 1600 : (saver ? 1280 : 1600);
          const qual = isWalletProof ? 0.7 : (saver ? 0.7 : 0.75);
          console.log(`[MEDIA] Compression photo en cours (JPEG ${qual * 100}%, max ${maxDim}px)...`);
          onProgress?.('Compression photo en cours...', 10);
          processedFile = await this.compressImage(file, maxDim, qual);
          console.log('[MEDIA] Compression photo terminée avec succès.');
        } catch (e) {
          console.warn('[MEDIA] Échec compression photo, envoi après retrait des métadonnées:', e);
          processedFile = await this.stripJpegMetadata(file);
        }
      } else if (initialContentType.startsWith('video/')) {
        // [AUDIO & QUALITÉ PRÉSERVÉS]
        // Préservation intégrale du fichier source pour garantir 100% de la piste audio native et éviter les pertes
        console.log(`[MEDIA] Vidéo détectée (${(file.size / (1024 * 1024)).toFixed(2)} Mo). Piste audio et codecs natifs intégralement conservés.`);
        onProgress?.('Préparation du fichier vidéo...', 15);
        processedFile = file;
      }

      // Re-détection stricte du type MIME exact du fichier traité
      let finalContentType = this.detectContentType(processedFile);
      if (finalContentType === 'image/jpg') finalContentType = 'image/jpeg';

      // 4. Détermination du dossier cible
      const folder: R2Folder = targetFolder || (isVideo ? 'reports/videos' : 'reports/images');

      // 5. Attente stricte de l'utilisateur Firebase réel et obtention de l'URL présignée
      onProgress?.('Validation de l\'accès...', 55);
      let authUser;
      try {
        authUser = await waitForAuthenticatedUser(12000);
      } catch (authErr: any) {
        console.log('[MEDIA] AUTH_NOT_READY');
        return { 
          success: false, 
          error: authErr.message || 'Authentification requise : Vous devez être connecté avec votre compte Google.',
          technicalDetail: `waitForAuthenticatedUser failed: ${authErr?.message}`
        };
      }

      if (!authUser || !authUser.uid) {
        console.log('[MEDIA] AUTH_NOT_READY');
        return { 
          success: false, 
          error: 'Authentification requise : Aucun utilisateur valide.',
          technicalDetail: 'No valid authUser or authUser.uid found'
        };
      }

      if (isVideo) {
        console.log(`[VIDEO] AUTH_READY uid=${authUser.uid}`);
      } else {
        console.log(`[MEDIA] AUTH_READY uid=${authUser.uid}`);
      }

      let token: string;
      try {
        token = await authUser.getIdToken();
        if (!token || !token.trim()) {
          console.log('[MEDIA] AUTH_NOT_READY');
          return { 
            success: false, 
            error: 'Échec de l\'authentification: Session introuvable ou expirée.',
            technicalDetail: 'Empty or invalid Firebase ID token'
          };
        }
      } catch (tokErr: any) {
        console.log('[MEDIA] AUTH_NOT_READY');
        return { 
          success: false, 
          error: `Impossible de récupérer la session: ${tokErr?.message || 'Erreur inconnue'}`,
          technicalDetail: `getIdToken exception: ${tokErr?.message}`
        };
      }

      // Demande de signature avec boucle de réessai automatique en cas de limite 429
      let presignedResponse: Response | null = null;
      let presignedAttempts = 0;
      const maxPresignedAttempts = 3;

      while (presignedAttempts < maxPresignedAttempts) {
        presignedAttempts++;
        const controller = new AbortController();
        const fetchTimeout = setTimeout(() => controller.abort(), 30000);

        onProgress?.(presignedAttempts > 1 ? `Réessai signature (${presignedAttempts}/${maxPresignedAttempts})...` : 'Génération du lien sécurisé...', 60);

        try {
          presignedResponse = await fetch('/api/storage/presigned-url', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            signal: controller.signal,
            body: JSON.stringify({
              fileName: processedFile.name || `media_${Date.now()}.${isVideo ? 'webm' : 'jpg'}`,
              contentType: finalContentType,
              folder: folder,
              fileSize: processedFile.size,
              ...(videoDurationSec > 0 ? { durationSec: Math.round(videoDurationSec * 10) / 10 } : {})
            })
          });
        } catch (fetchErr: any) {
          clearTimeout(fetchTimeout);
          if (presignedAttempts >= maxPresignedAttempts) {
            return {
              success: false,
              error: 'réseau',
              technicalDetail: `Fetch presigned-url network exception: ${fetchErr?.message}`
            };
          }
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }

        clearTimeout(fetchTimeout);

        if (presignedResponse && presignedResponse.status === 429) {
          const retryAfterHeader = presignedResponse.headers.get('Retry-After');
          const errJson = await presignedResponse.json().catch(() => ({}));
          const waitSec = parseInt(retryAfterHeader || '5', 10) || errJson.retryAfterSec || 5;

          if (presignedAttempts < maxPresignedAttempts) {
            onProgress?.(`limite atteinte, nouvel essai dans ${waitSec}s...`, 60);
            await new Promise(res => setTimeout(res, Math.min(waitSec, 10) * 1000));
            continue;
          } else {
            return {
              success: false,
              error: 'limite atteinte, nouvel essai',
              technicalDetail: `HTTP 429 Too Many Requests (limite de 30/min atteinte, attente ${waitSec}s)`
            };
          }
        } else {
          break;
        }
      }

      if (!presignedResponse || !presignedResponse.ok) {
        const status = presignedResponse ? presignedResponse.status : 0;
        const errJson = presignedResponse ? await presignedResponse.json().catch(() => ({})) : {};
        console.error('[MEDIA] PRESIGNED_FAIL:', status, errJson);

        let userError = `erreur signature (${status})`;
        if (status === 403) userError = 'refus de signature (403)';
        else if (status === 401) userError = 'non autorisé (401)';
        else if (status === 400) userError = errJson.error || 'paramètres invalides (400)';

        return { 
          success: false, 
          error: userError,
          technicalDetail: `Presigned URL HTTP ${status}: ${errJson.error || 'Aucun détail fourni par le serveur'}`
        };
      }

      const presignedData = await presignedResponse.json();
      const { uploadUrl, objectKey, publicUrl } = presignedData;
      // Le serveur renvoie le type exactement signé et le client l'utilise strictement
      const signedContentType = presignedData.signedContentType || presignedData.contentType || finalContentType;

      if (isVideo) {
        console.log('[VIDEO] PRESIGNED_OK');
      } else {
        console.log('[MEDIA] PRESIGNED_OK, signedContentType:', signedContentType);
      }

      // 6. Upload binaire direct vers R2 via XMLHttpRequest (XHR) avec correspondance MIME garantie
      return new Promise<UploadResult>((resolve) => {
        const xhr = new XMLHttpRequest();
        
        // Timeout de sécurité : 600s pour l'upload d'une vidéo (10 min), 120s pour une photo
        xhr.timeout = isVideo ? 600000 : 120000;
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const rawPercent = Math.round((event.loaded / event.total) * 100);
            const globalPercent = Math.round(30 + (rawPercent * 0.7)); 
            if (isVideo) {
              console.log(`[VIDEO_PROGRESS] ${rawPercent}% (Global: ${globalPercent}%)`);
              onProgress?.(`Envoi de la vidéo vers le stockage (${rawPercent}%)...`, globalPercent);
            } else {
              console.log(`[MEDIA_PROGRESS] ${rawPercent}% (Global: ${globalPercent}%)`);
              onProgress?.(`Envoi de la photo (${rawPercent}%)...`, globalPercent);
            }
          }
        };

        xhr.onload = async () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            if (isVideo) {
              console.log('[VIDEO] UPLOAD_OK');
            } else {
              console.log('[MEDIA] R2_PUT_OK');
            }
            onProgress?.('Envoi terminé avec succès !', 100);
            const normalizeUrl = (u?: string) => u ? u.trim().replace(/^https?:\/\/(https?:\/\/)/i, '$1') : u;
            const finalPublicUrl = isMissingPersonPhoto ? undefined : (normalizeUrl(publicUrl) || `https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/${objectKey}`);
            
            let finalPosterUrl: string | undefined = undefined;
            
            if (isVideo) {
              try {
                const posterBlob = await this.generateVideoPosterBlob(processedFile);
                if (posterBlob) {
                  const posterFileName = (processedFile.name || 'video').replace(/\.[^/.]+$/, '') + '_poster.jpg';
                  const posterFile = new File([posterBlob], posterFileName, { type: 'image/jpeg' });
                  
                  const pResponse = await fetch('/api/storage/presigned-url', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                      fileName: posterFile.name,
                      contentType: 'image/jpeg',
                      folder: folder,
                      fileSize: posterFile.size
                    })
                  });

                  if (pResponse.ok) {
                    const { uploadUrl: pUploadUrl, publicUrl: pPublicUrl, objectKey: pObjectKey } = await pResponse.json();
                    
                    const pUploadRes = await fetch(pUploadUrl, {
                      method: 'PUT',
                      headers: {
                        'Content-Type': 'image/jpeg'
                      },
                      body: posterFile
                    });
                    
                    if (pUploadRes.ok) {
                      finalPosterUrl = normalizeUrl(pPublicUrl) || `https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/${pObjectKey || `${folder}/${posterFile.name}`}`;
                      console.log('[VIDEO] POSTER_UPLOAD_OK:', finalPosterUrl);
                    } else {
                      console.warn('[VIDEO] Échec du téléversement de la miniature R2:', pUploadRes.status);
                    }
                  }
                }
              } catch (posterErr) {
                console.warn('[VIDEO] Failed to upload poster:', posterErr);
              }
            }

            // Vidéo : demande (sans attendre, sans erreur possible) la finalisation de qualité par le serveur
            if (isVideo && objectKey && !isMissingPersonPhoto && !isWalletProof) {
              try {
                void fetch('/api/media/optimize', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify({ key: objectKey }),
                  keepalive: true
                }).catch(() => { /* bonus : sans gravité */ });
              } catch { /* sans gravité */ }
            }

            resolve({
              success: true,
              mediaUrl: finalPublicUrl,
              posterUrl: finalPosterUrl,
              objectKey
            });
          } else {
            console.error(`[MEDIA] R2_PUT_FAIL Status: ${xhr.status}`);
            let statusText = 'refus de signature (403)';
            if (xhr.status !== 403) {
              statusText = xhr.status === 429 ? 'limite atteinte, nouvel essai' : `erreur de stockage (${xhr.status})`;
            }
            resolve({
              success: false,
              error: statusText,
              technicalDetail: `R2 PUT Response HTTP ${xhr.status} ${xhr.statusText || ''}`
            });
          }
        };

        const putStartTime = Date.now();

        xhr.onerror = () => {
          const elapsedMs = Date.now() - putStartTime;
          let hostname = 'inconnu';
          try {
            hostname = new URL(uploadUrl).hostname;
          } catch (e) {}

          const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
          const fileSizeFormatted = `${(processedFile.size / 1024).toFixed(1)} Ko`;

          const debugInfo = `readyState: ${xhr.readyState}, status: ${xhr.status || 0}, enLigne: ${isOnline}, hôte: ${hostname}, signedContentType: ${signedContentType}, taille: ${fileSizeFormatted}, durée: ${elapsedMs}ms`;
          console.error('[MEDIA] R2_PUT_ERROR (Network/CORS)', debugInfo);

          resolve({
            success: false,
            error: 'réseau',
            technicalDetail: `Erreur réseau ou CORS R2 / Signature bloquée. Details: ${debugInfo}`
          });
        };

        xhr.ontimeout = () => {
          console.error('[MEDIA] R2_PUT_TIMEOUT');
          resolve({
            success: false,
            error: 'réseau',
            technicalDetail: "Timeout du transfert R2 (délai dépassé)"
          });
        };

        xhr.open('PUT', uploadUrl, true);
        // Garantit l'utilisation stricte du type MIME renvoyé par le serveur
        xhr.setRequestHeader('Content-Type', signedContentType);
        
        if (isVideo) {
          console.log(`[VIDEO] UPLOAD_START via XHR with Content-Type: ${signedContentType}`);
        } else {
          console.log(`[MEDIA] R2_PUT_START via XHR with Content-Type: ${signedContentType}`);
        }
        
        xhr.send(processedFile);
      });
    } catch (error: any) {
      console.error('[MediaUploadService] Upload exception:', error);
      return {
        success: false,
        error: error?.message || "Impossible d'envoyer le média."
      };
    }
  }



  /**
   * Retire les blocs de métadonnées (EXIF / GPS, XMP, IPTC) d'un fichier JPEG sans toucher à l'image.
   * Utilisé quand le redessin de la photo échoue : on n'envoie jamais l'original avec sa position.
   */
  static async stripJpegMetadata(file: File): Promise<File> {
    try {
      if (!/jpe?g/i.test(file.type || '') && !/\.jpe?g$/i.test(file.name || '')) return file;
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return file;
      const out: number[] = [0xff, 0xd8];
      let i = 2;
      while (i + 4 <= buf.length) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        if (marker === 0xda) break; // début des données image
        const len = (buf[i + 2] << 8) | buf[i + 3];
        if (len < 2 || i + 2 + len > buf.length) return file;
        const isMeta = marker === 0xe1 || marker === 0xed || marker === 0xfe; // APP1 (EXIF/XMP), APP13 (IPTC), commentaire
        if (!isMeta) for (let k = 0; k < len + 2; k++) out.push(buf[i + k]);
        i += 2 + len;
      }
      const head = Uint8Array.from(out);
      return new File([head, buf.subarray(i)], file.name, { type: 'image/jpeg' });
    } catch {
      return file;
    }
  }

  static async compressImage(file: File, maxDimension = 1600, quality = 0.75): Promise<File> {
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      const fallback = () => { void MediaUploadService.stripJpegMetadata(file).then(resolve); };

      // Safety timeout (5 seconds) to prevent infinite loading
      const timeout = setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
        fallback();
      }, 5000);

      img.onload = () => {
        clearTimeout(timeout);
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((maxDimension * height) / width);
            width = maxDimension;
          } else {
            width = Math.round((maxDimension * width) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        // Fond blanc : une image PNG transparente ne devient plus noire une fois convertie en JPEG
        if (ctx) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, width, height); }
        ctx?.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (blob) {
            resolve(new File([blob], file.name, { type: 'image/jpeg' }));
          } else {
            fallback();
          }
        }, 'image/jpeg', quality);
      };

      img.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(objectUrl);
        fallback();
      };

      img.src = objectUrl;
    });
  }

  private static async generateVideoPosterBlob(videoFile: File): Promise<Blob | undefined> {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        const objectUrl = URL.createObjectURL(videoFile);
        video.src = objectUrl;

        let hasResolved = false;
        let timer: any = null;
        const finish = (blob?: Blob) => {
          if (hasResolved) return;
          hasResolved = true;
          if (timer) clearTimeout(timer);
          URL.revokeObjectURL(objectUrl);
          resolve(blob);
        };

        const captureFrame = () => {
          try {
            if (video.videoWidth > 0 && video.videoHeight > 0) {
              const canvas = document.createElement('canvas');
              let w = video.videoWidth || 640;
              let h = video.videoHeight || 360;
              const maxDim = 640;
              if (w > maxDim || h > maxDim) {
                if (w > h) {
                  h = Math.round((h * maxDim) / w);
                  w = maxDim;
                } else {
                  w = Math.round((w * maxDim) / h);
                  h = maxDim;
                }
              }
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                canvas.toBlob((blob) => {
                  finish(blob || undefined);
                }, 'image/jpeg', 0.8);
                return;
              }
            }
          } catch (err) {
            console.warn('[MEDIA] Error drawing poster canvas:', err);
          }
          finish(undefined);
        };

        video.onseeked = () => {
          captureFrame();
        };

        const trySeek = () => {
          try {
            const duration = video.duration || 2;
            const targetTime = duration > 0.5 ? 0.5 : (duration > 0.1 ? 0.1 : 0);
            video.currentTime = targetTime;
          } catch {
            captureFrame();
          }
        };

        video.onloadedmetadata = trySeek;
        video.onloadeddata = () => {
          if (video.currentTime === 0) trySeek();
        };

        video.onerror = () => finish(undefined);
        timer = setTimeout(() => {
          captureFrame();
        }, 3500);
      } catch {
        resolve(undefined);
      }
    });
  }
}
