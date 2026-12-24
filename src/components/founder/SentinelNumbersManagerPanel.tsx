import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Hash, RefreshCw, Check, X, Search, Clock } from 'lucide-react';
import { auth } from '../../config/firebase';

/**
 * Espace Fondateur : numéros de Sentinelle (3 chiffres).
 * - demandes des Sentinelles : accepter (prix en JETONS, réservation 48 h) ou refuser ;
 * - numéros déjà attribués.
 * Tous les prix sont en jetons.
 */
interface Owner { number: string; uid: string | null; source: string; category: string | null; assignedAt: string | null }
interface Req { id: string; applicantUid: string; requestedNumber: string; category: string | null; message?: string; status: string; proposedPriceTokens: number; priceTokens?: number; expirationDate?: string; reason?: string; createdAt: string }

async function api(path: string, init?: RequestInit) {
  const token = await auth?.currentUser?.getIdToken();
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
}

const SOURCE_LABEL: Record<string, string> = { random_free: 'Hasard (gratuit)', purchase: 'Acheté', request: 'Sur demande', founder: 'Fondateur' };
const STATUS_LABEL: Record<string, string> = { PENDING: 'En attente', ACCEPTED: 'Acceptée', REJECTED: 'Refusée', COMPLETED: 'Payée', };

export const SentinelNumbersManagerPanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [requests, setRequests] = useState<Req[]>([]);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'PENDING' | 'ALL'>('PENDING');

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api('/api/admin/sentinel-numbers/overview');
    if (r.ok) {
      setOwners(r.body.owners || []); setRequests(r.body.requests || []); setFavoriteCount(r.body.favoriteCount || 0); setMsg('');
    } else setMsg(r.body?.error || 'Chargement impossible.');
    setLoading(false);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const process = async (rq: Req, action: 'ACCEPT' | 'REJECT') => {
    let reason = '';
    if (action === 'REJECT') { const v = window.prompt('Motif du refus (facultatif, visible par la Sentinelle) :'); if (v === null) return; reason = v; }
    const priceTokens = Number(prices[rq.id] ?? rq.proposedPriceTokens);
    if (action === 'ACCEPT' && (!Number.isFinite(priceTokens) || priceTokens < 0)) { setMsg('Prix en jetons invalide.'); return; }
    setBusyId(rq.id);
    const r = await api('/api/admin/sentinel-numbers/process-request', { method: 'POST', body: JSON.stringify({ requestId: rq.id, action, priceTokens, reason }) });
    setBusyId('');
    if (r.ok) { setMsg(action === 'ACCEPT' ? `Numéro ${rq.requestedNumber} réservé 48 h.` : 'Demande refusée.'); onNotify?.(`Numéro Sentinelle ${rq.requestedNumber} : ${action === 'ACCEPT' ? 'accepté' : 'refusé'}`); load(); }
    else setMsg(r.body?.error || 'Action impossible.');
  };

  const shownReq = useMemo(() => requests.filter(r => filter === 'ALL' || r.status === 'PENDING'), [requests, filter]);
  const shownOwners = useMemo(() => owners.filter(o => !q.trim() || o.number.includes(q.trim())), [owners, q]);
  const pending = requests.filter(r => r.status === 'PENDING').length;

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-[#0A0A0A] space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider font-serif flex items-center gap-2 text-[#A98720] dark:text-[#D4AF37]"><Hash className="w-4 h-4" />Numéros de Sentinelle</h3>
          <button type="button" onClick={load} disabled={loading} className="min-h-[36px] px-3 rounded-xl border border-[#D4AF37]/40 text-xs font-bold flex items-center gap-1"><RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Actualiser</button>
        </div>
        <p className="text-[11px] text-gray-600 dark:text-gray-400">{owners.length} numéro(s) attribué(s) · {pending} demande(s) en attente · {favoriteCount} numéros favoris payants. Tous les prix sont en jetons.</p>
        {msg && <p className="text-[11px] font-bold text-[#A98720] dark:text-[#D4AF37]">{msg}</p>}
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase">Demandes des Sentinelles</h4>
          <div className="flex gap-1">
            {(['PENDING', 'ALL'] as const).map(f => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`px-3 min-h-[32px] rounded-full text-[11px] font-bold border ${filter === f ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700'}`}>{f === 'PENDING' ? 'En attente' : 'Toutes'}</button>
            ))}
          </div>
        </div>
        {shownReq.length === 0 && <div className="p-4 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-xs text-gray-500 text-center">Aucune demande.</div>}
        {shownReq.map(rq => (
          <div key={rq.id} className="p-3 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0A0A0A] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-black font-mono">{rq.requestedNumber}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rq.status === 'PENDING' ? 'bg-amber-500/20 text-amber-600' : rq.status === 'ACCEPTED' ? 'bg-emerald-500/20 text-emerald-600' : 'bg-gray-500/20 text-gray-500'}`}>{STATUS_LABEL[rq.status] || rq.status}</span>
            </div>
            <div className="text-[11px] text-gray-500">Sentinelle {rq.applicantUid.slice(0, 6)}… · {new Date(rq.createdAt).toLocaleString('fr-FR')}{rq.category ? ` · catégorie ${rq.category}` : ' · numéro ordinaire'}</div>
            {rq.message && <div className="p-2 rounded-xl bg-gray-50 dark:bg-black/40 text-[11px]">« {rq.message} »</div>}
            {rq.status === 'ACCEPTED' && <div className="text-[11px] flex items-center gap-1 text-emerald-600"><Clock className="w-3 h-3" />{rq.priceTokens} jetons · réservé jusqu'au {rq.expirationDate ? new Date(rq.expirationDate).toLocaleString('fr-FR') : ''}</div>}
            {rq.status === 'REJECTED' && rq.reason && <div className="text-[11px] text-gray-500">Motif : {rq.reason}</div>}
            {rq.status === 'PENDING' && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-bold">Prix (jetons)</label>
                <input type="number" min={0} value={prices[rq.id] ?? String(rq.proposedPriceTokens)} onChange={e => setPrices(p => ({ ...p, [rq.id]: e.target.value }))} className="w-24 min-h-[40px] px-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm" />
                <button type="button" disabled={busyId === rq.id} onClick={() => process(rq, 'ACCEPT')} className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-black font-black flex items-center gap-1 disabled:opacity-50"><Check className="w-4 h-4" />Accepter (48 h)</button>
                <button type="button" disabled={busyId === rq.id} onClick={() => process(rq, 'REJECT')} className="min-h-[40px] px-3 rounded-xl border border-red-400 text-red-500 font-bold flex items-center gap-1 disabled:opacity-50"><X className="w-4 h-4" />Refuser</button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase">Numéros attribués</h4>
          <div className="relative"><Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" /><input value={q} onChange={e => setQ(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Chercher…" className="w-28 min-h-[36px] pl-7 pr-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-xs" /></div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[45vh] overflow-y-auto">
          {shownOwners.map(o => (
            <div key={o.number} className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 text-center">
              <div className="font-black font-mono text-sm">{o.number}</div>
              <div className="text-[10px] text-gray-500">{SOURCE_LABEL[o.source] || o.source || '—'}</div>
            </div>
          ))}
          {shownOwners.length === 0 && <div className="col-span-full text-center text-xs text-gray-500 py-3">Aucun numéro.</div>}
        </div>
      </section>
    </div>
  );
};
