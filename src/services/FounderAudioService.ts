import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';

export type FounderAudioSourceType = 'url' | 'upload' | 'github';
export type FounderAudioLoopMode = 'all' | 'one' | 'none';

export interface FounderAudioTrack {
  id: string;
  title: string;
  artist?: string;
  rank: number;
  sourceType: FounderAudioSourceType;
  audioUrl: string;
  githubPath?: string;
  githubRepo?: string;
  localBlobId?: string;
  mimeType?: string;
  fileName?: string;
  durationSec?: number;
  hidden: boolean;
  createdAt: string;
}

export interface FounderAudioPlaylist {
  tracks: FounderAudioTrack[];
  playerVisible: boolean;
  loopMode: FounderAudioLoopMode;
  shuffle: boolean;
  volume: number;
  updatedAt: string;
}

export const FOUNDER_AUDIO_MODULE_ID = 'founder_audio_studio';
export const FOUNDER_AUDIO_LOCAL_CACHE_KEY = 'afrisos_founder_audio_playlist_v1';
export const FOUNDER_AUDIO_EVENT = 'afrisos:founder-audio-updated';

const IDB_NAME = 'afrisos_founder_audio_db';
const IDB_STORE = 'blobs';

export function createEmptyTrackSlot(rank: number): FounderAudioTrack {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return {
    id: `trk_${Date.now()}_${rank}_${randomPart}`,
    title: '',
    artist: '',
    rank,
    sourceType: 'url',
    audioUrl: '',
    hidden: false,
    createdAt: new Date().toISOString()
  };
}

export function createDefaultPlaylist(): FounderAudioPlaylist {
  return {
    tracks: [
      createEmptyTrackSlot(1),
      createEmptyTrackSlot(2),
      createEmptyTrackSlot(3)
    ],
    playerVisible: true,
    loopMode: 'all',
    shuffle: false,
    volume: 0.8,
    updatedAt: new Date().toISOString()
  };
}

