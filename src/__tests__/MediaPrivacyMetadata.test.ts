import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const video = readFileSync(resolve(__dirname, '../utils/videoCompression.ts'), 'utf-8');
const media = readFileSync(resolve(__dirname, '../services/MediaUploadService.ts'), 'utf-8');

describe('Vie privée des médias : aucune position GPS envoyée', () => {
  it('toutes les commandes ffmpeg retirent les métadonnées', () => {
    const execs = video.split('ffmpeg.exec([').length - 1;
    const stripped = video.split("'-map_metadata', '-1'").length - 1;
    expect(execs).toBeGreaterThanOrEqual(4);
    expect(stripped).toBeGreaterThanOrEqual(execs);
  });
  it('une vidéo non recompressée est quand même nettoyée', () => {
    expect(video).toContain('stripVideoMetadata(file)');
    expect(video).not.toMatch(/Vidéo déjà optimisée\.'\);\s*return file;/);
  });
  it("une photo n'est plus envoyée telle quelle si le redessin échoue", () => {
    expect(media).toContain('stripJpegMetadata');
    expect(media).not.toContain('Échec compression photo, utilisation du fichier original');
  });
});
