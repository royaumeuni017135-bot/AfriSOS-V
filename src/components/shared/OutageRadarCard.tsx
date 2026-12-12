import React, { useCallback, useEffect, useState } from 'react';
import { auth } from '../../config/firebase';
import { CITY_PRESETS } from '../../data/locations';
import { nearestPreset } from '../../shared/outageZones';

interface OutageItem {
  type: string;
  district: string;
  communeId: string;
  count: number;
  confirmed: boolean;
  lastAt: string;
}
interface MyReport { id: string; type: string; communeId: string; district: string; createdAt: string }

const TYPES: Array<{ id: string; label: string; icon: string }> = [
  { id: 'ELECTRICITE', label: 'Électricité', icon: '⚡' },
  { id: 'EAU', label: 'Eau', icon: '💧' },
  { id: 'RESEAU', label: 'Réseau / internet', icon: '📶' },
];
const typeInfo = (id: string) => TYPES.find(t => t.id === id) || { id, label: id, icon: '⚠️' };

async function call(path: string, body?: any): Promise<any> {
  const token = await (auth.currentUser as any)?.getIdToken?.();
  if (!token) return { success: false, message: 'Connectez-vous pour continuer.' };
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json().catch(() => ({ success: false, message: 'Réponse invalide.' }));
}

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
};

/** Radar des coupures : ce que les voisins ont signalé dans les dernières 24 h. */
export const OutageRadarCard: React.FC<{ defaultCommune?: string }> = ({ defaultCommune = '' }) => {
  const [items, setItems] = useState<OutageItem[] | null>(null);
  const [mine, setMine] = useState<MyReport[]>([]);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('ELECTRICITE');
  const [commune, setCommune] = useState(defaultCommune);
  const [district, setDistrict] = useState('');
  const [otherDistrict, setOtherDistrict] = useState(false);
  const [locating, setLocating] = useState(false);
  const preset = CITY_PRESETS.find(c => c.name === commune || c.id === commune);
  const districtOptions = preset ? preset.districts : [];

  const useMyPosition = () => {
    if (!navigator.geolocation) { setMsg('Position indisponible sur cet appareil.'); return; }
    setLocating(true); setMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const near = nearestPreset(pos.coords.latitude, pos.coords.longitude, CITY_PRESETS);
        if (near) { setCommune(near.name); setDistrict(''); setOtherDistrict(false); setMsg(`Commune proche de toi : ${near.name}. Choisis ton quartier.`); }
      },
      () => { setLocating(false); setMsg('Impossible de te localiser. Choisis ta commune dans la liste.'); },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await call('/api/outage/status');
    if (d.success) { setItems(d.items || []); setMine(Array.isArray(d.mine) ? d.mine : []); }
  }, []);

  const cancel = async (id: string) => {
    setBusy(true); setMsg(null);
    const d = await call('/api/outage/cancel', { reportId: id });
    setBusy(false);
    setMsg(d.success ? 'Signalement annulé.' : d.message || 'Annulation impossible.');
    load();
  };

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 60000);
    return () => clearInterval(t);
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const d = await call('/api/outage/report', { type, communeId: commune.trim(), district: district.trim() });
    setBusy(false);
    setMsg(d.success ? 'Merci ! Coupure signalée.' : d.message || 'Envoi impossible.');
    if (d.success) {
      setOpen(false);
      load();
    }
  };

  if (items === null) return null;
  const inputCls = 'w-full px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 border border-gray-300 dark:border-gray-700 text-xs';

  return (
    <section data-testid="outage-radar" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-black">📡 Radar des coupures (24 h)</h3>
        <button type="button" onClick={() => setOpen(o => !o)} className="text-xs font-extrabold underline cursor-pointer">
          {open ? 'Fermer' : 'Signaler une coupure'}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="text-xs opacity-70">Aucune coupure signalée. Tout est calme.</p>
      ) : (
        <ul className="space-y-1">
          {items.slice(0, 6).map((it, i) => {
            const t = typeInfo(it.type);
            return (
              <li key={i} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 truncate">{t.icon} {t.label} — {it.district}, {it.communeId}</span>
                <span className={`shrink-0 font-bold ${it.confirmed ? 'text-red-500' : 'opacity-60'}`}>
                  {it.confirmed ? `confirmée · ${it.count}` : 'à confirmer'} · {ago(it.lastAt)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {mine.length > 0 && (
        <ul className="space-y-1" data-testid="outage-mine">
          {mine.map(r => {
            const t = typeInfo(r.type);
            return (
              <li key={r.id} className="flex items-center justify-between gap-2 text-xs rounded-xl bg-amber-500/10 px-2 py-1.5">
                <span className="min-w-0 truncate">Ton signalement : {t.icon} {t.label} — {r.district}</span>
                <button type="button" disabled={busy} onClick={() => cancel(r.id)} className="shrink-0 min-h-[44px] px-3 font-extrabold underline cursor-pointer disabled:opacity-50">Annuler mon signalement</button>
              </li>
            );
          })}
        </ul>
      )}
      {msg && <p className="text-xs font-bold">{msg}</p>}
      {open && (
        <form onSubmit={send} className="space-y-1.5">
          <div className="flex gap-1.5">
            {TYPES.map(t => (
              <button key={t.id} type="button" onClick={() => setType(t.id)} className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${type === t.id ? 'bg-amber-500 text-black border-amber-500' : 'border-gray-400/40'}`}>
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          <button type="button" data-testid="outage-use-position" onClick={useMyPosition} disabled={locating} className="w-full py-2 rounded-xl border border-amber-500/60 text-xs font-extrabold cursor-pointer">
            {locating ? 'Recherche de ta position…' : '📍 Utiliser ma position'}
          </button>
          <select data-testid="outage-commune" className={inputCls} value={preset ? preset.name : ''} onChange={e => { setCommune(e.target.value); setDistrict(''); setOtherDistrict(false); }} required>
            <option value="" disabled>Choisis ta commune…</option>
            {CITY_PRESETS.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
          {preset && !otherDistrict && (
            <select data-testid="outage-district" className={inputCls} value={district} onChange={e => { if (e.target.value === '__other') { setOtherDistrict(true); setDistrict(''); } else setDistrict(e.target.value); }} required>
              <option value="" disabled>Choisis ton quartier…</option>
              {districtOptions.map(d => <option key={d} value={d}>{d}</option>)}
              <option value="__other">Autre quartier (préciser)</option>
            </select>
          )}
          {preset && otherDistrict && (
            <div className="flex gap-1.5">
              <input data-testid="outage-district-other" className={inputCls} placeholder="Nom du quartier" value={district} onChange={e => setDistrict(e.target.value)} maxLength={80} required />
              <button type="button" onClick={() => { setOtherDistrict(false); setDistrict(''); }} className="shrink-0 px-2 text-xs font-bold underline cursor-pointer">Liste</button>
            </div>
          )}
          <button type="submit" disabled={busy || !preset || !district.trim()} className="w-full py-2 rounded-xl bg-amber-500 text-black text-xs font-black cursor-pointer">
            {busy ? 'Envoi…' : 'Envoyer'}
          </button>
          <p className="text-xs opacity-60">Une coupure est « confirmée » quand 2 voisins différents la signalent. Limite : 1 signalement par type et par heure. Tu peux annuler ton signalement dans l'heure qui suit.</p>
        </form>
      )}
    </section>
  );
};
