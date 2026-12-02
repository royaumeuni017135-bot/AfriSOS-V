import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { auth } from '../../config/firebase';

interface SwitchRow { key: string; label: string; help: string; value: boolean; sensitive: boolean }

async function call(method: 'GET' | 'POST', body?: unknown): Promise<any> {
  const u = auth?.currentUser;
  if (!u) throw new Error('Non connecté');
  const token = await u.getIdToken();
  const res = await fetch('/api/founder/switches', {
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

  const load = useCallback(async () => {
    setError('');
    try { setRows((await call('GET')).switches as SwitchRow[]); }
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

  const onTap = (row: SwitchRow) => {
    if (row.sensitive && confirmKey !== row.key) { setConfirmKey(row.key); return; }
    void apply(row);
  };

  return createPortal(
    <div data-testid="founder-switches-modal" className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" onClick={onClose}>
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
          <div key={r.key} className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${r.value ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-white/5 border-white/10'}`}>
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
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
};
