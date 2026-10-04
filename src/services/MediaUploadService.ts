import { auth } from '../config/firebase';
import { waitForAuthenticatedUser } from './AuthService';

export type R2Folder = 
  | 'reports/images' 
  | 'reports/videos' 
  | 'publications/images' 
  | 'publications/videos'
  | 'identity/sentinel-applications'
  | 'wallet/proofs'
  | 'announcements/images'
  | 'announcements/videos';

export interface UploadResult {
  success: boolean;
  mediaUrl?: string;
  posterUrl?: string;
  objectKey?: string;
  error?: string;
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
const MAX_VIDEO_SIZE = 150 * 1024 * 1024; // 150 MB (Nouveau)
const MAX_VIDEO_DURATION_SEC = 60; // 60 secondes max (Nouveau)

export class MediaUploadService {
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
      if (!file) {
        return { success: false, error: 'Aucun fichier fourni pour le téléversement.' };
      }

      const isWalletProof = targetFolder === 'wallet/proofs';
      const initialContentType = this.detectContentType(file);
      const isVideo = initialContentType.startsWith('video/');
      const maxSize = isWalletProof ? 5 * 1024 * 1024 : (isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE);

      // 1. Validation de la taille initiale
      if (file.size > maxSize) {
        const limitMb = Math.round(maxSize / (1024 * 1024));
        return {
          success: false,
          error: `Le fichier est trop volumineux (maximum ${limitMb} Mo pour les ${isWalletProof ? 'reçus' : isVideo ? 'vidéos' : 'photos'}).`
        };
      }

      // 2. Validation du type MIME
      if (isWalletProof) {
        const ALLOWED_WALLET_PROOF_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
        if (!ALLOWED_WALLET_PROOF_MIMES.has(initialContentType)) {
          return {
            success: false,
            error: `Format non supporté pour un reçu (${initialContentType || 'inconnu'}). Formats acceptés : JPEG, PNG, WEBP.`
          };
        }
      } else if (!ALLOWED_MIME_TYPES.has(initialContentType)) {
        return {
          success: false,
          error: `Format non supporté (${initialContentType || 'inconnu'}). Formats acceptés : JPEG, PNG, WEBP, GIF, HEIC, MP4, WEBM, QuickTime, 3GP.`
        };
      }

      // 3. Compression et optimisation (photos & vidéos) avec indicateurs explicites
      let processedFile = file;
      if (initialContentType.startsWith('image/')) {
        try {
          const maxDim = isWalletProof ? 1600 : 1920;
          const qual = isWalletProof ? 0.7 : 0.8;
          console.log(`[MEDIA] Compression photo en cours (JPEG ${qual * 100}%, max ${maxDim}px)...`);
          onProgress?.('Compression photo en cours...', 10);
          processedFile = await this.compressImage(file, maxDim, qual);
          console.log('[MEDIA] Compression photo terminée avec succès.');
        } catch (e) {
          console.warn('[MEDIA] Échec compression photo, utilisation du fichier original:', e);
          processedFile = file;
        }
      } else if (initialContentType.startsWith('video/')) {
        try {
          // [MISSION MULTI-MEDIA] Compression vidéo avec progression
          const startTime = Date.now();
          console.log('[MEDIA] Encodage et compression vidéo en cours (max 720p, 1.2 Mbps)...');
          onProgress?.('Compression vidéo (Ne ferme pas l\'application)...', 0);
          processedFile = await this.compressVideo(file, (percent) => {
            onProgress?.(`Compression vidéo (${percent}%) - Ne ferme pas l'application...`, Math.round(percent * 0.3)); // 0-30% pour compression
          });
          const duration = ((Date.now() - startTime) / 1000).toFixed(1);
          console.log(`[MEDIA] Compression terminée en ${duration}s.`);
          
          if (processedFile.size > MAX_VIDEO_SIZE) {
             console.warn(`[MEDIA] Vidéo toujours trop grande après compression (> ${MAX_VIDEO_SIZE / (1024*1024)} Mo).`);
             // Si la compression échoue à réduire sous la limite, on s'arrête là
             if (processedFile.size > MAX_VIDEO_SIZE) {
               return { success: false, error: `La vidéo compressée (${(processedFile.size / (1024 * 1024)).toFixed(1)} Mo) dépasse la limite de ${MAX_VIDEO_SIZE / (1024*1024)} Mo.` };
             }
          }
        } catch (e) {
          console.warn('[MEDIA] Échec compression vidéo, tentative avec original:', e);
          if (file.size <= MAX_VIDEO_SIZE) {
            processedFile = file;
          } else {
            return { success: false, error: `La compression a échoué et le fichier original dépasse ${MAX_VIDEO_SIZE / (1024*1024)} Mo.` };
          }
        }
      }

