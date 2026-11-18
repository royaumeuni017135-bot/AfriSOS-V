import React, { useEffect, useMemo, useState } from 'react';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { CITY_PRESETS } from '../../data/locations';
import { DIRECTORY_CATEGORIES, DirectoryEntry, categoryOf, isOnDutyNow } from '../../shared/directory';

const EMPTY = {
  id: '', cityId: 'abidjan', category: 'pharmacie', name: '', description: '', phone: '', address: '', hours: '',
  open24h: false, onDuty: false, dutyUntil: '', active: true, order: 0,
};
type Form = typeof EMPTY;

const inputCls = 'w-full rounded-lg border border-white/15 bg-transparent px-2.5 py-2 text-xs';

/** Fondateur : ajouter, modifier, désactiver ou supprimer les lieux et services de la page « Explorer la Métropole ». */
export default function DirectoryManager() {
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [filterCity, setFilterCity] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const d = await ServiceRequestService.authedCall('/api/admin/directory');
    if (d?.success) setEntries(d.entries || []);
  };
  useEffect(() => { void load(); }, []);

  const save = async () => {
    setBusy(true); setMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/directory', { method: 'POST', body: { entry: form } });
    setBusy(false);
    if (d?.success) { setMsg(form.id ? 'Fiche modifiée.' : 'Fiche ajoutée.'); setForm({ ...EMPTY, cityId: form.cityId }); await load(); }
    else setMsg(d?.error || 'Échec.');
  };

  const toggle = async (e: DirectoryEntry) => {
    await ServiceRequestService.authedCall('/api/admin/directory', { method: 'POST', body: { entry: { ...e, active: !e.active } } });
    await load();
  };

  const remove = async (e: DirectoryEntry) => {
    if (!window.confirm(`Supprimer « ${e.name} » ?`)) return;
    await ServiceRequestService.authedCall(`/api/admin/directory/${e.id}`, { method: 'DELETE' });
    await load();
  };

  const shown = useMemo(() => entries.filter(e => !filterCity || e.cityId === filterCity), [entries, filterCity]);
  const cityName = (id: string) => CITY_PRESETS.find(c => c.id === id)?.name || id;
  const set = (k: keyof Form, v: any) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div data-testid="directory-manager" className="space-y-4 text-xs">
      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-4 space-y-3">
        <p className="font-extrabold text-sm">{form.id ? '✏️ Modifier la fiche' : '➕ Ajouter un lieu ou un service'}</p>
        <p className="opacity-80 leading-snug">Ce que tu saisis ici s'affiche sur la page « Explorer la Métropole » des citoyens. Rien n'est inventé : sans fiche, la page indique « Bientôt disponible ».</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">Ville / commune
            <select data-testid="dir-city" className={inputCls} value={form.cityId} onChange={e => set('cityId', e.target.value)}>
              {CITY_PRESETS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">Catégorie
            <select data-testid="dir-category" className={inputCls} value={form.category} onChange={e => set('category', e.target.value)}>
              {DIRECTORY_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
            </select>
          </label>
        </div>
        <label className="block space-y-1">Nom
          <input data-testid="dir-name" className={inputCls} value={form.name} maxLength={100} onChange={e => set('name', e.target.value)} placeholder="Ex : Pharmacie de la Riviera" />
        </label>
        <label className="block space-y-1">Description (facultatif)
          <input className={inputCls} value={form.description} maxLength={240} onChange={e => set('description', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">Téléphone
            <input data-testid="dir-phone" className={inputCls} value={form.phone} inputMode="tel" onChange={e => set('phone', e.target.value)} placeholder="+225 …" />
          </label>
          <label className="space-y-1">Horaires
            <input className={inputCls} value={form.hours} maxLength={80} onChange={e => set('hours', e.target.value)} placeholder="8h – 20h" />
          </label>
        </div>
        <label className="block space-y-1">Adresse
          <input className={inputCls} value={form.address} maxLength={160} onChange={e => set('address', e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.open24h} onChange={e => set('open24h', e.target.checked)} />Ouvert 24h/24</label>
          <label className="flex items-center gap-1.5"><input data-testid="dir-duty" type="checkbox" checked={form.onDuty} onChange={e => set('onDuty', e.target.checked)} />De garde</label>
          {form.onDuty && (
            <label className="flex items-center gap-1.5">jusqu'au
              <input type="date" className={`${inputCls} w-auto`} value={form.dutyUntil} onChange={e => set('dutyUntil', e.target.value)} />
            </label>
          )}
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.active} onChange={e => set('active', e.target.checked)} />Visible</label>
        </div>
        <div className="flex gap-2">
          {form.id && <button type="button" onClick={() => setForm({ ...EMPTY, cityId: form.cityId })} className="flex-1 py-2.5 rounded-xl border border-white/15 font-bold">Annuler</button>}
          <button type="button" data-testid="dir-save" disabled={busy} onClick={save} className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">{form.id ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
        {msg && <p className="text-center">{msg}</p>}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">Fiches ({shown.length})</p>
        <select className={`${inputCls} w-auto`} value={filterCity} onChange={e => setFilterCity(e.target.value)}>
          <option value="">Toutes les villes</option>
          {CITY_PRESETS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {shown.length === 0 && <p className="opacity-70 text-center py-6">Aucune fiche pour l'instant.</p>}
      <div className="space-y-2">
        {shown.map(e => (
          <div key={e.id} className={`rounded-xl border border-white/10 p-3 flex items-center gap-3 ${e.active ? '' : 'opacity-50'}`}>
            <span className="text-xl">{categoryOf(e.category)?.icon || '📍'}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold truncate">{e.name}{isOnDutyNow(e) && <span className="ml-1 text-[10px] text-emerald-400">de garde</span>}</p>
              <p className="text-[10px] opacity-70 truncate">{cityName(e.cityId)} · {categoryOf(e.category)?.label} · {e.phone || 'sans numéro'}</p>
            </div>
            <button type="button" onClick={() => setForm({ ...EMPTY, ...e } as Form)} className="px-2 py-1 rounded-lg border border-white/15">Modifier</button>
            <button type="button" onClick={() => toggle(e)} className="px-2 py-1 rounded-lg border border-white/15">{e.active ? 'Masquer' : 'Afficher'}</button>
            <button type="button" onClick={() => remove(e)} className="px-2 py-1 rounded-lg border border-red-500/40 text-red-400">Suppr.</button>
          </div>
        ))}
      </div>
    </div>
  );
}
