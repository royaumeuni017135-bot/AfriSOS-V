import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Bot } from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';

interface Vitrine { photo: string; showPhoto: boolean }
const SAFE_PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** Photo de Raphaël choisie par le Fondateur (Vitrine). Lecture seule, partagée par toutes les bulles. */
let shared: Vitrine = { photo: '', showPhoto: true };
const listeners = new Set<(v: Vitrine) => void>();
let started = false;
function startOnce() {
  if (started) return;
  try {
    if (!isFirestore(db)) return;
    started = true;
    onSnapshot(doc(db, 'appSettings', 'raphaelVitrine'), (s) => {
      const d: any = s.exists() ? s.data() : {};
      shared = { photo: typeof d.photo === 'string' && SAFE_PHOTO.test(d.photo) ? d.photo : '', showPhoto: d.showPhoto !== false };
      listeners.forEach((l) => l(shared));
    }, () => {});
  } catch { /* sans photo : l'icône robot reste affichée */ }
}
export function useRaphaelVitrine(): Vitrine {
  const [v, setV] = useState<Vitrine>(shared);
  useEffect(() => { startOnce(); listeners.add(setV); setV(shared); return () => { listeners.delete(setV); }; }, []);
  return v;
}

export const RaphaelChatAvatar: React.FC<{ size?: number }> = ({ size = 28 }) => {
  const v = useRaphaelVitrine();
  const [open, setOpen] = useState(false);
  const style = { width: size, height: size };
  const hasPhoto = v.showPhoto && Boolean(v.photo);
  const circle = (
    <span data-testid="raphael-chat-avatar" style={style} className="shrink-0 rounded-full overflow-hidden bg-[#241E0C] light:bg-[#FAF3E0] border border-[#D4AF37]/60 flex items-center justify-center">
      {hasPhoto ? <img src={v.photo} alt="Raphaël" className="w-full h-full object-cover" /> : <Bot className="w-4 h-4 text-[#D4AF37]" />}
    </span>
  );
  if (!hasPhoto) return circle;
  return (
    <>
      <button type="button" data-testid="raphael-avatar-open" aria-label="Voir la photo de Raphaël" onClick={(e) => { e.stopPropagation(); setOpen(true); }} className="shrink-0 rounded-full cursor-pointer active:scale-95 transition-transform">
        {circle}
      </button>
      {open && (
        <div data-testid="raphael-photo-viewer" role="dialog" aria-label="Photo de Raphaël" onClick={() => setOpen(false)} className="fixed inset-0 z-[600] bg-black/85 flex flex-col items-center justify-center p-6 cursor-pointer">
          <img src={v.photo} alt="Raphaël" className="max-w-full max-h-[75vh] rounded-2xl object-contain border border-[#D4AF37]/50" />
          <span className="mt-4 text-sm font-bold text-white">Raphaël</span>
          <span className="mt-1 text-xs text-gray-300">Touchez pour fermer</span>
        </div>
      )}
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
