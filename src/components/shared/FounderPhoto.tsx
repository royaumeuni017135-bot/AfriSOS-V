import React, { useRef } from 'react';
import {
  AboutPhotoStyle,
  DEFAULT_PHOTO_STYLE,
  PHOTO_SIZE_PX
} from '../../services/aboutPageService';

interface FounderPhotoProps {
  url: string;
  alt?: string;
  style?: AboutPhotoStyle;
  onError?: () => void;
  /** Mode édition : permet de faire glisser la photo avec le doigt ou la souris pour la recadrer. */
  onDragPosition?: (posX: number, posY: number) => void;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const SHAPE_CLASS: Record<string, string> = {
  circle: 'rounded-full',
  rounded: 'rounded-3xl',
  square: 'rounded-none',
  wide: 'rounded-2xl'
};

/**
 * Affiche la photo du Fondateur avec la forme, la taille et le recadrage choisis.
 * Le recadrage ne modifie jamais le fichier d'origine : il est appliqué à l'affichage.
 * Utilisé à l'identique dans l'aperçu Fondateur et sur la page publique.
 */
export const FounderPhoto: React.FC<FounderPhotoProps> = ({ url, alt, style, onError, onDragPosition }) => {
  const s = { ...DEFAULT_PHOTO_STYLE, ...(style || {}) };
  const boxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const isFull = s.size === 'full';
  const widthPx = PHOTO_SIZE_PX[s.size] || PHOTO_SIZE_PX.medium;
  const aspect = s.shape === 'wide' ? '16 / 9' : '1 / 1';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onDragPosition) return;
    dragRef.current = { x: e.clientX, y: e.clientY, px: s.posX, py: s.posY };
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const box = boxRef.current;
    if (!d || !box || !onDragPosition) return;
    const rect = box.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Glisser vers la droite = on veut voir la partie gauche de la photo
    const nx = clamp(d.px - ((e.clientX - d.x) / rect.width) * 100 / s.zoom, 0, 100);
    const ny = clamp(d.py - ((e.clientY - d.y) / rect.height) * 100 / s.zoom, 0, 100);
    onDragPosition(Math.round(nx), Math.round(ny));
  };
  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      ref={boxRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`overflow-hidden bg-[#FAF7F0] dark:bg-black/40 ${SHAPE_CLASS[s.shape] || SHAPE_CLASS.circle} ${
        s.border ? 'border-2 border-[#D4AF37]/60' : ''
      } ${onDragPosition ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
      style={{ width: isFull ? '100%' : `${widthPx}px`, maxWidth: '100%', aspectRatio: aspect }}
    >
      <img
        src={url}
        alt={alt || ''}
        draggable={false}
        loading="lazy"
        onError={onError}
        className="w-full h-full select-none"
        style={{
          objectFit: 'cover',
          objectPosition: `${s.posX}% ${s.posY}%`,
          transform: `scale(${s.zoom})`,
          transformOrigin: `${s.posX}% ${s.posY}%`
        }}
      />
    </div>
  );
};

export default FounderPhoto;
