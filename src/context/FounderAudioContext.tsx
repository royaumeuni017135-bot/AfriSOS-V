import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  FounderAudioPlaylist,
  FounderAudioTrack,
  FounderAudioLoopMode,
  FounderAudioService,
  createDefaultPlaylist,
  getPlayableTracks,
  getLocalAudioBlobUrl,
  isValidAudioUrl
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
  playTrack: (trackId: string) => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => void;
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

  const resolveSrc = useCallback(async (track: FounderAudioTrack): Promise<string | null> => {
    if (track.audioUrl && isValidAudioUrl(track.audioUrl)) {
      return track.audioUrl;
    }
    if (track.localBlobId) {
      return getLocalAudioBlobUrl(track.localBlobId);
    }
    return null;
  }, []);

  const loadAndPlay = useCallback(
    async (track: FounderAudioTrack) => {
      const audio = audioRef.current;
      if (!audio) return;
      setAudioError(null);
      const src = await resolveSrc(track);
      if (!src) {
        setAudioError(`Source audio introuvable pour « ${track.title || 'Sans titre'} ».`);
        setIsPlaying(false);
        return;
      }
      setCurrentTrackId(track.id);
      if (audio.src !== src) {
        audio.src = src;
        audio.load();
      }
      audio.volume = isMuted ? 0 : volume;
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setAudioError('Lecture impossible (format ou lien bloqué par le navigateur).');
        setIsPlaying(false);
      }
    },
    [isMuted, resolveSrc, volume]
  );

  const playTrack = useCallback(
    async (trackId: string) => {
      const tracks = getPlayableTracks(playlistRef.current);
      const found = tracks.find((t) => t.id === trackId);
      if (!found) return;
      await loadAndPlay(found);
    },
    [loadAndPlay]
  );

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio) audio.pause();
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
    if (audio.src && currentTrackId === target.id && audio.paused && audio.currentTime > 0) {
      try {
        await audio.play();
        setIsPlaying(true);
        setAudioError(null);
        return;
      } catch {
        // Recharger la source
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

  if (!isSuperFounder) {
    return <>{children}</>;
  }

  return (
    <FounderAudioContext.Provider
      value={{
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
        nextTrack,
        prevTrack,
        seek,
        setVolume,
        toggleMute,
        setLoopMode,
        toggleShuffle,
        savePlaylist
      }}
    >
      <audio ref={audioRef} preload="metadata" className="hidden" />
      {children}
    </FounderAudioContext.Provider>
  );
};
