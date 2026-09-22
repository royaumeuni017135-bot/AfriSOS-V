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

      // 3. Détermination du dossier cible
      const folder: R2Folder = targetFolder || (isVideo ? 'reports/videos' : 'reports/images');

      // 4. Appel de l'API backend pour obtenir l'URL pré-signée S3/R2
      const presignResponse = await fetch('/api/storage/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fileName: file.name || `media_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
          contentType,
          folder
        })
      });

      if (!presignResponse.ok) {
        // En cas de service R2 non encore configuré ou indisponible, bascule en repli local (Offline-first)
        console.warn('[MediaUploadService] R2 non configuré ou indisponible. Bascule sur le stockage local temporaire.');
        const fallbackUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        return {
          success: true,
          mediaUrl: fallbackUrl,
          objectKey: `local_${Date.now()}`
        };
      }

      const { uploadUrl, objectKey } = await presignResponse.json();

      if (!uploadUrl || !objectKey) {
        const fallbackUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        return {
          success: true,
          mediaUrl: fallbackUrl,
          objectKey: `local_${Date.now()}`
        };
      }

      // 5. Envoi direct du binaire vers Cloudflare R2 (PUT direct client-to-R2)
      try {
        const r2UploadResponse = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': contentType
          },
          body: file
        });

        if (!r2UploadResponse.ok) {
          console.warn('[MediaUploadService] Échec PUT R2, utilisation du repli local.');
          const fallbackUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(file);
          });
          return {
            success: true,
            mediaUrl: fallbackUrl,
            objectKey: `local_${Date.now()}`
          };
        }
      } catch (err) {
        console.warn('[MediaUploadService] Erreur réseau PUT R2, utilisation du repli local.', err);
        const fallbackUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        return {
          success: true,
          mediaUrl: fallbackUrl,
          objectKey: `local_${Date.now()}`
        };
      }

      // 6. Construction de l'URL d'accès média sécurisée utilisable par l'application
      const mediaUrl = `/api/storage/media?key=${encodeURIComponent(objectKey)}`;

      return {
        success: true,
        mediaUrl,
        objectKey
      };
    } catch (error: any) {
      console.error('[MediaUploadService] Upload exception:', error);
      return {
        success: false,
        error: error?.message || 'Erreur réseau lors du transfert vers le stockage Cloudflare R2.'
      };
    }
  }
}
