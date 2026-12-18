import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Camera, X } from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';

/** Vitrine de Raphaël (Fondateur seulement) : une photo et quelques réglages rapides. */
function toSmallJpeg(file: File, max = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); return reject(new Error('canvas')); }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

export const RaphaelVitrineModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [photo, setPhoto] = useState('');
  const [welcome, setWelcome] = useState('');
  const [showPhoto, setShowPhoto] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isFirestore(db)) return;
    getDoc(doc(db, 'appSettings', 'raphaelVitrine')).then((s) => {
      const d: any = s.exists() ? s.data() : null;
      if (d) { setPhoto(d.photo || ''); setWelcome(d.welcome || ''); setShowPhoto(d.showPhoto !== false); }
    }).catch(() => {});
  }, []);

  const pick = async (f?: File | null) => {
    if (!f) return;
    try { setPhoto(await toSmallJpeg(f)); setMsg(''); } catch { setMsg('Photo illisible. Essayez une autre image.'); }
  };

  const save = async () => {
    if (!isFirestore(db)) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'appSettings', 'raphaelVitrine'), { photo, welcome: welcome.slice(0, 200), showPhoto, updatedAt: new Date().toISOString() }, { merge: true });
      setMsg('✅ Enregistré.');
    } catch { setMsg('Échec de l’enregistrement. Réessayez.'); }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[500] bg-black/60 flex items-end sm:items-center justify-center" data-testid="raphael-vitrine-modal">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#141417] text-[#171513] dark:text-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black">Vitrine de Raphaël</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="w-11 h-11 flex items-center justify-center"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-24 h-24 rounded-2xl bg-[#FAF7F0] dark:bg-white/10 border border-[#E5E0D5] dark:border-gray-700 overflow-hidden flex items-center justify-center shrink-0">
            {photo ? <img src={photo} alt="Raphaël" className="w-full h-full object-cover" /> : <Camera className="w-6 h-6 text-[#6B6661]" />}
          </div>
          <div className="space-y-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-bold">Choisir une photo</button>
            {photo && <button type="button" onClick={() => setPhoto('')} className="block min-h-[44px] px-2 text-xs font-bold text-rose-600 dark:text-rose-400">Retirer la photo</button>}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </div>
        <label className="flex items-center gap-3 min-h-[44px] text-xs font-bold">
          <input type="checkbox" checked={showPhoto} onChange={(e) => setShowPhoto(e.target.checked)} className="w-5 h-5" />
          Afficher la photo de Raphaël
        </label>
        <label className="block text-xs font-bold">
          Message d’accueil (200 caractères max)
          <textarea value={welcome} maxLength={200} onChange={(e) => setWelcome(e.target.value)} rows={3}
            className="mt-1 w-full rounded-xl border border-[#E5E0D5] dark:border-gray-700 bg-white dark:bg-black/30 p-2 text-sm" />
        </label>
        {msg && <p className="text-xs font-bold">{msg}</p>}
        <button type="button" onClick={save} disabled={busy} className="w-full min-h-[48px] rounded-xl bg-[#171513] dark:bg-white text-white dark:text-black text-sm font-black disabled:opacity-50">
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </div>
  );
};
