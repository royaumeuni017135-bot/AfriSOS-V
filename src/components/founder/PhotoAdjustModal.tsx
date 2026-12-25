import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Check } from 'lucide-react';
import {
  AboutPhotoStyle,
  AboutPhotoShape,
  AboutPhotoSize,
  AboutPhotoLayout,
  DEFAULT_PHOTO_STYLE,
  PHOTO_SIZE_PX,
  normalizePhotoStyle
} from '../../services/aboutPageService';
import { FounderPhoto } from '../shared/FounderPhoto';

interface PhotoAdjustModalProps {
  url: string;
  name?: string;
  initialStyle: Partial<AboutPhotoStyle> | undefined;
  onApply: (style: AboutPhotoStyle) => void;
  onCancel: () => void;
}

const SHAPE_OPTIONS: Array<{ id: AboutPhotoShape; label: string }> = [
  { id: 'circle', label: 'Cercle' },
  { id: 'rounded', label: 'Carré arrondi' },
  { id: 'square', label: 'Carré' },
  { id: 'wide', label: 'Large (16/9)' }
];
const SIZE_OPTIONS: Array<{ id: AboutPhotoSize; label: string }> = [
  { id: 'small', label: 'Petit' },
  { id: 'medium', label: 'Moyen' },
  { id: 'large', label: 'Grand' },
  { id: 'xlarge', label: 'Très grand' },
  { id: 'full', label: 'Pleine largeur' }
];
const LAYOUT_OPTIONS: Array<{ id: AboutPhotoLayout; label: string }> = [
  { id: 'centered', label: 'Photo au-dessus du texte' },
  { id: 'side', label: 'Photo à côté du texte' }
];

const chipCls = (active: boolean) =>
  `px-3 py-2 rounded-xl border text-xs font-bold min-h-[40px] cursor-pointer ${
    active
      ? 'bg-[#D4AF37] border-[#D4AF37] text-slate-950'
      : 'bg-[#FAF7F0] dark:bg-black/40 border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300'
  }`;

/**
 * Fenêtre de réglage de la photo.
 * La photo reste FIXE en haut ; seuls les réglages défilent en dessous.
 */
