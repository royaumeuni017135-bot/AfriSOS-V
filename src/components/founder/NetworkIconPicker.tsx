import React, { useRef, useState } from 'react';
import { NetworkBadge } from '../common/NetworkBadge';
import type { NetworkKind } from '../../services/contactConfigService';

/** Réduit l'image choisie à un petit carré (96 px) pour rester léger, puis la renvoie en data URL. */
function toSmallDataUrl(file: File, size = 96): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { reject(new Error('Choisis une image PNG, JPG ou WebP.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Image non lisible.');
        const r = Math.min(size / img.width, size / img.height);
        const w = img.width * r, h = img.height * r;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) { reject(e); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image non lisible.')); };
    img.src = url;
  });
}

interface Props {
  kind: NetworkKind;
  label: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
}

/** Petit carré « logo » à choisir juste au-dessus du champ de lien du réseau. */
export const NetworkIconPicker: React.FC<Props> = ({ kind, label, value, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  return (
    <div className="flex items-center gap-3 mb-2" data-testid={`network-icon-picker-${kind}`}>
      <button type="button" onClick={() => ref.current?.click()} aria-label={`Choisir le logo ${label}`} className="min-w-[44px] min-h-[44px] rounded-xl cursor-pointer border border-dashed border-[#D4AF37]/60 flex items-center justify-center p-0.5">
        <NetworkBadge kind={kind} size={40} iconUrl={value} />
      </button>
      <div className="min-w-0">
        <button type="button" onClick={() => ref.current?.click()} className="text-[12px] font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer min-h-[32px]">
          {value ? 'Changer le logo' : 'Choisir le logo'}
        </button>
        {value && (
          <button type="button" onClick={() => onChange(undefined)} className="ml-3 text-[12px] font-bold text-red-500 cursor-pointer min-h-[32px]">Retirer</button>
        )}
        {err && <p className="text-[12px] text-red-500">{err}</p>}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setErr('');
          try { onChange(await toSmallDataUrl(f)); } catch (ex: any) { setErr(ex?.message || 'Image non lisible.'); }
        }}
      />
    </div>
  );
};