export function isValidAudioUrl(raw: string): boolean {
  const value = (raw || '').trim();
  if (!value) return false;
  if (value.startsWith('/')) return true;
  if (value.startsWith('blob:')) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveGithubAudioUrl(rawPath: string, rawRepo?: string): string {
  const pathVal = (rawPath || '').trim();
  const repoVal = (rawRepo || '').trim();
  if (!pathVal) return '';

  // 1. Lien complet github.com/.../blob/... ou /raw/... -> conversion automatique en raw.githubusercontent.com
  const ghBlobMatch = pathVal.match(
    /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/([^/]+)\/(.+)$/i
  );
  if (ghBlobMatch) {
    const [, owner, repo, branch, filePath] = ghBlobMatch;
    const cleanFilePath = filePath.split('#')[0].replace(/[?&]raw=(?:1|true)$/i, '');
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${cleanFilePath}`;
  }

  // 2. Déjà une URL directe (raw.githubusercontent.com ou https://)
  if (/^https?:\/\//i.test(pathVal)) {
    return pathVal;
  }

  // 3. Syntaxe compacte github:owner/repo/branch/path
  if (/^github:/i.test(pathVal)) {
    const rest = pathVal.replace(/^github:/i, '').replace(/^\/+/, '');
    const parts = rest.split('/').filter(Boolean);
    if (parts.length >= 4) {
      const [owner, repo, branch, ...fileParts] = parts;
      return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${fileParts.join('/')}`;
    }
    if (parts.length === 3) {
      const [owner, repo, ...fileParts] = parts;
      return `https://raw.githubusercontent.com/${owner}/${repo}/main/${fileParts.join('/')}`;
    }
  }

  // 4. Si un dépôt GitHub est renseigné (ex: utilisateur/depot ou utilisateur/depot@branche)
  if (repoVal) {
    let cleanRepo = repoVal
      .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    let branch = 'main';
    if (cleanRepo.includes('@')) {
      const [rPart, bPart] = cleanRepo.split('@');
      cleanRepo = rPart.trim();
      if (bPart?.trim()) branch = bPart.trim();
    }
    const cleanFile = pathVal.replace(/^\.\//, '').replace(/^\/+/, '');
    if (cleanRepo.includes('/') && cleanFile) {
      return `https://raw.githubusercontent.com/${cleanRepo}/${branch}/${cleanFile}`;
    }
  }

  // 5. Chemin relatif dans le projet GitHub (ex: public/audio/son.mp3 ou audio/son.mp3 -> /audio/son.mp3)
  let cleanLocal = pathVal.replace(/^\.\//, '').replace(/^\/+/, '');
  if (cleanLocal.startsWith('public/')) {
    cleanLocal = cleanLocal.slice('public/'.length);
  }
  return cleanLocal ? `/${cleanLocal}` : '';
}

export function normalizePlaylist(raw: unknown): FounderAudioPlaylist {
  if (!raw || typeof raw !== 'object') {
    return createDefaultPlaylist();
  }
  const obj = raw as Partial<FounderAudioPlaylist>;
  const rawTracks: unknown[] = Array.isArray(obj.tracks) ? obj.tracks : [];
  const cleanedTracks: FounderAudioTrack[] = rawTracks
    .filter((t): t is Partial<FounderAudioTrack> => Boolean(t && typeof t === 'object'))
    .map((t, idx) => {
      const githubPath = typeof t.githubPath === 'string' ? t.githubPath.trim().slice(0, 1000) : undefined;
      const githubRepo = typeof t.githubRepo === 'string' ? t.githubRepo.trim().slice(0, 200) : undefined;
      const sourceType: FounderAudioSourceType =
        t.sourceType === 'upload' || t.sourceType === 'github' || t.sourceType === 'url'
          ? t.sourceType
          : githubPath
          ? 'github'
          : t.localBlobId
          ? 'upload'
          : 'url';
      const rawUrl = typeof t.audioUrl === 'string' ? t.audioUrl.trim().slice(0, 2000) : '';
      const resolvedUrl =
        sourceType === 'github' && githubPath
          ? resolveGithubAudioUrl(githubPath, githubRepo) || rawUrl
          : rawUrl;
      return {
        id: typeof t.id === 'string' && t.id.trim() ? t.id : `trk_${idx + 1}`,
        title: typeof t.title === 'string' ? t.title.slice(0, 120) : '',
        artist: typeof t.artist === 'string' ? t.artist.slice(0, 100) : '',
        rank: Number.isFinite(Number(t.rank)) && Number(t.rank) >= 1 ? Math.floor(Number(t.rank)) : idx + 1,
        sourceType,
        audioUrl: resolvedUrl,
        githubPath,
        githubRepo,
        localBlobId: typeof t.localBlobId === 'string' ? t.localBlobId : undefined,
        mimeType: typeof t.mimeType === 'string' ? t.mimeType : undefined,
        fileName: typeof t.fileName === 'string' ? t.fileName.slice(0, 180) : undefined,
        durationSec: Number.isFinite(Number(t.durationSec)) ? Math.max(0, Number(t.durationSec)) : undefined,
        hidden: Boolean(t.hidden),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString()
      };
    });

  while (cleanedTracks.length < 3) {
    cleanedTracks.push(createEmptyTrackSlot(cleanedTracks.length + 1));
  }

  return {
    tracks: sortTracksByRank(cleanedTracks),
    playerVisible: obj.playerVisible !== false,
    loopMode: obj.loopMode === 'one' || obj.loopMode === 'none' || obj.loopMode === 'all' ? obj.loopMode : 'all',
    shuffle: Boolean(obj.shuffle),
    volume:
      typeof obj.volume === 'number' && Number.isFinite(obj.volume)
        ? Math.min(1, Math.max(0, obj.volume))
        : 0.8,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString()
  };
}

export function sortTracksByRank(tracks: FounderAudioTrack[]): FounderAudioTrack[] {
  return [...tracks].sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function getTrackResolvedUrl(track: FounderAudioTrack): string {
  if (track.sourceType === 'github' && track.githubPath) {
    const gh = resolveGithubAudioUrl(track.githubPath, track.githubRepo);
    if (gh) return gh;
  }
  return track.audioUrl || '';
}

export function getPlayableTracks(playlist: FounderAudioPlaylist): FounderAudioTrack[] {
  return sortTracksByRank(playlist.tracks).filter((t) => {
    if (t.hidden) return false;
    const url = getTrackResolvedUrl(t);
    return (Boolean(url) && isValidAudioUrl(url)) || Boolean(t.localBlobId);
  });
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// --- Stockage IndexedDB local (fallback sûr pour fichiers téléversés ou enregistrements micro) ---
function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(IDB_STORE)) {
        database.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur ouverture IndexedDB'));
  });
}

export async function saveLocalAudioBlob(blobId: string, blob: Blob, mimeType?: string): Promise<void> {
  const cleanMime = (mimeType || blob.type || 'audio/mpeg').split(';')[0].trim().toLowerCase();
  const normalizedBlob =
    blob.type && blob.type.toLowerCase().startsWith('audio/')
      ? blob
      : new Blob([blob], { type: cleanMime });
  const database = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(normalizedBlob, blobId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erreur écriture audio local'));
  });
}

