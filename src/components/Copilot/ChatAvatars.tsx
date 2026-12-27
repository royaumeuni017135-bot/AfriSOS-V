import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { createPortal } from 'react-dom';
import { Bot } from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';

export type VitrineShape = 'circle' | 'rounded';
interface Vitrine { photo: string; showPhoto: boolean; shape: VitrineShape; welcome: string }
const SAFE_PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** Photo de Raphaël choisie par le Fondateur (Vitrine). Lecture seule, partagée par toutes les bulles. */
let shared: Vitrine = { photo: '', showPhoto: true, shape: 'circle', welcome: '' };
const listeners = new Set<(v: Vitrine) => void>();
let started = false;
function startOnce() {
  if (started) return;
  try {
    if (!isFirestore(db)) return;
    started = true;
    onSnapshot(doc(db, 'appSettings', 'raphaelVitrine'), (s) => {
      const d: any = s.exists() ? s.data() : {};
      shared = { photo: typeof d.photo === 'string' && SAFE_PHOTO.test(d.photo) ? d.photo : '', showPhoto: d.showPhoto !== false, shape: d.shape === 'rounded' ? 'rounded' : 'circle', welcome: typeof d.welcome === 'string' ? d.welcome.slice(0, 200) : '' };
      listeners.forEach((l) => l(shared));
    }, () => {});
  } catch { /* sans photo : l'icône robot reste affichée */ }
}
export function useRaphaelVitrine(): Vitrine {
  const [v, setV] = useState<Vitrine>(shared);
  useEffect(() => { startOnce(); listeners.add(setV); setV(shared); return () => { listeners.delete(setV); }; }, []);
  return v;
}

export const RaphaelChatAvatar: React.FC<{ size?: number; viewable?: boolean }> = ({ size = 28, viewable = true }) => {
  const v = useRaphaelVitrine();
  const [open, setOpen] = useState(false);
  const style = { width: size, height: size };
  const hasPhoto = v.showPhoto && Boolean(v.photo);
  const radius = v.shape === 'rounded' ? 'rounded-lg' : 'rounded-full';
  const circle = (
    <span data-testid="raphael-chat-avatar" style={style} className={`shrink-0 ${radius} overflow-hidden bg-[#241E0C] light:bg-[#FAF3E0] border border-[#D4AF37]/60 flex items-center justify-center`}>
      {hasPhoto ? <img src={v.photo} alt="Raphaël" className="w-full h-full object-cover" /> : <Bot style={{ width: Math.round(size * 0.55), height: Math.round(size * 0.55) }} className="text-[#D4AF37]" />}
    </span>
  );
  if (!hasPhoto || !viewable) return circle;
  const viewer = (
    <div data-testid="raphael-photo-viewer" role="dialog" aria-label="Photo de Raphaël" onClick={() => setOpen(false)} className="fixed inset-0 z-[600] bg-black/45 backdrop-blur-lg flex items-center justify-center p-6 cursor-pointer">
      <div className="flex flex-col items-center">
        <img src={v.photo} alt="Raphaël" className={`block w-[min(78vw,340px)] h-[min(78vw,340px)] object-cover ${v.shape === 'rounded' ? 'rounded-3xl' : 'rounded-full'} border-2 border-[#D4AF37]/70`} />
        <span className="mt-3 px-3 py-1 rounded-full bg-black/60 text-xs font-bold text-white">Raphaël · touchez pour fermer</span>
      </div>
    </div>
  );
  return (
    <>
      <button type="button" data-testid="raphael-avatar-open" aria-label="Voir la photo de Raphaël" onClick={(e) => { e.stopPropagation(); setOpen(true); }} className={`shrink-0 ${radius} cursor-pointer active:scale-95 transition-transform`}>
        {circle}
      </button>
      {open && (typeof document !== 'undefined' ? createPortal(viewer, document.body) : viewer)}
    </>
  );
};

/** Icône de l'en-tête de la page Raphaël : sa photo (comme une photo de profil), sinon le robot. */
export const RaphaelHeaderIcon: React.FC<{ className?: string }> = () => <RaphaelChatAvatar size={26} />;

export const UserChatAvatar: React.FC<{ src?: string; name?: string; size?: number }> = ({ src, name, size = 28 }) => {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  const ok = Boolean(src) && !broken && /^(https:\/\/|data:image\/|\/)/.test(src as string);
  return (
    <span data-testid="user-chat-avatar" style={style} className="shrink-0 rounded-full overflow-hidden bg-[#D4AF37] text-black flex items-center justify-center text-[11px] font-black">
      {ok ? <img src={src} alt="" className="w-full h-full object-cover" onError={() => setBroken(true)} /> : (String(name || '?').trim().charAt(0).toUpperCase() || '?')}
    </span>
  );
};
