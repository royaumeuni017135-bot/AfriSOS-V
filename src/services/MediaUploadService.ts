import { auth } from '../config/firebase';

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
  'video/3gpp'
]);

const MAX_IMAGE_SIZE = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB

export class MediaUploadService {
  /**
   * Détecte le dossier R2 approprié selon le type de fichier et le contexte (report ou publication).
   */
  static getFolderForFile(file: File, context: 'reports' | 'publications'): R2Folder {
    const isVideo = file.type.startsWith('video/');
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

      const contentType = (file.type || '').toLowerCase();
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

      // 3. Compression logic for images
      let processedFile = file;
      if (file.type.startsWith('image/')) {
        try {
          console.log("[DIAGNOSTIC] [STEP 5.1] COMPRESS_START");
          processedFile = await this.compressImage(file);
          console.log(`[DIAGNOSTIC] [STEP 5.2] COMPRESS_END: ${file.size} -> ${processedFile.size} bytes`);
        } catch (e) {
          console.warn('[DIAGNOSTIC] [STEP 5.3] COMPRESS_FAIL', e);
        }
      }

      // 4. Détermination du dossier cible
      const folder: R2Folder = targetFolder || (isVideo ? 'reports/videos' : 'reports/images');

      // 5. Obtenir l'URL présignée
      console.log("[DIAGNOSTIC] [STEP 5.4] GET_PRESIGNED_START");
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        console.error('[DIAGNOSTIC] [STEP 5.5] NO_TOKEN');
        return { 
          success: false, 
          error: 'Échec de l\'authentification: Token manquant. Assurez-vous d\'être connecté avec un compte Google réel.' 
        };
      }

      console.log(`[DIAGNOSTIC] [STEP 5.6] PRESIGNED_FETCH_START: ${file.name}`);
      
      // Timeout controller for network calls
      const controller = new AbortController();
      const fetchTimeout = setTimeout(() => controller.abort(), 15000); // 15s timeout

      const presignedResponse = await fetch('/api/storage/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          fileName: file.name || `media_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
          contentType: processedFile.type,
          folder: folder
        })
      });

      clearTimeout(fetchTimeout);

      if (!presignedResponse.ok) {
        const errJson = await presignedResponse.json().catch(() => ({}));
        console.error('[DIAGNOSTIC] [STEP 5.7] PRESIGNED_FETCH_FAIL:', presignedResponse.status, errJson);
        return { 
          success: false, 
          error: errJson.error || `Erreur serveur (${presignedResponse.status}) lors de la signature.` 
        };
      }

      const { uploadUrl, objectKey } = await presignedResponse.json();
      console.log(`[DIAGNOSTIC] [STEP 5.8] PRESIGNED_FETCH_SUCCESS. Target Key: ${objectKey}`);

      // 6. Upload binaire direct vers R2
      console.log(`[DIAGNOSTIC] [STEP 5.9] R2_PUT_START`);
      
      const r2Controller = new AbortController();
      const r2Timeout = setTimeout(() => r2Controller.abort(), 60000); // 60s for real binary upload

      try {
        const uploadResponse = await fetch(uploadUrl, {
          method: 'PUT',
          body: processedFile,
          signal: r2Controller.signal,
          headers: {
            'Content-Type': processedFile.type
          }
        });

        clearTimeout(r2Timeout);

        if (!uploadResponse.ok) {
          console.error(`[DIAGNOSTIC] [STEP 5.10] R2_PUT_FAIL. Status: ${uploadResponse.status}`);
          throw new Error(`Échec du transfert vers R2 (${uploadResponse.status}).`);
        }

        console.log(`[DIAGNOSTIC] [STEP 5.11] R2_PUT_SUCCESS`);

        return {
          success: true,
          mediaUrl: `/api/storage/media?key=${encodeURIComponent(objectKey)}`,
          objectKey
        };
      } catch (fetchErr: any) {
        console.error('[DEBUG] Fetch error during R2 PUT:', fetchErr);
        if (fetchErr.message === 'Failed to fetch') {
           return {
             success: false,
             error: "Erreur réseau (CORS probable) : L'upload direct vers Cloudflare R2 a été bloqué par votre navigateur. Vérifiez la configuration CORS de votre bucket."
           };
        }
        throw fetchErr;
      }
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
        console.warn('[MediaUploadService] Compression timeout, using original file');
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
        console.error('[MediaUploadService] Failed to load image for compression');
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };

      img.src = objectUrl;
    });
  }
}
