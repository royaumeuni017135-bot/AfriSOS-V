import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Settings2
} from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useFounderAudio } from '../../context/FounderAudioContext';
import { FOUNDER_AUDIO_MODULE_ID, formatAudioTime } from '../../services/FounderAudioService';

interface FounderFloatingAudioPlayerProps {
  isSuperFounder: boolean;
  onOpenStudio?: () => void;
  variant?: 'header-under-profile' | 'page-corner' | 'floating';
}

/**
 * Petit contrôleur audio STRICTEMENT réservé au Fondateur.
 * Situé dans l'en-tête juste en bas du cercle de profil (et en coin droit sur les pages sans en-tête)
 * avec pop-up léger permettant d'écouter, changer de piste ou couper l'audio rapidement.
 */
export const FounderFloatingAudioPlayer: React.FC<FounderFloatingAudioPlayerProps> = ({
  isSuperFounder,
  onOpenStudio,
  variant = 'header-under-profile'
}) => {
  const { getModuleStatus } = useModuleRegistry();
  const audioCtx = useFounderAudio();
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [expanded]);

  // Triple verrou : Fondateur uniquement + contexte actif + non désactivé / non masqué côté Fondateur
  // Remarque : le statut 'HIDDEN' dans le Centre de Déploiement masque aux citoyens, pas au Fondateur.
  if (!isSuperFounder || !audioCtx) return null;
  const status = getModuleStatus ? getModuleStatus(FOUNDER_AUDIO_MODULE_ID) : 'ACTIVE';
  // Le mini-lecteur du header reste visible pour le Fondateur, même si le
  // module audio est masqué dans le déploiement général.
  if (variant !== 'header-under-profile' && (status === 'INACTIVE' || !audioCtx.playlist.playerVisible)) return null;

  const currentTrack = audioCtx.currentTrack;
  const isCompactHeader = variant === 'header-under-profile' || variant === 'page-corner';

  return (
    <div
      ref={rootRef}
      data-testid="founder-floating-audio-player"
      className={
        isCompactHeader
          ? 'relative inline-flex items-center'
          : 'fixed left-3 top-[calc(var(--afrisos-top-chrome-h,64px)+8px)] z-[35] max-w-[calc(100vw-1.5rem)]'
      }
    >
      {isCompactHeader ? (
        <div
          className={`inline-flex items-center gap-1 rounded-full bg-[#171308]/95 light:bg-[#FFF9E6] border shadow-md backdrop-blur-md p-0.5 pr-1.5 transition-colors ${
            audioCtx.isPlaying
              ? 'border-[#D4AF37] shadow-[0_0_14px_rgba(212,175,55,0.45)]'
              : 'border-[#D4AF37]/80 shadow-[0_2px_10px_rgba(212,175,55,0.22)]'
          }`}
        >
          <button
            type="button"
            onClick={() => audioCtx.togglePlay()}
            aria-label={audioCtx.isPlaying ? 'Mettre la musique en pause' : 'Lancer la musique'}
            title={audioCtx.isPlaying ? 'Pause' : 'Écouter la musique'}
            className="w-5 h-5 rounded-full bg-[#D4AF37] text-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
          >
            {audioCtx.isPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            data-testid="founder-audio-popup-trigger"
            aria-expanded={expanded}
            aria-label="Ouvrir le mini-lecteur audio Fondateur"
            title={currentTrack?.title || 'Piste audio Fondateur'}
            className="h-5 px-0.5 flex items-center justify-center gap-1 text-[#F4D57A] light:text-[#6E5000] cursor-pointer"
          >
            <Music className={`w-3 h-3 shrink-0 ${audioCtx.isPlaying ? 'animate-pulse' : ''}`} />
            <span className="text-[10px] font-black tracking-tight leading-none">Piste</span>
            {expanded ? <ChevronUp className="w-2.5 h-2.5 shrink-0" /> : <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-90" />}
          </button>
        </div>
      ) : (
        <div className="inline-flex items-center gap-1 rounded-full bg-[#090B10]/95 light:bg-[#FBF9F4]/95 border border-[#D4AF37]/50 shadow-xl backdrop-blur-md px-1.5 py-1">
          <button
            type="button"
            onClick={() => audioCtx.togglePlay()}
            aria-label={audioCtx.isPlaying ? 'Mettre la musique en pause' : 'Lancer la musique'}
            className="w-7 h-7 rounded-full bg-[#D4AF37] text-black flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
          >
            {audioCtx.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label="Ouvrir le lecteur audio Fondateur"
            className="flex items-center gap-1.5 px-1.5 text-[11px] font-bold text-white light:text-[#171513] max-w-[140px] cursor-pointer"
          >
            <Music className={`w-3.5 h-3.5 text-[#D4AF37] shrink-0 ${audioCtx.isPlaying ? 'animate-pulse' : ''}`} />
            <span className="truncate">{currentTrack?.title || 'Audio Fondateur'}</span>
            <ChevronDown className="w-3 h-3 text-gray-400 shrink-0" />
          </button>
        </div>
      )}

      {expanded && (
        <div
          data-testid="founder-audio-popup"
          className={`w-[min(276px,calc(100vw-1.5rem))] rounded-2xl bg-[#090B10]/98 light:bg-[#FBF9F4]/98 border border-[#D4AF37]/60 shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md p-3 space-y-2.5 animate-in fade-in zoom-in-95 duration-150 ${
            isCompactHeader ? 'absolute top-full right-0 mt-1.5 z-[95]' : 'mt-1.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1.5">
              <Music className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-black text-white light:text-[#171513] truncate">
                  {currentTrack?.title || 'Aucune piste'}
                </p>
                {currentTrack?.artist && (
                  <p className="text-[10px] text-gray-400 light:text-[#6B6661] truncate">{currentTrack.artist}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioCtx.stop();
                  setExpanded(false);
                }}
                data-testid="founder-audio-cut-btn"
                aria-label="Couper l'audio"
                title="Couper l'audio"
                className="px-2 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 light:text-red-700 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Couper</span>
              </button>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    onOpenStudio();
                  }}
                  aria-label="Ouvrir le Studio Audio"
                  title="Studio Audio"
                  className="p-1.5 rounded-lg bg-white/10 light:bg-[#EFECE4] text-[#D4AF37] light:text-[#7A5900] cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Fermer le mini-lecteur"
                className="p-1.5 rounded-lg bg-white/10 light:bg-[#EFECE4] text-gray-300 light:text-[#171513] cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={audioCtx.duration || 100}
              step={0.5}
              value={Math.min(audioCtx.currentTime, audioCtx.duration || 100)}
              onChange={(e) => audioCtx.seek(Number(e.target.value))}
              aria-label="Position de lecture"
              className="w-full accent-[#D4AF37] cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] font-mono text-gray-400 light:text-[#6B6661]">
              <span>{formatAudioTime(audioCtx.currentTime)}</span>
              <span>{formatAudioTime(audioCtx.duration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => audioCtx.prevTrack()}
                aria-label="Précédent"
                className="w-8 h-8 rounded-full bg-white/10 light:bg-[#EFECE4] text-white light:text-[#171513] flex items-center justify-center cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => audioCtx.togglePlay()}
                aria-label={audioCtx.isPlaying ? 'Pause' : 'Lecture'}
                className="w-9 h-9 rounded-full bg-[#D4AF37] text-black flex items-center justify-center cursor-pointer active:scale-95"
              >
                {audioCtx.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => audioCtx.nextTrack()}
                aria-label="Suivant"
                className="w-8 h-8 rounded-full bg-white/10 light:bg-[#EFECE4] text-white light:text-[#171513] flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => audioCtx.toggleMute()}
                aria-label={audioCtx.isMuted ? 'Réactiver le son' : 'Muet'}
                className="text-gray-300 light:text-[#171513] cursor-pointer"
              >
                {audioCtx.isMuted || audioCtx.volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioCtx.isMuted ? 0 : audioCtx.volume}
                onChange={(e) => audioCtx.setVolume(Number(e.target.value))}
                aria-label="Volume"
                className="w-16 accent-[#D4AF37] cursor-pointer"
              />
            </div>
          </div>

          {audioCtx.playableTracks.length > 0 ? (
            <div className="max-h-32 overflow-y-auto space-y-1 pt-1 border-t border-white/10 light:border-[#E5E0D5]">
              {audioCtx.playableTracks.map((t) => {
                const active = audioCtx.currentTrackId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => audioCtx.playTrack(t.id, t)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] font-bold text-left cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#5C4404]'
                        : 'text-gray-200 light:text-[#171513] hover:bg-white/5 light:hover:bg-black/5'
                    }`}
                  >
                    <span className="truncate">#{t.rank} · {t.title || t.fileName || 'Piste'}</span>
                    {active && audioCtx.isPlaying ? <Pause className="w-3 h-3 shrink-0" /> : <Play className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="pt-1.5 border-t border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-2">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Aucune piste ajoutée</span>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    onOpenStudio();
                  }}
                  className="px-2 py-1 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] light:text-[#6E5000] text-[10px] font-black cursor-pointer"
                >
                  Ajouter
                </button>
              )}
            </div>
          )}

          {audioCtx.audioError && (
            <p className="text-[10px] text-amber-300 light:text-[#6B4E00]">{audioCtx.audioError}</p>
          )}
        </div>
      )}
    </div>
  );
};
