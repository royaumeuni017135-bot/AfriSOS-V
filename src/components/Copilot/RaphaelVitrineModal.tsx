import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Camera, X } from 'lucide-react';
import { db, isFirestore } from '../../config/firebase';

/** Vitrine de Raphaël (Fondateur seulement) : une photo recadrable et quelques réglages rapides. */
const VIEW = 260;
const OUT = 512;

const PhotoCropper: React.FC<{ file: File; onCancel: () => void; onDone: (dataUrl: string) => void }> = ({ file, onCancel, onDone }) => {
  const [url, setUrl] = useState('');
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    const im = new Image();
    im.onload = () => { imgRef.current = im; setNat({ w: im.width, h: im.height }); };
    im.src = u;
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const scale = nat ? Math.max(VIEW / nat.w, VIEW / nat.h) * zoom : 1;
  const clamp = (o: { x: number; y: number }, sc = scale) => {
    if (!nat) return o;
    const mx = Math.max(0, (nat.w * sc - VIEW) / 2);
    const my = Math.max(0, (nat.h * sc - VIEW) / 2);
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) };
  };
  const setZ = (z: number) => {
    setZoom(z);
    if (nat) setOff((o) => clamp(o, Math.max(VIEW / nat.w, VIEW / nat.h) * z));
  };

  const validate = () => {
    const im = imgRef.current;
    if (!im || !nat) return;
    const sw = VIEW / scale;
    const sx = (nat.w * scale / 2 - VIEW / 2 - off.x) / scale;
    const sy = (nat.h * scale / 2 - VIEW / 2 - off.y) / scale;
    const c = document.createElement('canvas');
    c.width = OUT; c.height = OUT;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(im, sx, sy, sw, sw, 0, 0, OUT, OUT);
    onDone(c.toDataURL('image/jpeg', 0.8));
  };

  return (
    <div className="fixed inset-0 z-[510] bg-black/60 flex items-center justify-center p-4" data-testid="raphael-photo-cropper" role="dialog" aria-label="Recadrer la photo">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#141417] text-[#171513] dark:text-white p-4 space-y-3">
        <h3 className="text-sm font-black">Recadrer la photo</h3>
        <div
          className="mx-auto relative overflow-hidden rounded-2xl bg-black touch-none select-none"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y }; }}
          onPointerMove={(e) => { const d = drag.current; if (d) setOff(clamp({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })); }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
        >
          {nat && url && (
            <img src={url} alt="" draggable={false} className="absolute max-w-none pointer-events-none"
              style={{ width: nat.w * scale, height: nat.h * scale, left: VIEW / 2 + off.x - (nat.w * scale) / 2, top: VIEW / 2 + off.y - (nat.h * scale) / 2 }} />
          )}
        </div>
        <p className="text-[12px] text-center text-[#57524D] dark:text-gray-300">Glissez la photo avec le doigt, puis réglez le zoom.</p>
        <label className="block text-xs font-bold">
          Zoom ({zoom.toFixed(1)}×)
          <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(e) => setZ(Number(e.target.value))} className="w-full accent-[#D4AF37]" />
        </label>
        <div className="flex gap-3">
          <button type="button" onClick={onCancel} className="flex-1 min-h-[48px] rounded-xl border border-[#E5E0D5] dark:border-gray-700 text-sm font-bold">Annuler</button>
          <button type="button" onClick={validate} disabled={!nat} className="flex-1 min-h-[48px] rounded-xl bg-[#D4AF37] text-black text-sm font-black disabled:opacity-50">Valider</button>
        </div>
      </div>
      {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={(d) => { setPhoto(d); setCropFile(null); }} />}
    </div>
  );
};

export const RaphaelVitrineModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [photo, setPhoto] = useState('');
  const [welcome, setWelcome] = useState('');
  const [showPhoto, setShowPhoto] = useState(true);
  const [shape, setShape] = useState<'circle' | 'rounded'>('circle');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isFirestore(db)) return;
    getDoc(doc(db, 'appSettings', 'raphaelVitrine')).then((s) => {
      const d: any = s.exists() ? s.data() : null;
      if (d) { setPhoto(d.photo || ''); setWelcome(d.welcome || ''); setShowPhoto(d.showPhoto !== false); setShape(d.shape === 'rounded' ? 'rounded' : 'circle'); }
    }).catch(() => {});
  }, []);

  const pick = (f?: File | null) => { if (f) { setMsg(''); setCropFile(f); } };

  const save = async () => {
    if (!isFirestore(db)) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'appSettings', 'raphaelVitrine'), { photo, welcome: welcome.slice(0, 200), showPhoto, shape, updatedAt: new Date().toISOString() }, { merge: true });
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
          <div className={`w-24 h-24 ${shape === 'circle' ? 'rounded-full' : 'rounded-2xl'} bg-[#FAF7F0] dark:bg-white/10 border border-[#E5E0D5] dark:border-gray-700 overflow-hidden flex items-center justify-center shrink-0`}>
            {photo ? <img src={photo} alt="Raphaël" className="w-full h-full object-cover" /> : <Camera className="w-6 h-6 text-[#6B6661]" />}
          </div>
          <div className="space-y-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black text-xs font-bold">Choisir une photo</button>
            {photo && <button type="button" onClick={() => setPhoto('')} className="block min-h-[44px] px-2 text-xs font-bold text-rose-600 dark:text-rose-400">Retirer la photo</button>}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </div>
        <div className="flex gap-2" role="group" aria-label="Forme de la photo">
          {([['circle', 'Rond'], ['rounded', 'Carré arrondi']] as const).map(([id, label]) => (
            <button key={id} type="button" data-testid={`raphael-shape-${id}`} onClick={() => setShape(id)}
              className={`flex-1 min-h-[44px] rounded-xl border text-xs font-bold ${shape === id ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-[#E5E0D5] dark:border-gray-700'}`}>{label}</button>
          ))}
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
      {cropFile && <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={(d) => { setPhoto(d); setCropFile(null); }} />}
    </div>
  );
};
