import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface MediaZoomViewerProps {
  url: string;
  type: 'PHOTO' | 'VIDEO';
  onClose: () => void;
  /** Reprise de la lecture venue du fil : position (secondes) et lecture/pause */
  startTime?: number;
  autoPlay?: boolean;
}

export default function MediaZoomViewer({ url, type, onClose, startTime, autoPlay }: MediaZoomViewerProps) {
  const defaultRatio = type === 'VIDEO' ? 9 / 16 : 4 / 3;
  const [ratio, setRatio] = useState<number>(defaultRatio);
  const zoomVideoRef = useRef<HTMLVideoElement | null>(null);

  // À la fermeture, on prévient le fil : il reprend la lecture à la position atteinte dans l'agrandissement.
  const closeAndResume = () => {
    const v = zoomVideoRef.current;
    if (type === 'VIDEO' && v) {
      try {
        window.dispatchEvent(
          new CustomEvent('afrisos:zoom-closed', {
            detail: { url, time: Number.isFinite(v.currentTime) ? v.currentTime : 0, playing: !v.paused && !v.ended },
          })
        );
      } catch { /* sans effet sur la fermeture */ }
    }
    onClose();
  };

  useEffect(() => {
    setRatio(defaultRatio);
  }, [url, type, defaultRatio]);

  const handleRatio = (w: number, h: number) => {
    if (w > 0 && h > 0) setRatio(w / h);
  };

  return (
    <div
      data-desktop-overlay="true"
      onClick={closeAndResume}
      className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-lg flex items-center justify-center p-3 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="media-zoom-box"
        className="relative bg-black rounded-3xl border border-white/10 shadow-2xl overflow-hidden"
        style={{ width: `min(96vw, calc(88dvh * ${ratio}))`, aspectRatio: String(ratio) }}
      >
        <button
          onClick={closeAndResume}
          title="Fermer"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white backdrop-blur-sm transition-colors border border-white/10"
        >
          <X className="w-5 h-5" />
        </button>
        {type === 'VIDEO' ? (
          <video
            ref={zoomVideoRef}
            src={url}
            controls
            playsInline
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            onLoadedMetadata={(e) => {
              handleRatio(e.currentTarget.videoWidth, e.currentTarget.videoHeight);
              try { e.currentTarget.muted = false; e.currentTarget.volume = 1; } catch {}
              const v = e.currentTarget;
              if (startTime && startTime > 0) {
                try { v.currentTime = startTime; } catch {}
              }
              if (autoPlay) {
                const p = v.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
              }
            }}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <img
            src={url}
            alt="Agrandissement"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onLoad={(e) => handleRatio(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
            style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
            className="w-full h-full object-contain select-none"
          />
        )}
      </div>
    </div>
  );
}
