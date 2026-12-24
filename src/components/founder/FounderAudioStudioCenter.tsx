import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Power,
  Link2,
  Upload,
  Mic,
  Square,
  ArrowUp,
  ArrowDown,
  Save,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Rocket
} from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useFounderAudio } from '../../context/FounderAudioContext';
import {
  FOUNDER_AUDIO_MODULE_ID,
  FounderAudioPlaylist,
  FounderAudioSourceType,
  FounderAudioTrack,
  createEmptyTrackSlot,
  sortTracksByRank,
  formatAudioTime,
  uploadFounderAudioAsset,
  deleteLocalAudioBlob,
  isValidAudioUrl
} from '../../services/FounderAudioService';

interface FounderAudioStudioCenterProps {
  onNotify?: (msg: string) => void;
  onOpenDeployment?: () => void;
}

export const FounderAudioStudioCenter: React.FC<FounderAudioStudioCenterProps> = ({
  onNotify,
  onOpenDeployment
}) => {
  const { modules, getModuleStatus, updateModule } = useModuleRegistry();
  const audioCtx = useFounderAudio();

  const moduleCfg = modules?.[FOUNDER_AUDIO_MODULE_ID];
  const moduleStatus = getModuleStatus ? getModuleStatus(FOUNDER_AUDIO_MODULE_ID) : 'ACTIVE';
  const isModuleActive = moduleStatus === 'ACTIVE';
  const isModuleHidden = moduleStatus === 'HIDDEN';

  const [draft, setDraft] = useState<FounderAudioPlaylist>(() =>
    audioCtx?.playlist || {
      tracks: [createEmptyTrackSlot(1), createEmptyTrackSlot(2), createEmptyTrackSlot(3)],
      playerVisible: true,
      loopMode: 'all',
      shuffle: false,
      volume: 0.8,
      updatedAt: new Date().toISOString()
    }
  );
  const [saving, setSaving] = useState(false);
  const [togglingModule, setTogglingModule] = useState(false);
  const [uploadingTrackId, setUploadingTrackId] = useState<string | null>(null);
  const [recordingTrackId, setRecordingTrackId] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const draftRef = useRef<FounderAudioPlaylist>(draft);
  draftRef.current = draft;

  // Sync initial / external playlist updates into draft
  useEffect(() => {
    if (audioCtx?.playlist) {
      setDraft((prev) => (prev.updatedAt === audioCtx.playlist.updatedAt ? prev : audioCtx.playlist));
    }
  }, [audioCtx?.playlist]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const notify = (text: string, type: 'ok' | 'warn' = 'ok') => {
    setFeedback({ type, text });
    onNotify?.(text);
  };

  // --- Contrôles rapides synchronisés avec le Centre de Déploiement ---
  const handleToggleModuleHide = async () => {
    setTogglingModule(true);
    try {
      const nextStatus = isModuleHidden ? 'ACTIVE' : 'HIDDEN';
      const res = await updateModule(FOUNDER_AUDIO_MODULE_ID, {
        status: nextStatus,
        isCitizenVisible: false
      });
      if (audioCtx) {
        await audioCtx.savePlaylist({
          ...draft,
          playerVisible: nextStatus === 'ACTIVE'
        });
      }
      if (res?.success !== false) {
        notify(
          nextStatus === 'HIDDEN'
            ? 'Piste audio masquée (synchronisé avec le Centre de Déploiement).'
            : 'Piste audio affichée pour le Fondateur (synchronisé avec le Centre de Déploiement).'
        );
      } else {
        notify(res?.error || 'Impossible de mettre à jour le module.', 'warn');
      }
    } finally {
      setTogglingModule(false);
    }
  };

  const handleToggleModulePower = async () => {
    setTogglingModule(true);
    try {
      const nextStatus = isModuleActive ? 'INACTIVE' : 'ACTIVE';
      const res = await updateModule(FOUNDER_AUDIO_MODULE_ID, {
        status: nextStatus,
        isCitizenVisible: false
      });
      if (nextStatus === 'INACTIVE' && audioCtx?.isPlaying) {
        audioCtx.pause();
      }
      if (res?.success !== false) {
        notify(
          nextStatus === 'ACTIVE'
            ? 'Module Piste Audio activé (synchronisé avec le Centre de Déploiement).'
            : 'Module Piste Audio désactivé (synchronisé avec le Centre de Déploiement).'
        );
      } else {
        notify(res?.error || 'Impossible de modifier l’état du module.', 'warn');
      }
    } finally {
      setTogglingModule(false);
    }
  };

  // --- Gestion des conteneurs de musiques ---
  const updateTrack = (trackId: string, partial: Partial<FounderAudioTrack>) => {
    setDraft((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, ...partial } : t))
    }));
  };

  const handleAddTrack = () => {
    setDraft((prev) => {
      const maxRank = prev.tracks.reduce((m, t) => Math.max(m, t.rank), 0);
      return {
        ...prev,
        tracks: [...prev.tracks, createEmptyTrackSlot(maxRank + 1)]
      };
    });
  };

  const handleRemoveTrack = async (track: FounderAudioTrack) => {
    if (track.localBlobId) {
      await deleteLocalAudioBlob(track.localBlobId);
    }
    setDraft((prev) => {
      const remaining = prev.tracks.filter((t) => t.id !== track.id);
      const nextTracks = remaining.map((t, idx) => ({ ...t, rank: idx + 1 }));
      while (nextTracks.length < 3) {
        nextTracks.push(createEmptyTrackSlot(nextTracks.length + 1));
      }
      return { ...prev, tracks: nextTracks };
    });
  };

  const handleMoveRank = (trackId: string, delta: -1 | 1) => {
    setDraft((prev) => {
      const sorted = sortTracksByRank(prev.tracks);
      const idx = sorted.findIndex((t) => t.id === trackId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const copy = [...sorted];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return {
        ...prev,
        tracks: copy.map((t, i) => ({ ...t, rank: i + 1 }))
      };
    });
  };

  const handleSetRank = (trackId: string, newRank: number) => {
    const safeRank = Math.max(1, Math.floor(newRank || 1));
    setDraft((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, rank: safeRank } : t))
    }));
  };

  const handleUploadFile = async (trackId: string, file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name)) {
      notify('Sélectionne un fichier audio valide (MP3, WAV, OGG, M4A, AAC, FLAC, WebM).', 'warn');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      notify('Fichier trop lourd (maximum 25 Mo).', 'warn');
      return;
    }
    setUploadingTrackId(trackId);
    try {
      const uploaded = await uploadFounderAudioAsset(file, file.name, file.type || 'audio/mpeg');
      const currentDraft = draftRef.current;
      const nextTracks = currentDraft.tracks.map((t) =>
        t.id === trackId
          ? {
              ...t,
              sourceType: 'upload' as FounderAudioSourceType,
              audioUrl: uploaded.audioUrl,
              localBlobId: uploaded.localBlobId,
              fileName: uploaded.fileName,
              mimeType: uploaded.mimeType,
              title: t.title || file.name.replace(/\.[^.]+$/, '')
            }
          : t
      );
      const updatedPlaylist: FounderAudioPlaylist = {
        ...currentDraft,
        tracks: nextTracks,
        updatedAt: new Date().toISOString()
      };
      draftRef.current = updatedPlaylist;
      setDraft(updatedPlaylist);
      if (audioCtx) {
        await audioCtx.savePlaylist(updatedPlaylist);
      }
      notify(
        uploaded.storage === 'r2'
          ? 'Fichier audio téléversé et prêt à écouter !'
          : 'Audio chargé et prêt à écouter sur cet appareil !'
      );
    } catch {
      notify('Impossible de charger ce fichier audio.', 'warn');
    } finally {
      setUploadingTrackId(null);
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const startRecording = async (trackId: string) => {
    if (recordingTrackId) {
      stopRecording();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify("L'enregistrement micro n'est pas disponible sur ce navigateur.", 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorderRef.current = recorder;
      setRecordSeconds(0);
      setRecordingTrackId(trackId);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordingTrackId(null);
        if (blob.size === 0) return;
        setUploadingTrackId(trackId);
        try {
          const fileName = `enregistrement-${Date.now()}.webm`;
          const saved = await uploadFounderAudioAsset(blob, fileName, blob.type || 'audio/webm');
          const currentDraft = draftRef.current;
          const nextTracks = currentDraft.tracks.map((t) =>
            t.id === trackId
              ? {
                  ...t,
                  sourceType: 'recording' as FounderAudioSourceType,
                  audioUrl: saved.audioUrl,
                  localBlobId: saved.localBlobId,
                  fileName: saved.fileName,
                  mimeType: saved.mimeType,
                  durationSec: recordSeconds,
                  title: t.title || `Enregistrement #${t.rank}`
                }
              : t
          );
          const updatedPlaylist: FounderAudioPlaylist = {
            ...currentDraft,
            tracks: nextTracks,
            updatedAt: new Date().toISOString()
          };
          draftRef.current = updatedPlaylist;
          setDraft(updatedPlaylist);
          if (audioCtx) {
            await audioCtx.savePlaylist(updatedPlaylist);
          }
          notify('Enregistrement ajouté et prêt à écouter !');
        } finally {
          setUploadingTrackId(null);
        }
      };

      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      notify('Autorisation micro refusée ou micro introuvable.', 'warn');
      setRecordingTrackId(null);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const sorted = sortTracksByRank(draft.tracks);
      const next: FounderAudioPlaylist = {
        ...draft,
        tracks: sorted,
        updatedAt: new Date().toISOString()
      };
      setDraft(next);
      const res = audioCtx
        ? await audioCtx.savePlaylist(next)
        : { success: false, syncedCloud: false, error: 'Lecteur indisponible' };
      if (res.syncedCloud) {
        notify('Playlist enregistrée et synchronisée !');
      } else if (res.success) {
        notify('Playlist enregistrée sur cet appareil (synchro serveur indisponible).', 'warn');
      } else {
        notify(res.error || 'Échec de l’enregistrement.', 'warn');
      }
    } finally {
      setSaving(false);
    }
  };

  const sortedTracks = sortTracksByRank(draft.tracks);
  const playableTracks = sortedTracks.filter(
    (t) => !t.hidden && (Boolean(t.audioUrl && isValidAudioUrl(t.audioUrl)) || Boolean(t.localBlobId))
  );
  const activeTrack = audioCtx?.currentTrack;

  return (
    <div className="space-y-5 max-w-4xl mx-auto" data-testid="founder-audio-studio">
      {/* En-tête + boutons rapides Masquer / Démasquer & Activer / Désactiver synchronisés avec le Centre de Déploiement */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0D0F14] light:bg-white border border-[#D4AF37]/30 shadow-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Music className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="text-lg font-black text-white light:text-[#171513]">Piste Audio & Musique (Fondateur)</h2>
            </div>
            <p className="text-xs text-gray-400 light:text-[#6B6661]">
              Strictement réservé au Fondateur. Synchronisé avec le Centre de Déploiement ({moduleCfg?.id || FOUNDER_AUDIO_MODULE_ID}) et le mini-lecteur de l&apos;application.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
              isModuleActive
                ? 'bg-emerald-500/15 text-emerald-300 light:text-[#0F5132] border-emerald-400/40'
                : isModuleHidden
                ? 'bg-amber-500/15 text-amber-200 light:text-[#6B4E00] border-amber-400/40'
                : 'bg-red-500/15 text-red-200 light:text-red-900 border-red-400/40'
            }`}
          >
            {moduleStatus === 'ACTIVE' ? 'ACTIF (Fondateur)' : moduleStatus === 'HIDDEN' ? 'MASQUÉ' : 'INACTIF'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={togglingModule}
            onClick={handleToggleModuleHide}
            data-testid="founder-audio-toggle-hide"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              isModuleHidden
                ? 'bg-amber-500 text-black border-amber-400'
                : 'bg-white/5 light:bg-[#F7F4EC] text-gray-100 light:text-[#171513] border-white/15 light:border-[#E5E0D5]'
            }`}
          >
            {isModuleHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            {isModuleHidden ? 'Démasquer' : 'Masquer'}
          </button>

          <button
            type="button"
            disabled={togglingModule}
            onClick={handleToggleModulePower}
            data-testid="founder-audio-toggle-power"
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              isModuleActive
                ? 'bg-emerald-500/20 text-emerald-200 light:text-[#0F5132] border-emerald-400/40'
                : 'bg-red-500/20 text-red-200 light:text-red-900 border-red-400/40'
            }`}
          >
            <Power className="w-4 h-4" />
            {isModuleActive ? 'Désactiver' : 'Activer'}
          </button>

          {onOpenDeployment && (
            <button
              type="button"
              onClick={onOpenDeployment}
              className="px-3.5 py-2 rounded-xl text-xs font-bold border bg-white/5 light:bg-[#F7F4EC] text-[#D4AF37] light:text-[#7A5900] border-[#D4AF37]/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Rocket className="w-4 h-4" />
              Centre de Déploiement
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            data-testid="founder-audio-save"
            className="ml-auto px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Enregistrer la liste
          </button>
        </div>

        {feedback && (
          <div
            className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/15 light:bg-emerald-100 border-emerald-400/40 text-emerald-100 light:text-[#0F5132]'
                : 'bg-amber-500/15 light:bg-amber-100 border-amber-400/40 text-amber-100 light:text-[#6B4E00]'
            }`}
          >
            {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* LECTEUR AUDIO INTÉGRÉ ("LA PISTE") */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#14171F] to-[#0B0C10] light:from-[#FBF9F4] light:to-white border border-[#D4AF37]/40 shadow-xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-wider text-[#D4AF37] light:text-[#7A5900]">
              Piste d&apos;écoute active
            </p>
            <h3 className="text-base font-black text-white light:text-[#171513] truncate">
              {activeTrack?.title || (playableTracks.length > 0 ? 'Prête à jouer' : 'Ajoute une musique ci-dessous')}
            </h3>
            {activeTrack?.artist && (
              <p className="text-xs text-gray-400 light:text-[#6B6661] truncate">{activeTrack.artist}</p>
            )}
          </div>
          {activeTrack && (
            <span className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#7A5900] text-xs font-black shrink-0">
              Rang #{activeTrack.rank}
            </span>
          )}
        </div>

        {/* Barre de progression */}
        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={audioCtx?.duration || 100}
            step={0.5}
            value={Math.min(audioCtx?.currentTime || 0, audioCtx?.duration || 100)}
            onChange={(e) => audioCtx?.seek(Number(e.target.value))}
            aria-label="Position de lecture"
            className="w-full accent-[#D4AF37] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] font-mono text-gray-400 light:text-[#6B6661]">
            <span>{formatAudioTime(audioCtx?.currentTime || 0)}</span>
            <span>{formatAudioTime(audioCtx?.duration || 0)}</span>
          </div>
        </div>

        {/* Commandes de lecture */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => audioCtx?.toggleShuffle()}
              aria-label="Lecture aléatoire"
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                audioCtx?.playlist.shuffle
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-white/5 light:bg-white text-gray-300 light:text-[#171513] border-white/15 light:border-[#E5E0D5]'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => audioCtx?.prevTrack()}
              aria-label="Piste précédente"
              className="w-10 h-10 rounded-full bg-white/5 light:bg-white border border-white/15 light:border-[#E5E0D5] text-white light:text-[#171513] flex items-center justify-center cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => audioCtx?.togglePlay()}
              aria-label={audioCtx?.isPlaying ? 'Pause' : 'Lecture'}
              className="w-12 h-12 rounded-full bg-[#D4AF37] hover:bg-[#E6C65A] text-black shadow-lg flex items-center justify-center cursor-pointer active:scale-95"
            >
              {audioCtx?.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => audioCtx?.nextTrack()}
              aria-label="Piste suivante"
              className="w-10 h-10 rounded-full bg-white/5 light:bg-white border border-white/15 light:border-[#E5E0D5] text-white light:text-[#171513] flex items-center justify-center cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next =
                  audioCtx?.playlist.loopMode === 'all'
                    ? 'one'
                    : audioCtx?.playlist.loopMode === 'one'
                    ? 'none'
                    : 'all';
                audioCtx?.setLoopMode(next);
              }}
              aria-label="Mode répétition"
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                audioCtx?.playlist.loopMode !== 'none'
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-white/5 light:bg-white text-gray-300 light:text-[#171513] border-white/15 light:border-[#E5E0D5]'
              }`}
            >
              {audioCtx?.playlist.loopMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-[140px]">
            <button
              type="button"
              onClick={() => audioCtx?.toggleMute()}
              aria-label={audioCtx?.isMuted ? 'Réactiver le son' : 'Couper le son'}
              className="text-gray-300 light:text-[#171513] cursor-pointer"
            >
              {audioCtx?.isMuted || (audioCtx?.volume ?? 0) === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={audioCtx?.isMuted ? 0 : audioCtx?.volume ?? 0.8}
              onChange={(e) => audioCtx?.setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="w-24 accent-[#D4AF37] cursor-pointer"
            />
          </div>
        </div>

        {audioCtx?.audioError && (
          <p className="text-xs font-medium text-amber-300 light:text-[#6B4E00]">{audioCtx.audioError}</p>
        )}

        {/* Liste rapide cliquable des pistes visibles */}
        {playableTracks.length > 0 && (
          <div className="pt-2 border-t border-white/10 light:border-[#E5E0D5] space-y-1.5">
            {playableTracks.map((t) => {
              const isCurrent = audioCtx?.currentTrackId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => audioCtx?.playTrack(t.id, t)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs font-bold border transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#D4AF37] light:text-[#5C4404]'
                      : 'bg-white/5 light:bg-white border-white/10 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] hover:border-[#D4AF37]/40'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] opacity-80 shrink-0">#{t.rank}</span>
                    <span className="truncate">{t.title || t.fileName || 'Piste sans titre'}</span>
                  </span>
                  <span className="shrink-0">
                    {isCurrent && audioCtx?.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* CONTENEURS DE MUSIQUES (au moins 3 visibles + bouton +) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white light:text-[#171513]">
            Mes musiques ({sortedTracks.length})
          </h3>
          <button
            type="button"
            onClick={handleAddTrack}
            data-testid="founder-audio-add-track"
            className="px-3 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ajouter une musique
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {sortedTracks.map((track, index) => {
            const hasSource = Boolean(track.audioUrl && isValidAudioUrl(track.audioUrl)) || Boolean(track.localBlobId);
            const isRecordingThis = recordingTrackId === track.id;
            const isUploadingThis = uploadingTrackId === track.id;

            return (
              <div
                key={track.id}
                data-testid={`founder-audio-slot-${index + 1}`}
                className={`p-4 rounded-2xl border space-y-3 transition-all ${
                  track.hidden
                    ? 'bg-white/[0.02] light:bg-gray-100 border-white/10 light:border-gray-300 opacity-75'
                    : 'bg-[#0D0F14] light:bg-white border-white/15 light:border-[#E5E0D5]'
                }`}
              >
                {/* En-tête de la piste : Rang + Flèches + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold text-gray-400 light:text-[#6B6661]" htmlFor={`rank-${track.id}`}>
                      Rang
                    </label>
                    <input
                      id={`rank-${track.id}`}
                      type="number"
                      min={1}
                      max={99}
                      value={track.rank}
                      onChange={(e) => handleSetRank(track.id, Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded-lg bg-black/40 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs font-black text-[#D4AF37] light:text-[#7A5900] text-center"
                    />
                    <button
                      type="button"
                      onClick={() => handleMoveRank(track.id, -1)}
                      disabled={index === 0}
                      aria-label="Monter la piste"
                      className="w-7 h-7 rounded-lg bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveRank(track.id, 1)}
                      disabled={index === sortedTracks.length - 1}
                      aria-label="Descendre la piste"
                      className="w-7 h-7 rounded-lg bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasSource && !track.hidden && (
                      <button
                        type="button"
                        onClick={() => audioCtx?.playTrack(track.id, track)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#5C4404] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Écouter
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateTrack(track.id, { hidden: !track.hidden })}
                      aria-label={track.hidden ? 'Afficher la piste' : 'Masquer la piste'}
                      className="p-1.5 rounded-lg bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] cursor-pointer"
                    >
                      {track.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveTrack(track)}
                      aria-label="Supprimer la piste"
                      className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 light:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Titre & Artiste */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 light:text-[#6B6661] mb-1">
                      Titre de la musique
                    </label>
                    <input
                      type="text"
                      value={track.title}
                      onChange={(e) => updateTrack(track.id, { title: e.target.value })}
                      placeholder={`Ex : Musique ${track.rank}`}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs text-white light:text-[#171513]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 light:text-[#6B6661] mb-1">
                      Artiste / Note (optionnel)
                    </label>
                    <input
                      type="text"
                      value={track.artist || ''}
                      onChange={(e) => updateTrack(track.id, { artist: e.target.value })}
                      placeholder="Ex : Artiste ou ambiance"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs text-white light:text-[#171513]"
                    />
                  </div>
                </div>

                {/* 3 possibilités de source : Lien URL | Téléverser | Enregistrer (Micro) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'url', label: 'Lien URL', icon: Link2 },
                        { id: 'upload', label: 'Téléverser', icon: Upload },
                        { id: 'recording', label: 'Enregistrer', icon: Mic }
                      ] as Array<{ id: FounderAudioSourceType; label: string; icon: React.ComponentType<{ className?: string }> }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = track.sourceType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateTrack(track.id, { sourceType: opt.id })}
                          className={`px-2 py-2 rounded-xl text-[11px] font-bold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                              : 'bg-white/5 light:bg-[#F7F4EC] text-gray-300 light:text-[#171513] border-white/10 light:border-[#E5E0D5]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {track.sourceType === 'url' && (
                    <input
                      type="url"
                      value={track.audioUrl}
                      onChange={(e) => updateTrack(track.id, { audioUrl: e.target.value, localBlobId: undefined })}
                      placeholder="https://exemple.com/ma-musique.mp3"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/15 light:border-[#E5E0D5] text-xs text-white light:text-[#171513]"
                    />
                  )}

                  {track.sourceType === 'upload' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 rounded-xl bg-white/10 light:bg-[#F7F4EC] border border-white/20 light:border-[#E5E0D5] text-xs font-bold text-white light:text-[#171513] inline-flex items-center gap-1.5 cursor-pointer hover:border-[#D4AF37]/60">
                        {isUploadingThis ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        <span>{isUploadingThis ? 'Envoi...' : 'Choisir un fichier audio'}</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm"
                          className="hidden"
                          onChange={(e) => handleUploadFile(track.id, e.target.files?.[0] || null)}
                        />
                      </label>
                      {track.fileName && (
                        <span className="text-[11px] text-emerald-300 light:text-[#0F5132] truncate max-w-[260px]">
                          {track.fileName}
                        </span>
                      )}
                    </div>
                  )}

                  {track.sourceType === 'recording' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (isRecordingThis ? stopRecording() : startRecording(track.id))}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer border ${
                          isRecordingThis
                            ? 'bg-red-500 text-white border-red-400 animate-pulse'
                            : 'bg-white/10 light:bg-[#F7F4EC] text-white light:text-[#171513] border-white/20 light:border-[#E5E0D5]'
                        }`}
                      >
                        {isRecordingThis ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {isRecordingThis
                          ? `Arrêter (${formatAudioTime(recordSeconds)})`
                          : 'Démarrer l’enregistrement'}
                      </button>
                      {track.fileName && track.sourceType === 'recording' && !isRecordingThis && (
                        <span className="text-[11px] text-emerald-300 light:text-[#0F5132]">
                          Prêt : {track.fileName}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
