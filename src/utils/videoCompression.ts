import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { preferLightUploads } from './dataSaver';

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

/**
 * Vie privée : retire les métadonnées (dont la position GPS de tournage) SANS ré-encoder la vidéo.
 * Si le nettoyage est impossible, on renvoie la vidéo d'origine (l'envoi ne doit jamais être cassé).
 */
export async function stripVideoMetadata(file: File): Promise<File> {
  try {
    const ffmpeg = await loadFFmpeg();
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    const inName = 'strip_in_' + Date.now() + '.' + ext;
    const outName = 'strip_out_' + Date.now() + '.mp4';
    await ffmpeg.writeFile(inName, await fetchFile(file));
    const code = await ffmpeg.exec([
      '-i', inName,
      '-c', 'copy',
      '-map_metadata', '-1',
      '-map_chapters', '-1',
      '-movflags', '+faststart',
      outName
    ]);
    const data: any = code === 0 ? await ffmpeg.readFile(outName) : null;
    try { await ffmpeg.deleteFile(inName); } catch {}
    try { await ffmpeg.deleteFile(outName); } catch {}
    if (!data || data.length < 1024) return file;
    const base = file.name.substring(0, file.name.lastIndexOf('.')) || 'video';
    return new File([data as BlobPart], `${base}.mp4`, { type: 'video/mp4', lastModified: Date.now() });
  } catch (e) {
    console.warn('[VideoCompression] Nettoyage des métadonnées impossible, vidéo d\'origine conservée :', e);
    return file;
  }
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

    // Économie de données OU connexion lente (2G/3G) : 720p (environ 2 fois plus rapide à préparer et plus léger à envoyer) ;
    // sinon 1080p comme avant.
    const maxH = targetMaxHeight || (preferLightUploads() ? 720 : 1080);
    const is720 = maxH === 720;
    const maxW = is720 ? 1280 : 1920;
    const targetMaxRate = is720 ? '5M' : '8M';
    const targetBufSize = is720 ? '10M' : '16M';

    // Si la vidéo fait déjà la résolution demandée ou moins ET moins de 15 Mo, ne pas compresser
    if (dims.height <= maxH && dims.width <= maxW && sizeMb < 15) {
      onProgress?.(95, 'Protection de ta vie privée...');
      const cleanedSmall = await stripVideoMetadata(file);
      onProgress?.(100, 'Vidéo déjà optimisée.');
      return cleanedSmall;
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
    const onFfmpegProgress = ({ progress }: { progress: number }) => {
      // progress varie de 0.0 à 1.0
      const computed = Math.min(95, Math.max(10, Math.round(10 + progress * 85)));
      if (computed !== lastReportedPercent) {
        lastReportedPercent = computed;
        onProgress?.(computed, `Compression en cours... ${computed}%`);
      }
    };
    ffmpeg.on('progress', onFfmpegProgress);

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
      '-map_metadata', '-1',
      '-map_chapters', '-1',
      '-movflags', '+faststart',
      outputName
    ]);
    // On retire l'écouteur : sinon il s'accumule à chaque vidéo compressée
    try { ffmpeg.off('progress', onFfmpegProgress); } catch { /* sans gravité */ }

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
      onProgress?.(97, 'Protection de ta vie privée...');
      const cleanedOriginal = await stripVideoMetadata(file);
      onProgress?.(100, 'Vidéo déjà optimisée.');
      return cleanedOriginal;
    }

    onProgress?.(100, 'Compression terminée !');
    return compressedFile;
  } catch (err) {
    console.warn('[VideoCompression] Erreur lors de la compression, utilisation de la vidéo originale:', err);
    throw err;
  }
}

/**
 * Découpe une vidéo entre `startSec` et `endSec` (60 s maximum conservées).
 * 1) tentative SANS ré-encodage (instantanée, qualité d'origine, coupe à ±1 s près) ;
 * 2) si cela échoue ou si la durée obtenue dépasse la limite : ré-encodage précis (H.264, qualité conservée).
 */
export async function trimVideoFile(
  file: File,
  startSec: number,
  endSec: number,
  onProgress?: (percent: number, statusText: string) => void
): Promise<File> {
  const start = Math.max(0, Number(startSec) || 0);
  const length = Math.max(0.5, Math.min(60, (Number(endSec) || 0) - start));

  onProgress?.(2, 'Préparation de la découpe...');
  const ffmpeg = await loadFFmpeg((msg) => onProgress?.(3, msg));

  const stamp = Date.now();
  const ext = ((file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '')) || 'mp4';
  const inputName = `trim_in_${stamp}.${ext}`;
  const copyName = `trim_copy_${stamp}.mp4`;
  const encName = `trim_enc_${stamp}.mp4`;
  const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || 'video';

  const progressHandler = ({ progress }: { progress: number }) => {
    const p = Math.min(95, Math.max(8, Math.round(8 + progress * 87)));
    onProgress?.(p, 'Découpe en cours...');
  };
  ffmpeg.on('progress', progressHandler);

  const toFile = (data: unknown, suffix: string) =>
    new File([data as BlobPart], `${baseName}_${suffix}.mp4`, { type: 'video/mp4', lastModified: Date.now() });

  try {
    onProgress?.(5, 'Lecture du fichier...');
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    // 1) Sans ré-encodage
    let result: File | null = null;
    try {
      const code = await ffmpeg.exec([
        '-ss', start.toFixed(3),
        '-i', inputName,
        '-t', length.toFixed(3),
        '-c', 'copy',
        '-avoid_negative_ts', 'make_zero',
        '-map_metadata', '-1',
        '-map_chapters', '-1',
        '-movflags', '+faststart',
        copyName
      ]);
      if (code === 0) {
        const data: any = await ffmpeg.readFile(copyName);
        if (data && data.length > 1024) {
          const candidate = toFile(data, 'coupe');
          const dur = (await getVideoDimensions(candidate)).duration;
          // Valide seulement si la durée est lisible, dans la limite, et proche de la durée demandée.
          if (dur > 0 && dur <= 60.5 && dur <= length + 3) result = candidate;
        }
      }
    } catch (e) {
      console.warn('[VideoTrim] Coupe sans ré-encodage impossible, ré-encodage précis :', e);
    }

    // 2) Ré-encodage précis (repli)
    if (!result) {
      onProgress?.(10, 'Découpe précise en cours...');
      const code = await ffmpeg.exec([
        '-ss', start.toFixed(3),
        '-i', inputName,
        '-t', length.toFixed(3),
        '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2",
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '22',
        '-maxrate', '8M',
        '-bufsize', '16M',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '96k',
        '-map_metadata', '-1',
        '-map_chapters', '-1',
        '-movflags', '+faststart',
        encName
      ]);
      const data: any = code === 0 ? await ffmpeg.readFile(encName) : null;
      if (!data || data.length <= 1024) throw new Error('La découpe a échoué. Réessayez avec une autre vidéo.');
      result = toFile(data, 'coupe');
    }

    onProgress?.(100, 'Découpe terminée !');
    return result;
  } finally {
    try { ffmpeg.off('progress', progressHandler); } catch { /* sans gravité */ }
    for (const name of [inputName, copyName, encName]) {
      try { await ffmpeg.deleteFile(name); } catch { /* fichier absent : sans gravité */ }
    }
  }
}
