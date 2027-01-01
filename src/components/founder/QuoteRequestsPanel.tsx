import React, { useEffect, useState } from 'react';
import { fetchQuoteRequests, setQuoteRequestStatus, type ProQuoteRequest } from '../../services/proBusinessService';

/** Fondateur : demandes d'offre sur mesure envoyées par les entreprises. */
export const QuoteRequestsPanel: React.FC = () => {
  const [items, setItems] = useState<ProQuoteRequest[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => {
    fetchQuoteRequests().then((r) => { setItems(r); setErr(''); }).catch((e) => setErr(e?.message || 'Échec du chargement.'));
  };
  useEffect(load, []);
  const toggle = async (q: ProQuoteRequest) => {
    try {
      await setQuoteRequestStatus(q.id, q.status === 'done' ? 'new' : 'done');
      load();
    } catch (e: any) {
      setErr(e?.message || 'Échec de la mise à jour.');
    }
  };
  const open = (items || []).filter((q) => q.status !== 'done').length;
  return (
    <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-3 min-w-0" data-testid="founder-quote-requests">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-black text-[#171513] dark:text-white">Devis sur mesure (entreprises)</h2>
        <span className="px-2.5 py-1 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#D4AF37]/30 text-xs font-mono font-bold text-[#8A6A12] dark:text-amber-400">{open} nouvelle(s)</span>
      </div>
      {err && <p className="text-xs font-bold text-red-600">{err}</p>}
      {items && items.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Aucune demande pour le moment.</p>}
      {(items || []).map((q) => (
        <div key={q.id} className={`p-3 rounded-2xl border space-y-1 ${q.status === 'done' ? 'border-gray-200 dark:border-gray-800 opacity-70' : 'border-[#D4AF37]/50'}`} data-testid={`founder-quote-${q.id}`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-black text-[#171513] dark:text-white break-words min-w-0">{q.businessName || q.businessId}</span>
            <span className="text-[11px] text-[#57524D] dark:text-slate-400 shrink-0">{String(q.createdAt || '').slice(0, 10)}</span>
          </div>
          <p className="text-xs text-[#171513] dark:text-slate-200 whitespace-pre-wrap break-words">{q.need}</p>
          <p className="text-xs text-[#57524D] dark:text-slate-400">Véhicules : {q.vehicles || '—'} · Personnes : {q.people || '—'}</p>
          <p className="text-xs font-bold text-[#171513] dark:text-white break-words">Contact : {q.contact}{q.requesterEmail ? ` · ${q.requesterEmail}` : ''}</p>
          <button type="button" onClick={() => toggle(q)} className="mt-1 px-3 py-1.5 rounded-xl border border-[#D4AF37]/60 text-xs font-black text-[#8A6A12] dark:text-[#D4AF37] min-h-[36px]" data-testid={`founder-quote-toggle-${q.id}`}>
            {q.status === 'done' ? 'Remettre en nouvelle' : 'Marquer traitée'}
          </button>
        </div>
      ))}
    </div>
  );
};
