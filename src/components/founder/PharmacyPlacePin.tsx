import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { createPortal } from 'react-dom';

/** Fenêtre carte : le Fondateur touche l'endroit exact de la pharmacie, puis valide. Position de départ = centre de la commune. */
export default function PharmacyPlacePin({ name, hint, center, onCancel, onSave }: {
  name: string; hint: string; center: [number, number];
  onCancel: () => void; onSave: (lat: number, lng: number) => Promise<void> | void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<any>(null);
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [noMap, setNoMap] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!L || !boxRef.current) { setNoMap(true); return; }
    const map = L.map(boxRef.current, { zoomControl: true }).setView(center, 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    map.on('click', (ev: any) => {
      const p: [number, number] = [ev.latlng.lat, ev.latlng.lng];
      if (markerRef.current) markerRef.current.setLatLng(p); else markerRef.current = L.marker(p).addTo(map);
      setPos(p);
    });
    setTimeout(() => { try { map.invalidateSize(); } catch { /* fenêtre fermée */ } }, 200);
    return () => { try { map.remove(); } catch { /* déjà retirée */ } markerRef.current = null; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[1200] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-label="Placer la pharmacie sur la carte">
      <div className="w-full sm:max-w-lg bg-[#171513] text-white rounded-t-3xl sm:rounded-3xl p-3 space-y-2 border border-white/15">
        <p className="font-black text-sm">📍 {name}</p>
        {hint && <p className="text-[11px] opacity-80 leading-snug">Repère : {hint}</p>}
        <p className="text-[11px] opacity-70">Touche la carte à l'endroit exact de la pharmacie (zoome pour être précis).</p>
        {noMap ? <p className="text-xs text-red-300">La carte n'est pas disponible. Réessaie.</p> : <div ref={boxRef} className="w-full h-[52vh] rounded-2xl overflow-hidden border border-white/15" />}
        {err && <p className="text-xs font-bold text-red-300">{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="flex-1 min-h-[44px] rounded-xl border border-white/20 font-bold cursor-pointer">Annuler</button>
          <button type="button" disabled={!pos || busy} onClick={async () => { if (!pos) return; setBusy(true); setErr(''); try { await onSave(pos[0], pos[1]); } catch (e: any) { setErr(String(e?.message || 'Échec, réessaie.')); } finally { setBusy(false); } }}
            className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50 cursor-pointer">{busy ? 'Envoi…' : 'Valider la position'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
