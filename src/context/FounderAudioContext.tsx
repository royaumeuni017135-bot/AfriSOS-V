import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  FounderAudioPlaylist,
  FounderAudioTrack,
  FounderAudioLoopMode,
  FounderAudioService,
  createDefaultPlaylist,
  getPlayableTracks,
  getLocalAudioBlobUrl,
  invalidateLocalAudioBlobUrl,
  isValidAudioUrl,
  resolveGithubAudioUrl,
  getTrackResolvedUrl
} from '../services/FounderAudioService';

interface FounderAudioContextValue {
  enabled: boolean;
  playlist: FounderAudioPlaylist;
  playableTracks: FounderAudioTrack[];
  currentTrack: FounderAudioTrack | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  audioError: string | null;
  playTrack: (trackId: string, trackOverride?: FounderAudioTrack) => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => void;
  stop: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  setLoopMode: (mode: FounderAudioLoopMode) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  savePlaylist: (next: FounderAudioPlaylist) => Promise<{ success: boolean; syncedCloud: boolean; error?: string }>;
}

const FounderAudioContext = createContext<FounderAudioContextValue | null>(null);

export const useFounderAudio = (): FounderAudioContextValue | null => useContext(FounderAudioContext);

/**
 * Garantit qu'un lecteur audio Fondateur existe même quand le Tableau de bord Fondateur
 * est monté en dehors du wrapper principal (route autonome / adresse Fondateur dédiée).
 * S'il existe déjà un fournisseur parent, on le réutilise pour ne pas couper la lecture.
 */
export const EnsureFounderAudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const existing = useContext(FounderAudioContext);
  if (existing) {
    return <>{children}</>;
  }
  return <FounderAudioProvider isSuperFounder={true}>{children}</FounderAudioProvider>;
};

