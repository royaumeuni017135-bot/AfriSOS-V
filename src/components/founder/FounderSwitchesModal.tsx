import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { auth } from '../../config/firebase';

interface SwitchRow { key: string; label: string; help: string; value: boolean; sensitive: boolean }

async function call(method: 'GET' | 'POST', body?: unknown, path = '/api/founder/switches'): Promise<any> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || 'Erreur');
  return data;
}

/** « Mes interrupteurs » : seulement les interrupteurs importants, état lu au même endroit que le reste de l'appli. */
export const FounderSwitchesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [rows, setRows] = useState<SwitchRow[] | null>(null);
  const [busyKey, setBusyKey] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState<{ startAt: string; endAt: string } | null>(null);
  const [maintOpen, setMaintOpen] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { const d = await call('GET'); setRows(d.switches as SwitchRow[]); setSchedule(d.maintenanceSchedule || null); }
    catch (e: any) { setError(e?.message || 'Erreur'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const apply = async (row: SwitchRow) => {
    setBusyKey(row.key); setMsg(''); setError(''); setConfirmKey('');
    try {
      await call('POST', { key: row.key, value: !row.value });
      await load();
      setMsg(`${row.label} : ${!row.value ? 'activé' : 'coupé'}.`);
    } catch (e: any) { setError(e?.message || 'Erreur'); }
    finally { setBusyKey(''); }
  };

  const saveSchedule = async () => {
    setBusyKey('maintenanceMode'); setMsg(''); setError('');
    try {
      const s = new Date(startAt); const e = new Date(endAt);
      if (isNaN(s.getTime()) || isNaN(e.getTime())) throw new Error('Choisis un début et une fin.');
      await call('POST', { startAt: s.toISOString(), endAt: e.toISOString() }, '/api/founder/maintenance-schedule');
      await load();
      setMaintOpen(false); setPlanning(false);
      setMsg('Maintenance programmée.');
    } catch (err: any) { setError(err?.message || 'Erreur'); }
    finally { setBusyKey(''); }
  };

  const clearSchedule = async () => {
    setBusyKey('maintenanceMode'); setMsg(''); setError('');
    try {
      await call('POST', { clear: true }, '/api/founder/maintenance-schedule');
      await load();
      setMsg('Programmation annulée.');
    } catch (err: any) { setError(err?.message || 'Erreur'); }
    finally { setBusyKey(''); }
  };

  const fmtDt = (iso: string) => { try { return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };

  const onTap = (row: SwitchRow) => {
    if (row.key === 'maintenanceMode') { setMaintOpen((o) => !o); setPlanning(false); setConfirmKey(''); return; }
    if (row.sensitive && confirmKey !== row.key) { setConfirmKey(row.key); return; }
    void apply(row);
  };

  return createPortal(
    <div data-testid="founder-switches-modal" className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-lg" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0A0A0A] border border-[#D4AF37]/40 p-5 space-y-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#D4AF37]">Mes interrupteurs</h3>
          <button type="button" onClick={onClose} aria-label="Fermer" data-testid="founder-switches-close" className="p-1.5 text-gray-300 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-[10px] text-gray-400">Même état partout : ce que tu changes ici vaut pour l'application et le site de test.</p>
        {error && <p className="text-[11px] text-red-400 font-bold">{error}</p>}
        {msg && <p data-testid="founder-switches-msg" className="text-[11px] text-emerald-400">{msg}</p>}
        {!rows && !error && <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin" /></div>}
        {rows?.map((r) => (
          <div key={r.key} className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${r.value ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-white/5 border-white/10'}`}>
            <div className="min-w-0">
              <p className="text-xs font-black">{r.label}</p>
              <p className="text-[10px] text-gray-400">{confirmKey === r.key ? 'Appuie encore pour confirmer.' : r.help}</p>
            </div>
            <button
              type="button" role="switch" aria-checked={r.value}
              data-testid={`switch-${r.key}`}
              disabled={busyKey === r.key}
              onClick={() => onTap(r)}
              className={`shrink-0 min-w-[72px] min-h-[36px] px-3 rounded-full text-[11px] font-black cursor-pointer disabled:opacity-50 ${confirmKey === r.key ? 'bg-amber-400 text-black' : r.value ? 'bg-emerald-500 text-black' : 'bg-gray-600 text-white'}`}
            >
              {confirmKey === r.key ? 'CONFIRMER' : r.value ? 'ACTIVÉ' : 'COUPÉ'}
            </button>
            {r.key === 'maintenanceMode' && (
              <div className="w-full basis-full">
                {schedule && (
                  <p data-testid="maintenance-schedule-info" className="text-[10px] text-amber-300 mt-2">
                    Programmée : du {fmtDt(schedule.startAt)} au {fmtDt(schedule.endAt)}{' '}
                    <button type="button" onClick={clearSchedule} data-testid="maintenance-schedule-clear" className="underline cursor-pointer">annuler</button>
                  </p>
                )}
                {maintOpen && !planning && (
                  <div data-testid="maintenance-choice" className="mt-2 grid grid-cols-3 gap-2">
                    <button type="button" data-testid="maintenance-now" disabled={busyKey === 'maintenanceMode'} onClick={() => apply(r)} className="min-h-[40px] rounded-lg bg-amber-400 text-black text-[11px] font-black cursor-pointer">{r.value ? 'Couper' : 'Confirmer'}</button>
                    {!r.value && <button type="button" data-testid="maintenance-plan" onClick={() => setPlanning(true)} className="min-h-[40px] rounded-lg bg-white/10 text-white text-[11px] font-black cursor-pointer">Programmer</button>}
                    <button type="button" onClick={() => setMaintOpen(false)} className="min-h-[40px] rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer">Annuler</button>
                  </div>
                )}
                {maintOpen && planning && (
                  <div data-testid="maintenance-plan-form" className="mt-2 space-y-2">
                    <label className="block text-[10px] text-gray-400">Début
                      <input type="datetime-local" data-testid="maintenance-start" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="w-full mt-1 min-h-[40px] px-2 rounded-lg bg-white/10 border border-white/10 text-xs text-white" />
                    </label>
                    <label className="block text-[10px] text-gray-400">Fin
                      <input type="datetime-local" data-testid="maintenance-end" value={endAt} onChange={(e) => setEndAt(e.target.value)} className="w-full mt-1 min-h-[40px] px-2 rounded-lg bg-white/10 border border-white/10 text-xs text-white" />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" data-testid="maintenance-plan-save" disabled={busyKey === 'maintenanceMode'} onClick={saveSchedule} className="min-h-[40px] rounded-lg bg-emerald-500 text-black text-[11px] font-black cursor-pointer">Programmer</button>
                      <button type="button" onClick={() => setPlanning(false)} className="min-h-[40px] rounded-lg bg-white/10 text-white text-[11px] font-bold cursor-pointer">Retour</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
};