export const PhotoAdjustModal: React.FC<PhotoAdjustModalProps> = ({ url, name, initialStyle, onApply, onCancel }) => {
  const [draft, setDraft] = useState<AboutPhotoStyle>(() => normalizePhotoStyle(initialStyle));

  useEffect(() => {
    // Empêche la page derrière de défiler pendant que la fenêtre est ouverte
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const patch = (p: Partial<AboutPhotoStyle>) => setDraft((d) => normalizePhotoStyle({ ...d, ...p }));

  // Aperçu réduit pour que la photo tienne toujours à l'écran (la taille réelle est celle de la page publique)
  const previewStyle: AboutPhotoStyle = {
    ...draft,
    size: draft.size === 'xlarge' || draft.size === 'full' ? 'large' : draft.size
  };
  const sideMode = draft.layout === 'side';
  const previewWidthPx = PHOTO_SIZE_PX[previewStyle.size] || PHOTO_SIZE_PX.large;

  const modal = (
    <div
      className="fixed inset-0 z-[200] bg-black/70 backdrop-blur-lg flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Régler ma photo"
    >
      <div className="w-full sm:max-w-xl bg-white dark:bg-[#0A0D14] rounded-t-3xl sm:rounded-3xl border border-[#D4AF37]/40 shadow-2xl flex flex-col max-h-[92vh] max-h-[92dvh]">
        {/* En-tête fixe */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E5E0D5] dark:border-gray-800 shrink-0">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#8A6A12] dark:text-[#D4AF37]">Régler ma photo</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#57524D] dark:text-gray-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Photo FIXE (ne défile pas) */}
        <div className="px-4 py-3 shrink-0 bg-[#FAF7F0] dark:bg-black/40 border-b border-[#E5E0D5] dark:border-gray-800">
          {sideMode ? (
            <div className="flex items-start gap-3">
              <div className="shrink-0" style={{ width: `min(${previewWidthPx}px, 45%)` }}>
                <FounderPhoto
                  url={url}
                  alt="Aperçu"
                  style={{ ...previewStyle, size: 'full' }}
                  onDragPosition={(x, y) => patch({ posX: x, posY: y })}
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2 pt-1">
                {name ? <p className="text-sm font-bold text-[#171513] dark:text-white truncate">{name}</p> : null}
                <div className="h-2 rounded bg-gray-300/70 dark:bg-gray-700/70" />
                <div className="h-2 rounded bg-gray-300/70 dark:bg-gray-700/70 w-5/6" />
                <div className="h-2 rounded bg-gray-300/70 dark:bg-gray-700/70 w-2/3" />
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <div style={{ width: previewStyle.size === 'full' ? '100%' : undefined, maxWidth: '100%' }}>
                <FounderPhoto
                  url={url}
                  alt="Aperçu"
                  style={previewStyle}
                  onDragPosition={(x, y) => patch({ posX: x, posY: y })}
                />
              </div>
            </div>
          )}
          <p className="text-[11px] text-[#57524D] dark:text-gray-400 mt-2 text-center">
            Fais glisser la photo avec le doigt pour la recadrer. Aperçu réduit : la taille réelle s'applique sur la page publique.
          </p>
        </div>

        {/* Réglages : seuls eux défilent */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-300 mb-1.5">Forme</p>
            <div className="flex flex-wrap gap-2">
              {SHAPE_OPTIONS.map((o) => (
                <button key={o.id} type="button" onClick={() => patch({ shape: o.id })} className={chipCls(draft.shape === o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-300 mb-1.5">Taille</p>
            <div className="flex flex-wrap gap-2">
              {SIZE_OPTIONS.map((o) => (
                <button key={o.id} type="button" onClick={() => patch({ size: o.id })} className={chipCls(draft.size === o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-300 mb-1.5">Disposition</p>
            <div className="flex flex-wrap gap-2">
              {LAYOUT_OPTIONS.map((o) => (
                <button key={o.id} type="button" onClick={() => patch({ layout: o.id })} className={chipCls(draft.layout === o.id)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-300">Recadrage</p>
            <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
              Zoom ({draft.zoom.toFixed(1)}×)
              <input type="range" min={1} max={3} step={0.1} value={draft.zoom} onChange={(e) => patch({ zoom: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
            </label>
            <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
              Gauche / droite
              <input type="range" min={0} max={100} step={1} value={draft.posX} onChange={(e) => patch({ posX: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
            </label>
            <label className="block text-xs font-semibold text-[#57524D] dark:text-gray-300">
              Haut / bas
              <input type="range" min={0} max={100} step={1} value={draft.posY} onChange={(e) => patch({ posY: Number(e.target.value) })} className="w-full accent-[#D4AF37]" />
            </label>
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <label className="flex items-center gap-2 text-xs font-bold text-[#171513] dark:text-white cursor-pointer min-h-[36px]">
              <input type="checkbox" checked={draft.border} onChange={(e) => patch({ border: e.target.checked })} className="w-4 h-4" />
              Liseré doré autour de la photo
            </label>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => patch({ zoom: 1, posX: 50, posY: 50 })} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] underline cursor-pointer min-h-[32px]">
                Remettre le recadrage
              </button>
              <button type="button" onClick={() => setDraft({ ...DEFAULT_PHOTO_STYLE })} className="text-[11px] font-bold text-[#8A6A12] dark:text-[#D4AF37] underline cursor-pointer min-h-[32px]">
                Tout remettre
              </button>
            </div>
          </div>
        </div>

        {/* Boutons fixes en bas */}
        <div className="flex items-center gap-3 px-4 py-3 border-t border-[#E5E0D5] dark:border-gray-800 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-gray-700 text-sm font-bold text-[#57524D] dark:text-gray-300 min-h-[48px] cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => onApply(draft)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#D4AF37] text-slate-950 text-sm font-bold min-h-[48px] cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Valider</span>
          </button>
        </div>
      </div>
    </div>
  );

  // Affiché directement dans <body> pour rester toujours au-dessus de la page, quel que soit le conteneur
  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};

export default PhotoAdjustModal;
