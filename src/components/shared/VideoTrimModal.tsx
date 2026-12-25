import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface VideoTrimModalProps {
  file: File;
  /** Durée totale de la vidéo (secondes). */
  duration: number;
  /** Durée maximum conservée (secondes). */
  maxSeconds: number;
  busy: boolean;
  progress: number;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (startSec: number, endSec: number) => void;
}

const MIN_LEN = 0.5;

function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec * 10) / 10);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

/** Fenêtre de découpe : deux poignées (début / fin), 60 s maximum conservées. */
export const VideoTrimModal: React.FC<VideoTrimModalProps> = ({ file, duration, maxSeconds, busy, progress, error, onCancel, onConfirm }) => {
  const total = Math.max(MIN_LEN, duration);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(Math.min(total, maxSeconds));
  const [src, setSrc] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [retryKey, setRetryKey] = useState(0);
  const errorCount = useRef(0);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSeek = useRef<number | null>(null);

  // Aperçu : adresse propre à cette fenêtre, libérée à la fermeture.
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => {
      try { URL.revokeObjectURL(url); } catch { /* sans gravité */ }
    };
  }, [file]);

  // Le son est activé par défaut ; le bouton « Son » permet de le couper.
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, src, previewFailed]);

  // Les déplacements du curseur arrivent très vite : on n'envoie qu'un seul saut,
  // 150 ms après le dernier, et jamais pendant qu'un saut précédent est en cours
  // (c'est ce qui faisait planter l'aperçu sur certains téléphones).
  const flushSeek = () => {
    seekTimer.current = null;
    const v = videoRef.current;
    const t = pendingSeek.current;
    if (!v || t === null) return;
    if (v.seeking) {
      seekTimer.current = setTimeout(flushSeek, 120);
      return;
    }
    pendingSeek.current = null;
    try { v.currentTime = Math.max(0, t); } catch { /* aperçu indisponible : sans gravité */ }
  };

  const seek = (t: number) => {
    pendingSeek.current = t;
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(flushSeek, 150);
  };

  useEffect(() => () => {
    if (seekTimer.current) clearTimeout(seekTimer.current);
  }, []);

  const onPreviewError = () => {
    const v = videoRef.current;
    // Interruption volontaire (code 1) : pas une vraie panne.
    if (v?.error?.code === 1) return;
    errorCount.current += 1;
    if (errorCount.current <= 1) {
      // Première erreur : on recharge l'aperçu automatiquement, une seule fois.
      pendingSeek.current = start;
      setPlaying(false);
      setRetryKey(k => k + 1);
      return;
    }
    setPlaying(false);
    setPreviewFailed(true);
  };

  const retryPreview = () => {
    errorCount.current = 0;
    pendingSeek.current = start;
    setPreviewFailed(false);
    setRetryKey(k => k + 1);
  };

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    try { v.muted = muted; if (start > 0) v.currentTime = start; } catch { /* sans gravité */ }
  };

  const changeStart = (raw: number) => {
    let s = Math.min(Math.max(0, raw), total - MIN_LEN);
    let e = end;
    if (e - s > maxSeconds) e = s + maxSeconds;
    if (e - s < MIN_LEN) e = Math.min(total, s + MIN_LEN);
    setStart(s);
    setEnd(e);
    seek(s);
  };

  const changeEnd = (raw: number) => {
    const e = Math.min(Math.max(raw, MIN_LEN), total);
    let s = start;
    if (e - s > maxSeconds) s = e - maxSeconds;
    if (e - s < MIN_LEN) s = Math.max(0, e - MIN_LEN);
    setStart(s);
    setEnd(e);
    seek(e);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (!v.paused) {
        v.pause();
        return;
      }
      if (v.currentTime < start || v.currentTime >= end - 0.2) v.currentTime = start;
      v.muted = muted;
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => { /* lecture refusée par le téléphone : sans gravité */ });
    } catch { /* aperçu indisponible */ }
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (v && !v.paused && v.currentTime >= end) v.pause();
  };

  const kept = end - start;
  const tooLong = kept > maxSeconds + 0.05;

  return (
    <div data-testid="video-trim-modal" className="fixed inset-0 z-[300] bg-black/85 backdrop-blur-lg flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-3xl bg-[#14110f] light:bg-[#FFFFFF] border border-[#D4AF37]/50 p-4 space-y-3 text-[#F5F1E6] light:text-[#2D2821]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-black">Choisissez la partie à garder</p>
            <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
              Votre vidéo dure {fmt(duration)}. Maximum {maxSeconds} secondes conservées.
            </p>
          </div>
          <button type="button" aria-label="Fermer" disabled={busy} onClick={onCancel} className="p-2 rounded-full bg-[#2A2622] text-[#F5F1E6] border border-[#D4AF37]/40 light:bg-[#EFE9DD] light:text-[#2D2821] light:border-[#D8D0C2] disabled:opacity-40 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
          {src && !previewFailed ? (
            <video
              key={retryKey}
              ref={videoRef}
              src={src}
              onLoadedMetadata={onLoadedMetadata}
              playsInline
              controls={false}
              preload="metadata"
              onTimeUpdate={onTimeUpdate}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onError={onPreviewError}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="px-4 text-center space-y-2">
              <p className="text-[11px] text-gray-400">Aperçu interrompu. Ce n'est que l'aperçu : la découpe fonctionne quand même, réglez le début et la fin.</p>
              <button type="button" onClick={retryPreview} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-[11px] font-extrabold cursor-pointer">Réessayer l'aperçu</button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-[11px] font-bold">
            Début : <span className="text-[#D4AF37] light:text-[#8A6A12]">{fmt(start)}</span>
            <input type="range" min={0} max={total} step={0.5} value={start} disabled={busy} onChange={e => changeStart(Number(e.target.value))} className="w-full accent-[#D4AF37]" aria-label="Début de la partie gardée" />
          </label>
          <label className="block text-[11px] font-bold">
            Fin : <span className="text-[#D4AF37] light:text-[#8A6A12]">{fmt(end)}</span>
            <input type="range" min={0} max={total} step={0.5} value={end} disabled={busy} onChange={e => changeEnd(Number(e.target.value))} className="w-full accent-[#D4AF37]" aria-label="Fin de la partie gardée" />
          </label>
          <p className={`text-xs font-black text-center ${tooLong ? 'text-red-400 light:text-red-600' : 'text-emerald-400 light:text-emerald-700'}`}>
            Durée gardée : {Math.round(kept)} s {tooLong ? `(maximum ${maxSeconds} s)` : ''}
          </p>
        </div>

        {busy && (
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
              <div className="h-full bg-[#D4AF37] transition-all" style={{ width: `${Math.max(3, Math.min(100, progress))}%` }} />
            </div>
            <p className="text-[11px] text-center text-gray-300 light:text-[#383531]">Découpe en cours… ne fermez pas cette page.</p>
          </div>
        )}
        {error && <p className="text-[11px] text-red-400 light:text-red-600 font-bold">{error}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy || previewFailed} onClick={togglePlay} className="py-2.5 rounded-xl bg-[#2A2622] text-[#F5F1E6] border border-[#D4AF37]/40 light:bg-[#EFE9DD] light:text-[#2D2821] light:border-[#D8D0C2] text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">
            {playing ? '⏸ Pause' : '▶ Voir la sélection'}
          </button>
          <button type="button" disabled={busy || previewFailed} onClick={() => setMuted(m => !m)} aria-pressed={!muted} className="py-2.5 rounded-xl bg-[#2A2622] text-[#F5F1E6] border border-[#D4AF37]/40 light:bg-[#EFE9DD] light:text-[#2D2821] light:border-[#D8D0C2] text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">
            {muted ? '🔇 Son coupé' : '🔊 Son activé'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={onCancel} className="py-2.5 rounded-xl bg-[#2A2622] text-[#F5F1E6] border border-[#D4AF37]/40 light:bg-[#EFE9DD] light:text-[#2D2821] light:border-[#D8D0C2] text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">
            Annuler
          </button>
          <button type="button" disabled={busy || tooLong} onClick={() => onConfirm(start, end)} className="py-2.5 rounded-xl bg-[#D4AF37] text-black text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">
            Garder cette partie
          </button>
        </div>
      </div>
    </div>
  );
};
