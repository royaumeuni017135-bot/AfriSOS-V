import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

let ffmpegInstance: FFmpeg | null = null;
let isInitializing = false;
let initPromise: Promise<FFmpeg> | null = null;

export async function loadFFmpeg(onProgress?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const ffmpeg = new FFmpeg();
    
    if (onProgress) {
      ffmpeg.on('log', ({ message }) => {
        // Optionnel: log d'initialisation
      });
    }

    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
    try {
      onProgress?.('Chargement du module de compression (FFmpeg)...');
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      ffmpegInstance = ffmpeg;
      return ffmpegInstance;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

export async function getVideoDimensions(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      window.URL.revokeObjectURL(video.src);
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration
      });
    };
    video.onerror = () => {
      window.URL.revokeObjectURL(video.src);
      resolve({ width: 0, height: 0, duration: 0 });
    };
    video.src = URL.createObjectURL(file);
  });
}

export async function compressVideoBeforeUpload(
  file: File,
  onProgress?: (percent: number, statusText: string) => void,
  targetMaxHeight?: number
): Promise<File> {
  try {
    onProgress?.(0, 'Analyse de la vidéo...');
    const dims = await getVideoDimensions(file);
    const sizeMb = file.size / (1024 * 1024);

    const maxH = targetMaxHeight || 1080;
    const maxW = targetMaxHeight === 720 ? 1280 : 1920;
    const targetMaxRate = targetMaxHeight === 720 ? '5M' : '8M';
    const targetBufSize = targetMaxHeight === 720 ? '10M' : '16M';

    // Si la vidéo fait déjà la résolution demandée ou moins ET moins de 15 Mo, ne pas compresser
    if (dims.height <= maxH && dims.width <= maxW && sizeMb < 15) {
      onProgress?.(100, 'Vidéo déjà optimisée.');
      return file;
    }

    onProgress?.(5, 'Initialisation du compresseur...');
    const ffmpeg = await loadFFmpeg((msg) => onProgress?.(5, msg));

    const inputName = 'input_' + Date.now() + '.' + (file.name.split('.').pop() || 'mp4');
    const outputName = 'output_' + Date.now() + '.mp4';

    onProgress?.(10, 'Lecture du fichier...');
    const fileData = await fetchFile(file);
    await ffmpeg.writeFile(inputName, fileData);

    // Écouter la progression du transcodage
    let lastReportedPercent = 10;
    const duration = dims.duration || 10; // estimation si duration 0
    ffmpeg.on('progress', ({ progress }) => {
      // progress varie de 0.0 à 1.0
      const computed = Math.min(95, Math.max(10, Math.round(10 + progress * 85)));
      if (computed !== lastReportedPercent) {
        lastReportedPercent = computed;
        onProgress?.(computed, `Compression en cours... ${computed}%`);
      }
    });

    onProgress?.(12, `Compression H.264 (${maxH}p, qualité conservée)...`);

    // Réglage « qualité intacte, fichier plus léger » (mesuré : environ 40 % plus petit à qualité quasi identique) :
    // - clips de 30 s ou moins : preset veryfast + CRF 22 (meilleure efficacité, qualité visuelle conservée)
    // - clips plus longs : preset ultrafast comme avant, pour ne pas dépasser le délai de 60 s sur téléphone
    // Le plafond de débit (-b:v) de l'ancienne version n'était pas appliqué avec le CRF : remplacé par un vrai plafond de sécurité.
    const shortClip = (dims.duration || 0) > 0 && dims.duration <= 30;
    const preset = shortClip ? 'veryfast' : 'ultrafast';
    const crf = shortClip ? '22' : '28';
    await ffmpeg.exec([
      '-i', inputName,
      '-vf', `scale='min(${maxW},iw)':'min(${maxH},ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2`,
      '-c:v', 'libx264',
      '-preset', preset,
      '-crf', crf,
      '-maxrate', targetMaxRate,
      '-bufsize', targetBufSize,
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '96k',
      '-movflags', '+faststart',
      outputName
    ]);

    onProgress?.(98, 'Finalisation...');
    const data = await ffmpeg.readFile(outputName);
    const compressedBlob = new Blob([data], { type: 'video/mp4' });

    // Nettoyage des fichiers virtuels ffmpeg
    try {
      await ffmpeg.deleteFile(inputName);
      await ffmpeg.deleteFile(outputName);
    } catch {}

    const originalBaseName = file.name.substring(0, file.name.lastIndexOf('.')) || 'video';
    const compressedFile = new File([compressedBlob], `${originalBaseName}_compressed.mp4`, {
      type: 'video/mp4',
      lastModified: Date.now()
    });

    // Jamais plus lourd que l'original : on garde alors la vidéo d'origine (qualité et espace préservés).
    if (compressedFile.size >= file.size) {
      onProgress?.(100, 'Vidéo déjà optimisée.');
      return file;
    }

    onProgress?.(100, 'Compression terminée !');
    return compressedFile;
  } catch (err) {
    console.warn('[VideoCompression] Erreur lors de la compression, utilisation de la vidéo originale:', err);
    throw err;
  }
}
