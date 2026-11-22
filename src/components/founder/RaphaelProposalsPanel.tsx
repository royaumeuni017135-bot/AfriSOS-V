import React, { useCallback, useEffect, useState } from 'react';
import { Lightbulb, RefreshCw, Check, X, Sparkles, Flag } from 'lucide-react';
import { auth } from '../../config/firebase';

type Status = 'PENDING' | 'APPROVED' | 'REJECTED' | 'DONE';
interface Proposal { id: string; type: string; title: string; detail: string; reason?: string; status: Status; createdAt?: string }

const TYPE_LABEL: Record<string, string> = { skill: 'Compétence', price: 'Prix / limite', answer: 'Réponse', other: 'Autre' };

async function api(method: 'GET' | 'POST', path: string, body?: any): Promise<{ ok: boolean; data: any }> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && data?.success !== false, data };
  } catch {
    return { ok: false, data: { error: 'Connexion impossible. Réessaie.' } };
  }
}

/** Raphaël propose, le Fondateur décide. Rien ne change dans l'application sans lui. */
export const RaphaelProposalsPanel: React.FC = () => {
  const [items, setItems] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<'PENDING' | 'APPROVED' | 'ARCHIVE'>('PENDING');

  const load = useCallback(async () => {
    setLoading(true);
    const r = await api('GET', '/api/admin/raphael/proposals');
    if (r.ok) setItems(r.data.items || []);
    else setMsg({ ok: false, text: r.data.error || 'Chargement impossible.' });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const generate = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await api('POST', '/api/admin/raphael/proposals/generate');
    setBusy(false);
    if (r.ok) {
      setMsg({ ok: true, text: r.data.created ? `Raphaël a fait ${r.data.created} proposition(s).` : (r.data.message || 'Pas de proposition pour le moment.') });
      setTab('PENDING');
      load();
    } else setMsg({ ok: false, text: r.data.error || 'Échec.' });
  };

  const decide = async (id: string, decision: 'APPROVED' | 'REJECTED' | 'DONE') => {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, status: decision } : p)));
    const r = await api('POST', `/api/admin/raphael/proposals/${encodeURIComponent(id)}/decision`, { decision });
    if (!r.ok) { setMsg({ ok: false, text: r.data.error || 'Échec.' }); load(); }
  };

  const shown = items.filter((p) => (tab === 'PENDING' ? p.status === 'PENDING' : tab === 'APPROVED' ? p.status === 'APPROVED' : p.status === 'REJECTED' || p.status === 'DONE'));
  const count = (s: Status) => items.filter((p) => p.status === s).length;
  const tabBtn = (id: typeof tab, label: string) => (
    <button type="button" onClick={() => setTab(id)} className={`px-3 min-h-[36px] rounded-xl text-[11px] font-mono font-extrabold border cursor-pointer ${tab === id ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-black/10 dark:border-white/10'}`}>{label}</button>
  );

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border-2 border-[#D4AF37] shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] tracking-wider px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30">Raphaël se développe · tu décides</span>
          <h2 className="text-base font-black text-[#171513] dark:text-white mt-1 flex items-center gap-2"><Lightbulb className="w-4 h-4 text-[#D4AF37]" /> Propositions de Raphaël</h2>
          <p className="text-xs text-[#3B3731] dark:text-gray-300 mt-1 max-w-xl">Raphaël relit un échantillon récent et anonyme de ses échanges, puis propose des améliorations. Rien n'est appliqué tout seul : tu acceptes ou tu refuses.</p>
        </div>
        <button type="button" onClick={generate} disabled={busy} className="shrink-0 px-4 min-h-[42px] rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer active:scale-95 transition">
          <Sparkles className={`w-4 h-4 ${busy ? 'animate-pulse' : ''}`} /> {busy ? 'Raphaël réfléchit…' : 'Demander à Raphaël'}
        </button>
      </div>

      {msg && <div className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-rose-500'}`}>{msg.text}</div>}

      <div className="flex items-center gap-2 flex-wrap">
        {tabBtn('PENDING', `À décider (${count('PENDING')})`)}
        {tabBtn('APPROVED', `Acceptées (${count('APPROVED')})`)}
        {tabBtn('ARCHIVE', `Archives (${count('REJECTED') + count('DONE')})`)}
        <button type="button" onClick={load} className="ml-auto p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer" aria-label="Actualiser"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      {!loading && shown.length === 0 && <p className="text-xs text-gray-500">Rien ici pour le moment.</p>}
      <div className="space-y-2">
        {shown.map((p) => (
          <div key={p.id} className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">{TYPE_LABEL[p.type] || 'Autre'}</span>
              <span className="text-sm font-black text-[#171513] dark:text-white">{p.title}</span>
            </div>
            <p className="text-xs text-[#3B3731] dark:text-gray-300">{p.detail}</p>
            {p.reason && <p className="text-[11px] text-gray-500 italic">Pourquoi : {p.reason}</p>}
            <div className="flex gap-2">
              {p.status === 'PENDING' && (
                <>
                  <button type="button" onClick={() => decide(p.id, 'APPROVED')} className="px-3 min-h-[36px] rounded-xl text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/50 flex items-center gap-1 cursor-pointer"><Check className="w-3.5 h-3.5" /> Accepter</button>
                  <button type="button" onClick={() => decide(p.id, 'REJECTED')} className="px-3 min-h-[36px] rounded-xl text-[11px] font-extrabold bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/40 flex items-center gap-1 cursor-pointer"><X className="w-3.5 h-3.5" /> Refuser</button>
                </>
              )}
              {p.status === 'APPROVED' && (
                <button type="button" onClick={() => decide(p.id, 'DONE')} className="px-3 min-h-[36px] rounded-xl text-[11px] font-extrabold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 flex items-center gap-1 cursor-pointer"><Flag className="w-3.5 h-3.5" /> Marquer comme fait</button>
              )}
              {(p.status === 'REJECTED' || p.status === 'DONE') && <span className="text-[11px] font-mono text-gray-500">{p.status === 'DONE' ? 'Fait' : 'Refusée'}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
