import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAuth } from 'firebase/auth';
import { Shield, Pencil, Check, Coins, X } from 'lucide-react';
import { PublicAvatarPicker } from './PublicAvatarPicker';
import { useOptionalAuth } from '../../context/AuthContext';
import { DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../../utils/publicIdentity';
import { WATCHER_NUMBER_CATEGORIES, type WatcherNumberCategory } from '../../config/watcherNumbersConfig';

interface Identity { name: string; number: string; publicName: string; balance: number; isFounder?: boolean }
interface MyReq { id: string; number: string; status: string; priceTokens: number | null; expirationDate: string | null; reason: string | null }
interface ShopItem { number: string; category: WatcherNumberCategory; priceXof: number; priceTokens: number; reserved?: boolean }

async function api(path: string, init?: RequestInit) {
  const token = await getAuth().currentUser?.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) }
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

/** Espace Sentinelle : nom public S-<nom>-<NNN>. Nom modifiable librement ; numéro modifiable uniquement en payant. */
export const SentinelSpaceCard: React.FC<{ collapsible?: boolean }> = ({ collapsible = false }) => {
  const [open, setOpen] = useState(!collapsible);
  const authCtx = useOptionalAuth();
  const previewAvatar: string = (authCtx?.user as any)?.sentinelAvatar || DEFAULT_NEUTRAL_PUBLIC_AVATAR;
  const [id, setId] = useState<Identity | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [shopOpen, setShopOpen] = useState(false);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [cat, setCat] = useState<WatcherNumberCategory | 'all'>('all');
  const [reqOpen, setReqOpen] = useState(false);
  const [reqNumber, setReqNumber] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [myReqs, setMyReqs] = useState<MyReq[]>([]);

  const load = useCallback(async () => {
    const r = await api('/api/sentinel/identity');
    if (r.ok) { setId(r.body); setError(''); if (!r.body.name) setEditing(true); }
    else setError(r.body?.error || 'Espace indisponible.');
  }, []);
  useEffect(() => { load(); }, [load]);

  const saveName = async () => {
    setBusy(true); setMsg('');
    const r = await api('/api/sentinel/identity/name', { method: 'POST', body: JSON.stringify({ name: draft }) });
    setBusy(false);
    if (r.ok) { setEditing(false); setMsg('Nom enregistré.'); load(); } else setMsg(r.body?.error || 'Erreur.');
  };

  const openShop = async () => {
    setShopOpen(true); setMsg('');
    const r = await api('/api/sentinel/numbers/shop');
    if (r.ok) { setItems(r.body.items || []); setId(i => i ? { ...i, balance: r.body.balance } : i); } else setMsg(r.body?.error || 'Boutique indisponible.');
  };

  const buy = async (it: ShopItem) => {
    if (id?.isFounder) { setMsg('Fondateur : ton numéro est le 001, il ne change pas.'); return; }
    if (!window.confirm(`Acheter le numéro ${it.number} pour ${it.priceTokens} jetons ? Ton ancien numéro sera libéré.`)) return;
    setBusy(true); setMsg('');
    const r = await api('/api/sentinel/numbers/purchase', {
      method: 'POST',
      body: JSON.stringify({ number: it.number, expectedPriceTokens: it.priceTokens, idempotencyKey: `${it.number}-${Date.now()}` })
    });
    setBusy(false);
    if (r.ok) { setMsg(`Numéro ${it.number} à toi !`); setShopOpen(false); load(); }
    else setMsg(r.status === 402 ? `Il te manque ${r.body.missingTokens} jetons.` : (r.body?.error || 'Achat impossible.'));
  };

  const loadMyReqs = useCallback(async () => {
    const r = await api('/api/sentinel/numbers/my-requests');
    if (r.ok) setMyReqs(r.body.items || []);
  }, []);
  const openReq = async () => { setReqOpen(true); setMsg(''); loadMyReqs(); };
  const sendReq = async () => {
    if (id?.isFounder) { setMsg('Fondateur : ton numéro est le 001, il ne change pas.'); return; }
    setBusy(true); setMsg('');
    const r = await api('/api/sentinel/numbers/request', { method: 'POST', body: JSON.stringify({ number: reqNumber, message: reqNote }) });
    setBusy(false);
    if (r.ok) { setMsg(`Demande du ${r.body.number} envoyée. Le Fondateur te répond ici.`); setReqNumber(''); setReqNote(''); loadMyReqs(); }
    else setMsg(r.body?.error || 'Demande impossible.');
  };
  const payReq = async (rq: MyReq) => {
    if (!window.confirm(`Payer le numéro ${rq.number} : ${rq.priceTokens} jetons ? Ton ancien numéro sera libéré.`)) return;
    setBusy(true); setMsg('');
    const r = await api('/api/sentinel/numbers/claim', { method: 'POST', body: JSON.stringify({ requestId: rq.id, idempotencyKey: `${rq.id}-${Date.now()}` }) });
    setBusy(false);
    if (r.ok) { setMsg(`Numéro ${rq.number} à toi !`); loadMyReqs(); load(); }
    else setMsg(r.status === 402 ? `Il te manque ${r.body.missingTokens} jetons.` : (r.body?.error || 'Paiement impossible.'));
  };

  const shown = useMemo(() => items.filter(i => cat === 'all' || i.category === cat), [items, cat]);

  if (error) return <div className="p-4 rounded-2xl border border-gray-200 dark:border-gray-800 text-xs text-gray-500">{error}</div>;
  if (!id) return <div className="p-4 text-xs text-gray-500">Chargement…</div>;

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/40 shadow-xl space-y-4 text-xs">
      <button type="button" onClick={() => collapsible && setOpen(v => !v)} aria-expanded={open}
        className={`w-full flex items-center gap-2 text-[#D4AF37] text-left ${collapsible ? 'min-h-[36px]' : 'cursor-default'}`}>
        <img src={previewAvatar} alt="" className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 bg-gray-900 shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1 text-xs font-black uppercase tracking-wider font-serif"><Shield className="w-3.5 h-3.5" />Mon espace Sentinelle</span>
          <span className="block text-[11px] font-bold text-gray-700 dark:text-gray-300 normal-case tracking-normal truncate">{id.publicName || `S-…-${id.number}`}</span>
        </span>
        {collapsible && <svg className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>}
      </button>
      {open && (<>

      <div className="p-4 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 space-y-1">
        <div className="text-[10px] uppercase font-bold text-gray-500">Mon nom public</div>
        <div className="text-lg font-black text-gray-900 dark:text-white">{id.publicName || `S-…-${id.number}`}</div>
        <div className="text-[11px] text-gray-500">Numéro {id.number} · Solde {id.balance} jetons</div>
      </div>

      {editing && (
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Choisis ton nom (2 à 14 lettres, sans chiffre)</label>
          <div className="flex gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (!busy && draft.trim().length >= 2) saveName(); } }} maxLength={30} placeholder="ex. Awa"
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm" />
            <button type="button" disabled={busy || draft.trim().length < 2} onClick={saveName}
              className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black font-black flex items-center gap-1 disabled:opacity-50"><Check className="w-4 h-4" />Valider</button>
            {id.name && <button type="button" onClick={() => setEditing(false)} className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700"><X className="w-4 h-4" /></button>}
          </div>
          <div className="text-[10px] text-gray-500">Aperçu : S-{draft.trim() || '…'}-{id.number}</div>
        </div>
      )}
      {!editing && (
        <button type="button" onClick={() => { setDraft(id.name); setEditing(true); }}
          className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1"><Pencil className="w-4 h-4" />Modifier mon nom</button>
      )}
      <button type="button" onClick={openShop}
        className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black flex items-center justify-center gap-1"><Coins className="w-4 h-4" />Acheter un numéro</button>
      <button type="button" onClick={openReq}
        className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1"><Shield className="w-4 h-4" />Demander un numéro précis</button>

      {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}

      <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-800/80">
        <div className="flex items-center justify-between">
          <span className="font-bold text-gray-700 dark:text-gray-300">Avatar public de Sentinelle</span>
          <span className="text-[10px] text-gray-400">Jamais ta vraie photo</span>
        </div>
        <PublicAvatarPicker scope="sentinel" isFounder={!!id.isFounder} />
      </div>


      {reqOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-black/75 backdrop-blur-md" onClick={() => setReqOpen(false)}>
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0a0a0a] border border-[#D4AF37]/40 p-4 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div><div className="font-black">Demander un numéro</div><div className="text-[11px] text-gray-500">Solde {id.balance} jetons</div></div>
              <button type="button" onClick={() => setReqOpen(false)} className="text-gray-500"><X className="w-4 h-4" /></button>
            </div>
            {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}
            <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Le numéro que tu veux (3 chiffres)</label>
            <input value={reqNumber} onChange={e => setReqNumber(e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" placeholder="ex : 777"
              className="w-full min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-lg font-mono tracking-widest" />
            <textarea value={reqNote} onChange={e => setReqNote(e.target.value.slice(0, 200))} placeholder="Un mot pour le Fondateur (facultatif)" rows={2}
              className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-xs" />
            <button type="button" disabled={busy || reqNumber.length !== 3} onClick={sendReq}
              className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-50">Envoyer ma demande</button>
            <div className="text-[10px] text-gray-500">Le Fondateur fixe le prix en jetons et te réserve le numéro 48 h. Une seule demande en attente à la fois.</div>
            {myReqs.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800/80">
                <div className="text-[11px] font-black uppercase">Mes demandes</div>
                {myReqs.map(rq => (
                  <div key={rq.id} className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-black font-mono">{rq.number}</div>
                      <div className="text-[10px] text-gray-500">
                        {rq.status === 'PENDING' ? 'En attente du Fondateur' : rq.status === 'ACCEPTED' ? `Acceptée : ${rq.priceTokens} jetons (réservée 48 h)` : rq.status === 'COMPLETED' ? 'Payée' : rq.status === 'EXPIRED' ? 'Réservation terminée' : `Refusée${rq.reason ? ' : ' + rq.reason : ''}`}
                      </div>
                    </div>
                    {rq.status === 'ACCEPTED' && <button type="button" disabled={busy} onClick={() => payReq(rq)} className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] text-black font-black text-[11px] disabled:opacity-50">Payer</button>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {shopOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 bg-black/75 backdrop-blur-md" onClick={() => setShopOpen(false)}>
<div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0a0a0a] border border-[#D4AF37]/40 p-4 space-y-3 shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-start justify-between">
            <div><div className="font-black">Acheter un numéro</div><div className="text-[11px] text-gray-500">Solde {id.balance} jetons</div></div>
            <button type="button" onClick={() => setShopOpen(false)} className="text-gray-500"><X className="w-4 h-4" /></button>
          </div>
          {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(['all', ...Object.keys(WATCHER_NUMBER_CATEGORIES)] as const).map(c => (
              <button type="button" key={c} onClick={() => setCat(c as any)}
                className={`px-3 min-h-[36px] rounded-full whitespace-nowrap text-[11px] font-bold border ${cat === c ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700'}`}>
                {(c === 'all' ? 'Tous' : WATCHER_NUMBER_CATEGORIES[c as WatcherNumberCategory].emoji + ' ' + WATCHER_NUMBER_CATEGORIES[c as WatcherNumberCategory].label) + ` (${items.filter(i => c === 'all' || i.category === c).length})`}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 max-h-[50vh] overflow-y-auto">
            {shown.map(it => (
              <button type="button" key={it.number} disabled={busy || it.reserved} onClick={() => buy(it)}
                className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 text-center hover:border-[#D4AF37] disabled:opacity-50">
                <div className="font-black text-sm">{it.number}</div>
                <div className="text-[10px] text-gray-500">{it.reserved ? 'Réservé' : `${it.priceTokens} jetons`}</div>
              </button>
            ))}
            {shown.length === 0 && <div className="col-span-3 text-gray-500 text-center py-4">Aucun numéro disponible ici.</div>}
          </div>
          <div className="text-[10px] text-gray-500">Les numéros ordinaires sont gratuits et attribués au hasard. Seuls les favoris s'achètent.</div>
        </div>
        </div>,
        document.body
      )}
      </>)}
    </div>
  );
};
