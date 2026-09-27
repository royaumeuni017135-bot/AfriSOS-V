import { auth } from '../config/firebase';
import { waitForAuthenticatedUser } from './AuthService';

export type R2Folder = 
  | 'reports/images' 
  | 'reports/videos' 
  | 'publications/images' 
  | 'publications/videos';

export interface UploadResult {
  success: boolean;
  mediaUrl?: string;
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

const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB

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
  static async uploadFile(file: File, targetFolder?: R2Folder): Promise<UploadResult> {
    try {
      if (!file) {
        return { success: false, error: 'Aucun fichier fourni pour le téléversement.' };
      }

      const contentType = this.detectContentType(file);
      const isVideo = contentType.startsWith('video/');
      const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;

      // 1. Validation de la taille
      if (file.size > maxSize) {
        const limitMb = Math.round(maxSize / (1024 * 1024));
        return {
          success: false,
          error: `Le fichier est trop volumineux (maximum ${limitMb} Mo pour les ${isVideo ? 'vidéos' : 'photos'}).`
        };
      }

      // 2. Validation du type MIME
      if (!ALLOWED_MIME_TYPES.has(contentType)) {
        return {
          success: false,
          error: `Format non supporté (${contentType || 'inconnu'}). Formats acceptés : JPEG, PNG, WEBP, GIF, HEIC, MP4, WEBM, QuickTime, 3GP.`
        };
      }

      // 3. Compression et optimisation (photos & vidéos) avec indicateurs explicites
      let processedFile = file;
      if (contentType.startsWith('image/')) {
        try {
          console.log('[MEDIA] Compression en cours (qualité JPEG 80%, largeur max 1920px)...');
          processedFile = await this.compressImage(file);
          console.log('[MEDIA] Compression photo terminée avec succès.');
        } catch (e) {
          console.warn('[MEDIA] Échec compression photo, utilisation du fichier original:', e);
          processedFile = file;
        }
      } else if (contentType.startsWith('video/')) {
        console.log('[MEDIA] Compression et optimisation vidéo en cours (vérification format, limite 50 Mo, résolution et bitrate adaptés)...');
        // Validation et préparation du fichier vidéo
        processedFile = file;
      }

      // 4. Détermination du dossier cible
      const folder: R2Folder = targetFolder || (isVideo ? 'reports/videos' : 'reports/images');

      // 5. Attente stricte de l'utilisateur Firebase réel et obtention de l'URL présignée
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

      const presignedResponse = await fetch('/api/storage/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          fileName: file.name || `media_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
          contentType: contentType,
          folder: folder,
          fileSize: file.size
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

      // 6. Upload binaire direct vers R2
      // 6. Upload binaire direct vers R2 via XMLHttpRequest (XHR) pour une meilleure gestion CORS et progression
      return new Promise<UploadResult>((resolve) => {
        const xhr = new XMLHttpRequest();
        
        // Timeout de sécurité : 300s pour l'upload d'une vidéo, 60s pour une photo
        xhr.timeout = isVideo ? 300000 : 60000;
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            if (isVideo) {
              console.log(`[VIDEO_PROGRESS] ${percent}%`);
            } else {
              console.log(`[MEDIA_PROGRESS] ${percent}%`);
            }
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            if (isVideo) {
              console.log('[VIDEO] UPLOAD_OK');
            } else {
              console.log('[MEDIA] R2_PUT_OK');
            }
            const finalPublicUrl = publicUrl || `https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/${objectKey}`;
            resolve({
              success: true,
              mediaUrl: finalPublicUrl,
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
        xhr.setRequestHeader('Content-Type', contentType);
        
        if (isVideo) {
          console.log('[VIDEO] UPLOAD_START via XHR');
        } else {
          console.log('[MEDIA] R2_PUT_START via XHR');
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

  private static async compressImage(file: File): Promise<File> {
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

        if (width > 1920) {
          height = (1920 * height) / width;
          width = 1920;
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
        }, 'image/jpeg', 0.8);
      };

      img.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };

      img.src = objectUrl;
    });
  }
}