      // Re-détection stricte du type MIME exact du fichier traité (notamment pour les vidéos WebM/MP4 ré-encodées)
      const finalContentType = this.detectContentType(processedFile);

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
          error: authErr.message || 'Authentification requise : Vous devez être connecté avec votre compte Google.' 
        };
      }

      if (!authUser || !authUser.uid) {
        console.log('[MEDIA] AUTH_NOT_READY');
        return { 
          success: false, 
          error: 'Authentification requise : Aucun utilisateur Firebase valide.' 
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
            error: 'Échec de l\'authentification: Token Firebase introuvable ou expiré.' 
          };
        }
      } catch (tokErr: any) {
        console.log('[MEDIA] AUTH_NOT_READY');
        return { 
          success: false, 
          error: `Impossible de récupérer le token Firebase: ${tokErr?.message || 'Erreur inconnue'}` 
        };
      }

      // Timeout controller for presigned url request
      const controller = new AbortController();
      const fetchTimeout = setTimeout(() => controller.abort(), 30000);

      onProgress?.('Génération du lien sécurisé...', 60);

      const presignedResponse = await fetch('/api/storage/presigned-url', {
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
          fileSize: processedFile.size
        })
      });

      clearTimeout(fetchTimeout);

      if (!presignedResponse.ok) {
        const errJson = await presignedResponse.json().catch(() => ({}));
        console.error('[MEDIA] PRESIGNED_FAIL:', presignedResponse.status, errJson);
        return { 
          success: false, 
          error: errJson.error || `Erreur serveur (${presignedResponse.status}) lors de la signature.` 
        };
      }

      const { uploadUrl, objectKey, publicUrl } = await presignedResponse.json();
      if (isVideo) {
        console.log('[VIDEO] PRESIGNED_OK');
      } else {
        console.log('[MEDIA] PRESIGNED_OK');
      }

      // 6. Upload binaire direct vers R2 via XMLHttpRequest (XHR) avec correspondance MIME garantie
      return new Promise<UploadResult>((resolve) => {
        const xhr = new XMLHttpRequest();
        
        // Timeout de sécurité : 300s pour l'upload d'une vidéo, 60s pour une photo
        xhr.timeout = isVideo ? 300000 : 60000;
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const rawPercent = Math.round((event.loaded / event.total) * 100);
            // On ajuste le pourcentage global : compression (0-30%) + upload (30-100%)
            const globalPercent = Math.round(30 + (rawPercent * 0.7)); 
            if (isVideo) {
              console.log(`[VIDEO_PROGRESS] ${rawPercent}% (Global: ${globalPercent}%)`);
              onProgress?.(`Envoi de la vidéo vers R2 (${rawPercent}%)...`, globalPercent);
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
            const finalPublicUrl = publicUrl || `https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/${objectKey}`;
            
            let finalPosterUrl: string | undefined = undefined;
            
            // Si c'est une vidéo, on tente de générer et d'uploader une miniature réelle vers R2
            if (isVideo) {
              try {
                const posterBlob = await this.generateVideoPosterBlob(processedFile);
                if (posterBlob) {
                  const posterFileName = (processedFile.name || 'video').replace(/\.[^/.]+$/, '') + '_poster.jpg';
                  const posterFile = new File([posterBlob], posterFileName, { type: 'image/jpeg' });
                  
                  // Récupération d'un lien présigné pour la miniature
                  const pResponse = await fetch('/api/storage/presigned-url', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                      fileName: posterFile.name,
                      contentType: 'image/jpeg',
                      folder: folder, // Même dossier que la vidéo
                      fileSize: posterFile.size
                    })
                  });

                  if (pResponse.ok) {
                    const { uploadUrl: pUploadUrl, publicUrl: pPublicUrl } = await pResponse.json();
                    
                    // Upload synchrone de la miniature (car petite taille)
                    const pXhr = new XMLHttpRequest();
                    pXhr.open('PUT', pUploadUrl, false); // synchrone pour simplifier ici
                    pXhr.setRequestHeader('Content-Type', 'image/jpeg');
                    pXhr.send(posterFile);
                    
                    if (pXhr.status >= 200 && pXhr.status < 300) {
                      finalPosterUrl = pPublicUrl || `https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/${folder}/${posterFile.name}`;
                      console.log('[VIDEO] POSTER_UPLOAD_OK:', finalPosterUrl);
                    }
                  }
                }
              } catch (posterErr) {
                console.warn('[VIDEO] Failed to upload poster:', posterErr);
              }
            }

            resolve({
              success: true,
              mediaUrl: finalPublicUrl,
              posterUrl: finalPosterUrl,
              objectKey
            });
          } else {
            console.error(`[MEDIA] R2_PUT_FAIL Status: ${xhr.status}`);
            resolve({
              success: false,
              error: `Échec R2 (HTTP ${xhr.status}) : ${xhr.statusText || 'Erreur lors du transfert.'}`
            });
          }
        };

        xhr.onerror = () => {
          console.error('[MEDIA] R2_PUT_ERROR (Network/CORS)');
          resolve({
            success: false,
            error: "Erreur réseau ou CORS : Le transfert direct vers R2 a été bloqué par le navigateur ou la connexion a été interrompue."
          });
        };

        xhr.ontimeout = () => {
          console.error('[MEDIA] R2_PUT_TIMEOUT');
          resolve({
            success: false,
            error: "Le délai d'attente pour le transfert a été dépassé. Veuillez réessayer."
          });
        };

        xhr.open('PUT', uploadUrl, true);
        // Garantit la correspondance parfaite du Content-Type avec l'URL pré-signée
        xhr.setRequestHeader('Content-Type', finalContentType);
        
        if (isVideo) {
          console.log(`[VIDEO] UPLOAD_START via XHR with Content-Type: ${finalContentType}`);
        } else {
          console.log(`[MEDIA] R2_PUT_START via XHR with Content-Type: ${finalContentType}`);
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
   * Compresse une vidéo dans le navigateur via Canvas HTML5, captureStream et MediaRecorder.
   * Redimensionne à max 1280x720 (720p) et limite le bitrate à 1.5 Mbps.
   */
  private static async compressVideo(
    file: File, 
    onProgress?: (percent: number) => void
  ): Promise<File> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !(window as any).MediaRecorder) {
        console.warn('[MEDIA] MediaRecorder non disponible, utilisation du fichier vidéo original.');
        return resolve(file);
      }

      const video = document.createElement('video');
      const objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';

      // Détecter le premier format vidéo supporté par MediaRecorder sur le navigateur du client
      const candidateTypes = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4'
      ];
      let selectedMimeType = '';
      for (const type of candidateTypes) {
        if (MediaRecorder.isTypeSupported(type)) {
          selectedMimeType = type;
          break;
        }
      }

      if (!selectedMimeType) {
        console.warn('[MEDIA] Aucun type MIME MediaRecorder supporté, utilisation du fichier original.');
        URL.revokeObjectURL(objectUrl);
        return resolve(file);
      }

      // Safety timeout : 30 secondes pour la compression vidéo navigateur
      const timeout = setTimeout(() => {
        console.warn('[MEDIA] Timeout compression vidéo (30s), utilisation du fichier original.');
        cleanup();
        resolve(file);
      }, 30000);

      const cleanup = () => {
        clearTimeout(timeout);
        video.pause();
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(objectUrl);
      };

      video.onloadedmetadata = async () => {
        try {
          const originalWidth = video.videoWidth || 1280;
          const originalHeight = video.videoHeight || 720;
          let duration = video.duration || 0;

          // [CORRECTION POINT 6] Limite de durée
          if (duration > MAX_VIDEO_DURATION_SEC) {
            console.warn(`[MEDIA] Vidéo trop longue (${duration}s), limitation à ${MAX_VIDEO_DURATION_SEC}s`);
            duration = MAX_VIDEO_DURATION_SEC;
          }

          // Redimensionnement vers max 1280x720 en préservant le ratio d'aspect
          let targetWidth = originalWidth;
          let targetHeight = originalHeight;
          const MAX_W = 1280;
          const MAX_H = 720;

          if (targetWidth > MAX_W || targetHeight > MAX_H) {
            const scaleW = MAX_W / targetWidth;
            const scaleH = MAX_H / targetHeight;
            const scale = Math.min(scaleW, scaleH);
            targetWidth = Math.round(targetWidth * scale);
            targetHeight = Math.round(targetHeight * scale);
          }

          // Ajustement dimensions paires pour l'encodeur vidéo
          targetWidth = targetWidth % 2 === 0 ? targetWidth : targetWidth - 1;
          targetHeight = targetHeight % 2 === 0 ? targetHeight : targetHeight - 1;

          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');

          if (!ctx) {
            cleanup();
            return resolve(file);
          }

          const canvasStream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
          if (!canvasStream) {
            cleanup();
            return resolve(file);
          }

          const recorder = new MediaRecorder(canvasStream, {
            mimeType: selectedMimeType,
            videoBitsPerSecond: 1200000 // 1.2 Mbps bitrate pour viser < 5Mo/30s
          });

          const chunks: Blob[] = [];
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              chunks.push(e.data);
            }
          };

          recorder.onstop = () => {
            cleanup();
            if (chunks.length === 0) {
              return resolve(file);
            }
            const blobType = recorder.mimeType || selectedMimeType;
            const cleanMime = blobType.split(';')[0].trim();
            const finalBlob = new Blob(chunks, { type: cleanMime });

            // Si le résultat est plus lourd que l'original, conserver l'original
            if (finalBlob.size >= file.size) {
              console.log('[MEDIA] Fichier compressé plus grand que l\'original, conservation de l\'original.');
              return resolve(file);
            }

            const ext = cleanMime.includes('webm') ? 'webm' : 'mp4';
            const baseName = file.name.replace(/\.[^/.]+$/, '');
            const compressedFile = new File([finalBlob], `${baseName}_compressed.${ext}`, {
              type: cleanMime
            });

            console.log(`[MEDIA] Vidéo compressée avec succès: ${(file.size / (1024 * 1024)).toFixed(2)} Mo -> ${(compressedFile.size / (1024 * 1024)).toFixed(2)} Mo (${cleanMime})`);
            resolve(compressedFile);
          };

          recorder.start(100);

          let animFrameId: number;
          const drawFrame = () => {
            if (video.paused || video.ended) return;
            ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

            if (duration > 0 && onProgress) {
              const currentPercent = Math.min(99, Math.round((video.currentTime / duration) * 100));
              onProgress(currentPercent);
            }

            animFrameId = requestAnimationFrame(drawFrame);
          };

          video.onplay = () => {
            drawFrame();
          };

          video.onended = () => {
            cancelAnimationFrame(animFrameId);
            ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
            if (onProgress) onProgress(100);
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
          };

          video.onerror = () => {
            cancelAnimationFrame(animFrameId);
            cleanup();
            resolve(file);
          };

          await video.play();

        } catch (err) {
          console.warn('[MEDIA] Erreur durant la boucle de compression vidéo:', err);
          cleanup();
          resolve(file);
        }
      };

      video.onerror = () => {
        cleanup();
        resolve(file);
      };
    });
  }

  private static async compressImage(file: File, maxDimension = 1920, quality = 0.8): Promise<File> {
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      
      // Safety timeout (5 seconds) to prevent infinite loading
      const timeout = setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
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
        ctx?.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (blob) {
            resolve(new File([blob], file.name, { type: 'image/jpeg' }));
          } else {
            resolve(file);
          }
        }, 'image/jpeg', quality);
      };

      img.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };

      img.src = objectUrl;
    });
  }

  private static async generateVideoPosterBlob(videoFile: File): Promise<Blob | undefined> {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.muted = true;
        video.playsInline = true;
        const objectUrl = URL.createObjectURL(videoFile);
        video.src = objectUrl;

        video.onloadeddata = () => {
          video.currentTime = 0.5; // Capture à 0.5s comme demandé
        };

        video.onseeked = () => {
          try {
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
                URL.revokeObjectURL(objectUrl);
                resolve(blob || undefined);
              }, 'image/jpeg', 0.7);
              return;
            }
          } catch (err) {
            console.warn('[MEDIA] Error drawing poster canvas:', err);
          }
          URL.revokeObjectURL(objectUrl);
          resolve(undefined);
        };

        video.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(undefined);
        };

        setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
          resolve(undefined);
        }, 5000);
      } catch {
        resolve(undefined);
      }
    });
  }
}