export const FounderAudioProvider: React.FC<{
  isSuperFounder: boolean;
  children: React.ReactNode;
}> = ({ isSuperFounder, children }) => {
  // Aucun abonnement, aucun lecteur audio, aucune donnée chargée pour les non-fondateurs
  const [playlist, setPlaylist] = useState<FounderAudioPlaylist>(() => createDefaultPlaylist());
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedSrcRef = useRef<string>('');
  const playlistRef = useRef<FounderAudioPlaylist>(playlist);
  playlistRef.current = playlist;

  useEffect(() => {
    if (!isSuperFounder) return;
    const unsub = FounderAudioService.subscribe((next) => {
      setPlaylist(next);
      setVolumeState((prev) => (Number.isFinite(next.volume) ? next.volume : prev));
    });
    return () => unsub();
  }, [isSuperFounder]);

  const playableTracks = useMemo(() => getPlayableTracks(playlist), [playlist]);

  const currentTrack = useMemo(() => {
    if (!currentTrackId) return playableTracks[0] || null;
    return playableTracks.find((t) => t.id === currentTrackId) || playableTracks[0] || null;
  }, [currentTrackId, playableTracks]);

  const resolveSrc = useCallback(async (track: FounderAudioTrack, forceFreshBlob = false): Promise<string | null> => {
    if (track.sourceType === 'github' && track.githubPath) {
      const ghUrl = resolveGithubAudioUrl(track.githubPath, track.githubRepo);
      if (ghUrl && isValidAudioUrl(ghUrl)) {
        return ghUrl;
      }
    }
    if (track.audioUrl && isValidAudioUrl(track.audioUrl)) {
      return track.audioUrl;
    }
    if (track.localBlobId) {
      if (forceFreshBlob) {
        invalidateLocalAudioBlobUrl(track.localBlobId);
      }
      return getLocalAudioBlobUrl(track.localBlobId, track.mimeType);
    }
    return null;
  }, []);

  const loadAndPlay = useCallback(
    async (track: FounderAudioTrack, retryFreshBlob = false) => {
      const audio = audioRef.current;
      if (!audio) return;
      setAudioError(null);
      const src = await resolveSrc(track, retryFreshBlob);
      if (!src) {
        setAudioError(`Source audio introuvable pour « ${track.title || track.fileName || 'Sans titre'} ». Re-téléverse le fichier.`);
        setIsPlaying(false);
        return;
      }
      setCurrentTrackId(track.id);
      if (loadedSrcRef.current !== src) {
        loadedSrcRef.current = src;
        audio.src = src;
        audio.currentTime = 0;
        setCurrentTime(0);
        setDuration(0);
        audio.load();
      }
      audio.volume = isMuted ? 0 : volume;
      try {
        await audio.play();
        setIsPlaying(true);
        setAudioError(null);
      } catch (err: any) {
        if (!retryFreshBlob && track.localBlobId && !track.audioUrl) {
          loadedSrcRef.current = '';
          return loadAndPlay(track, true);
        }
        const msg =
          err?.name === 'NotAllowedError'
            ? 'Appuie encore une fois sur Lecture pour autoriser le son.'
            : 'Lecture impossible (format ou fichier bloqué par le navigateur).';
        setAudioError(msg);
        setIsPlaying(false);
      }
    },
    [isMuted, resolveSrc, volume]
  );

  const playTrack = useCallback(
    async (trackId: string, trackOverride?: FounderAudioTrack) => {
      const overrideResolvedUrl = trackOverride ? getTrackResolvedUrl(trackOverride) : '';
      if (
        trackOverride &&
        ((overrideResolvedUrl && isValidAudioUrl(overrideResolvedUrl)) || Boolean(trackOverride.localBlobId))
      ) {
        await loadAndPlay(trackOverride);
        return;
      }
      const tracks = getPlayableTracks(playlistRef.current);
      const found = tracks.find((t) => t.id === trackId);
      if (!found) {
        setAudioError('Piste introuvable ou vide. Ajoute un lien, un chemin GitHub ou téléverse un fichier.');
        return;
      }
      await loadAndPlay(found);
    },
    [loadAndPlay]
  );

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio) audio.pause();
    setIsPlaying(false);
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setCurrentTime(0);
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    const tracks = getPlayableTracks(playlistRef.current);
    if (tracks.length === 0) {
      setAudioError('Aucune piste jouable pour le moment.');
      return;
    }
    const target = tracks.find((t) => t.id === currentTrackId) || tracks[0];
    if (loadedSrcRef.current && currentTrackId === target.id && audio.paused && audio.currentTime > 0) {
      try {
        await audio.play();
        setIsPlaying(true);
        setAudioError(null);
        return;
      } catch {
        // Recharger la source
        loadedSrcRef.current = '';
      }
    }
    await loadAndPlay(target);
  }, [currentTrackId, isPlaying, loadAndPlay]);

  const nextTrack = useCallback(async () => {
    const tracks = getPlayableTracks(playlistRef.current);
    if (tracks.length === 0) return;
    if (playlistRef.current.shuffle && tracks.length > 1) {
      const others = tracks.filter((t) => t.id !== currentTrackId);
      const pick = others[Math.floor(Math.random() * others.length)] || tracks[0];
      await loadAndPlay(pick);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % tracks.length;
    await loadAndPlay(tracks[nextIdx]);
  }, [currentTrackId, loadAndPlay]);

  const prevTrack = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const tracks = getPlayableTracks(playlistRef.current);
    if (tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? tracks.length - 1 : idx - 1;
    await loadAndPlay(tracks[prevIdx]);
  }, [currentTrackId, loadAndPlay]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(audio.duration || seconds, seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0 && isMuted) setIsMuted(false);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.volume = next ? 0 : volume;
      }
      return next;
    });
  }, [volume]);

  const savePlaylist = useCallback(async (next: FounderAudioPlaylist) => {
    setPlaylist(next);
    return FounderAudioService.savePlaylist(next);
  }, []);

  const setLoopMode = useCallback(
    async (mode: FounderAudioLoopMode) => {
      await savePlaylist({ ...playlistRef.current, loopMode: mode });
    },
    [savePlaylist]
  );

  const toggleShuffle = useCallback(async () => {
    await savePlaylist({ ...playlistRef.current, shuffle: !playlistRef.current.shuffle });
  }, [savePlaylist]);

  useEffect(() => {
    if (!isSuperFounder) return;
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onLoaded = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      setAudioError('Erreur de chargement audio. Vérifie le lien ou le fichier.');
    };
    const onEnded = () => {
      const pl = playlistRef.current;
      const tracks = getPlayableTracks(pl);
      if (tracks.length === 0) {
        setIsPlaying(false);
        return;
      }
      if (pl.loopMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
        return;
      }
      const idx = tracks.findIndex((t) => t.id === currentTrackId);
      if (pl.loopMode === 'none' && !pl.shuffle && idx === tracks.length - 1) {
        setIsPlaying(false);
        return;
      }
      nextTrack();
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('durationchange', onLoaded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('durationchange', onLoaded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
    };
  }, [currentTrackId, isSuperFounder, nextTrack]);

  const contextValue = useMemo<FounderAudioContextValue | null>(
    () =>
      isSuperFounder
        ? {
            enabled: true,
            playlist,
            playableTracks,
            currentTrack,
            currentTrackId,
            isPlaying,
            currentTime,
            duration,
            volume,
            isMuted,
            audioError,
            playTrack,
            togglePlay,
            pause,
            stop,
            nextTrack,
            prevTrack,
            seek,
            setVolume,
            toggleMute,
            setLoopMode,
            toggleShuffle,
            savePlaylist
          }
        : null,
    [
      isSuperFounder,
      playlist,
      playableTracks,
      currentTrack,
      currentTrackId,
      isPlaying,
      currentTime,
      duration,
      volume,
      isMuted,
      audioError,
      playTrack,
      togglePlay,
      pause,
      stop,
      nextTrack,
      prevTrack,
      seek,
      setVolume,
      toggleMute,
      setLoopMode,
      toggleShuffle,
      savePlaylist
    ]
  );

  return (
    <FounderAudioContext.Provider value={contextValue}>
      {isSuperFounder && <audio ref={audioRef} preload="metadata" className="hidden" />}
      {children}
    </FounderAudioContext.Provider>
  );
};