const blobUrlCache = new Map<string, string>();

export function invalidateLocalAudioBlobUrl(blobId: string): void {
  const existing = blobUrlCache.get(blobId);
  if (existing) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // ignore
    }
    blobUrlCache.delete(blobId);
  }
}

export async function getLocalAudioBlobUrl(blobId: string, mimeTypeHint?: string): Promise<string | null> {
  if (blobUrlCache.has(blobId)) {
    return blobUrlCache.get(blobId)!;
  }
  try {
    const database = await openAudioDb();
    const raw: Blob | ArrayBuffer | undefined = await new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(blobId);
      req.onsuccess = () => resolve(req.result as Blob | ArrayBuffer | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!raw) return null;
    const cleanHint = (mimeTypeHint || 'audio/mpeg').split(';')[0].trim().toLowerCase();
    let blob: Blob;
    if (raw instanceof Blob) {
      blob = raw.type && raw.type.toLowerCase().startsWith('audio/')
        ? raw
        : new Blob([raw], { type: cleanHint });
    } else {
      blob = new Blob([raw], { type: cleanHint });
    }
    const url = URL.createObjectURL(blob);
    blobUrlCache.set(blobId, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteLocalAudioBlob(blobId: string): Promise<void> {
  invalidateLocalAudioBlobUrl(blobId);
  try {
    const database = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(blobId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

// --- Upload sécurisé vers R2 (réservé Fondateur), avec repli local IndexedDB si R2 non disponible ---
export async function uploadFounderAudioAsset(
  fileOrBlob: File | Blob,
  fileName: string,
  mimeType: string
): Promise<{ audioUrl: string; localBlobId?: string; storage: 'r2' | 'local'; fileName: string; mimeType: string }> {
  const safeName = fileName || `piste-${Date.now()}.mp3`;
  const inferredMimeFromExt = (() => {
    const lower = safeName.toLowerCase();
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.m4a')) return 'audio/mp4';
    if (lower.endsWith('.aac')) return 'audio/aac';
    if (lower.endsWith('.flac')) return 'audio/flac';
    if (lower.endsWith('.webm')) return 'audio/webm';
    return 'audio/mpeg';
  })();
  const rawMime = (mimeType || fileOrBlob.type || inferredMimeFromExt).split(';')[0].trim().toLowerCase();
  const cleanMime = rawMime.startsWith('audio/') ? rawMime : inferredMimeFromExt;

  // Toujours sauvegarder une copie locale IndexedDB pour une lecture immédiate garantie
  const localBlobId = `fa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Tenter le téléversement serveur R2 authentifié (Fondateur uniquement)
  try {
    const currentUser = auth?.currentUser;
    const token = currentUser ? await currentUser.getIdToken() : null;
    if (token) {
      const presignRes = await fetch('/api/storage/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          fileName: safeName,
          contentType: cleanMime,
          folder: 'founder/audio',
          fileSize: fileOrBlob.size
        })
      });
      if (presignRes.ok) {
        const data = await presignRes.json();
        const uploadUrl: string | undefined = data?.uploadUrl;
        const publicUrl: string | undefined = data?.publicUrl;
        if (uploadUrl && publicUrl) {
          const putRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': cleanMime },
            body: fileOrBlob
          });
          if (putRes.ok) {
            return {
              audioUrl: publicUrl,
              storage: 'r2',
              fileName: safeName,
              mimeType: cleanMime
            };
          }
        }
      }
    }
  } catch {
    // Repli propre vers stockage local IndexedDB
  }

  await saveLocalAudioBlob(localBlobId, fileOrBlob, cleanMime);
  // Pré-chauffer immédiatement l'URL blob en mémoire pour une lecture instantanée au premier clic
  try {
    const typedBlob =
      fileOrBlob.type && fileOrBlob.type.toLowerCase().startsWith('audio/')
        ? fileOrBlob
        : new Blob([fileOrBlob], { type: cleanMime });
    const immediateUrl = URL.createObjectURL(typedBlob);
    blobUrlCache.set(localBlobId, immediateUrl);
  } catch {
    // ignore
  }
  return {
    audioUrl: '',
    localBlobId,
    storage: 'local',
    fileName: safeName,
    mimeType: cleanMime
  };
}

// --- Synchronisation Playlist (Firestore Fondateur-only + cache local immédiat) ---
export function readCachedFounderPlaylist(): FounderAudioPlaylist {
  if (typeof window === 'undefined') return createDefaultPlaylist();
  try {
    const raw = window.localStorage.getItem(FOUNDER_AUDIO_LOCAL_CACHE_KEY);
    if (!raw) return createDefaultPlaylist();
    return normalizePlaylist(JSON.parse(raw));
  } catch {
    return createDefaultPlaylist();
  }
}

export function writeCachedFounderPlaylist(playlist: FounderAudioPlaylist): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FOUNDER_AUDIO_LOCAL_CACHE_KEY, JSON.stringify(playlist));
    window.dispatchEvent(new CustomEvent(FOUNDER_AUDIO_EVENT, { detail: playlist }));
  } catch {
    // ignore storage errors
  }
}

export const FounderAudioService = {
  subscribe(onUpdate: (playlist: FounderAudioPlaylist) => void): () => void {
    onUpdate(readCachedFounderPlaylist());

    const handleLocalEvent = (e: Event) => {
      const ce = e as CustomEvent<FounderAudioPlaylist>;
      if (ce.detail) {
        onUpdate(normalizePlaylist(ce.detail));
      }
    };
    window.addEventListener(FOUNDER_AUDIO_EVENT, handleLocalEvent);

    let unsubFirestore = () => {};
    if (isFirebaseConfigured && db) {
      try {
        const ref = doc(db, 'founderAudio', 'playlist');
        unsubFirestore = onSnapshot(
          ref,
          (snap) => {
            if (snap.exists()) {
              const normalized = normalizePlaylist(snap.data());
              try {
                window.localStorage.setItem(FOUNDER_AUDIO_LOCAL_CACHE_KEY, JSON.stringify(normalized));
              } catch {
                // ignore
              }
              onUpdate(normalized);
            }
          },
          () => {
            // Lecture silencieuse : conserve le cache local si hors connexion
          }
        );
      } catch {
        // ignore
      }
    }

    return () => {
      window.removeEventListener(FOUNDER_AUDIO_EVENT, handleLocalEvent);
      unsubFirestore();
    };
  },

  async savePlaylist(playlist: FounderAudioPlaylist): Promise<{ success: boolean; syncedCloud: boolean; error?: string }> {
    const normalized: FounderAudioPlaylist = {
      ...normalizePlaylist(playlist),
      updatedAt: new Date().toISOString()
    };
    writeCachedFounderPlaylist(normalized);

    if (!isFirebaseConfigured || !db) {
      return { success: true, syncedCloud: false };
    }
    try {
      const ref = doc(db, 'founderAudio', 'playlist');
      // Retirer les undefined pour Firestore
      const sanitizedTracks = normalized.tracks.map((t) => {
        const obj: Record<string, unknown> = {
          id: t.id,
          title: t.title,
          artist: t.artist || '',
          rank: t.rank,
          sourceType: t.sourceType,
          audioUrl: t.audioUrl || '',
          hidden: Boolean(t.hidden),
          createdAt: t.createdAt
        };
        if (t.githubPath) obj.githubPath = t.githubPath;
        if (t.githubRepo) obj.githubRepo = t.githubRepo;
        if (t.localBlobId) obj.localBlobId = t.localBlobId;
        if (t.mimeType) obj.mimeType = t.mimeType;
        if (t.fileName) obj.fileName = t.fileName;
        if (typeof t.durationSec === 'number') obj.durationSec = t.durationSec;
        return obj;
      });
      await setDoc(ref, {
        tracks: sanitizedTracks,
        playerVisible: normalized.playerVisible,
        loopMode: normalized.loopMode,
        shuffle: normalized.shuffle,
        volume: normalized.volume,
        updatedAt: normalized.updatedAt
      });
      return { success: true, syncedCloud: true };
    } catch (err: any) {
      return {
        success: true,
        syncedCloud: false,
        error: err?.message || 'Enregistré localement (synchronisation serveur indisponible).'
      };
    }
  }
};
