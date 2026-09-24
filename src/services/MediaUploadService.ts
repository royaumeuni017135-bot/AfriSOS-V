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
          processedFile = await this.compressImage(file);
          console.log(`[MediaUploadService] Image compressed: ${file.size} -> ${processedFile.size} bytes`);
        } catch (e) {
          console.warn('[MediaUploadService] Compression failed, using original', e);
        }
      }

      // 4. Détermination du dossier cible
      const folder: R2Folder = targetFolder || (isVideo ? 'reports/videos' : 'reports/images');

      // 5. Obtenir l'URL présignée
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        return { success: false, error: 'Utilisateur non authentifié.' };
      }

      const presignedResponse = await fetch('/api/storage/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          fileName: file.name || `media_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
          contentType: processedFile.type,
          folder: folder
        })
      });

      if (!presignedResponse.ok) {
        const errJson = await presignedResponse.json().catch(() => ({}));
        return { success: false, error: errJson.error || 'Erreur lors de la génération de l\'URL.' };
      }

      const { uploadUrl, objectKey } = await presignedResponse.json();

      // 6. Upload binaire direct vers R2
      console.log(`[MediaUploadService] Uploading binary directly to R2...`);
      
      const uploadResponse = await fetch(uploadUrl, {
        method: 'PUT',
        body: processedFile,
        headers: {
          'Content-Type': processedFile.type
        }
      });

      if (!uploadResponse.ok) {
        throw new Error(`Échec de l'upload vers R2: ${uploadResponse.statusText}`);
      }

      return {
        success: true,
        mediaUrl: `/api/storage/media?key=${encodeURIComponent(objectKey)}`,
        objectKey
      };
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
      img.src = URL.createObjectURL(file);
      img.onload = () => {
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
          if (blob) {
            resolve(new File([blob], file.name, { type: 'image/jpeg' }));
          } else {
            resolve(file);
          }
        }, 'image/jpeg', 0.8);
      };
    });
  }
}
