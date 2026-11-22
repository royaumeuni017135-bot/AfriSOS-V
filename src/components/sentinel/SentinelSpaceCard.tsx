import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { Shield, Pencil, Check, Coins, X } from 'lucide-react';
import { AvatarShopModal } from '../Avatars/AvatarShopModal';
import { WATCHER_NUMBER_CATEGORIES, type WatcherNumberCategory } from '../../config/watcherNumbersConfig';

interface Identity { name: string; number: string; publicName: string; balance: number; isFounder?: boolean }
interface AvatarOpt { id: string; label: string; url: string }
interface ShopItem { number: string; category: WatcherNumberCategory; priceXof: number; priceTokens: number }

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
export const SentinelSpaceCard: React.FC = () => {
  const [id, setId] = useState<Identity | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [shopOpen, setShopOpen] = useState(false);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [robots, setRobots] = useState<AvatarOpt[]>([]);
  const [owned, setOwned] = useState<{ id: string; name: string; previewUrl: string }[]>([]);
  const [avatarId, setAvatarId] = useState('none');
  const [avatarShopOpen, setAvatarShopOpen] = useState(false);
  const [cat, setCat] = useState<WatcherNumberCategory | 'all'>('all');

  const load = useCallback(async () => {
    const r = await api('/api/sentinel/identity');
    if (r.ok) { setId(r.body); setError(''); if (!r.body.name) setEditing(true); }
    else setError(r.body?.error || 'Espace indisponible.');
  }, []);
  const loadAvatars = useCallback(async () => {
    const r = await api('/api/sentinel/avatars');
    if (r.ok) { setRobots(r.body.robots || []); setOwned(r.body.owned || []); setAvatarId(r.body.currentId || 'none'); }
  }, []);
  useEffect(() => { load(); loadAvatars(); }, [load, loadAvatars]);

  const pickAvatar = async (aid: string) => {
    setBusy(true); setMsg('');
    const r = await api('/api/sentinel/avatar', { method: 'POST', body: JSON.stringify({ avatarId: aid }) });
    setBusy(false);
    if (r.ok) { setAvatarId(aid); setMsg('Avatar public enregistré.'); } else setMsg(r.body?.error || 'Erreur.');
  };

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

  const shown = useMemo(() => items.filter(i => cat === 'all' || i.category === cat), [items, cat]);

  if (error) return <div className="p-4 rounded-2xl border border-gray-200 dark:border-gray-800 text-xs text-gray-500">{error}</div>;
  if (!id) return <div className="p-4 text-xs text-gray-500">Chargement…</div>;

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#D4AF37]/40 shadow-xl space-y-4 text-xs">
      <div className="flex items-center gap-2 text-[#D4AF37]">
        <Shield className="w-5 h-5" />
        <h3 className="text-xs font-black uppercase tracking-wider font-serif">Mon espace Sentinelle</h3>
      </div>

      <div className="p-4 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800 space-y-1">
        <div className="text-[10px] uppercase font-bold text-gray-500">Mon nom public</div>
        <div className="text-lg font-black text-gray-900 dark:text-white">{id.publicName || `S-…-${id.number}`}</div>
        <div className="text-[11px] text-gray-500">Numéro {id.number} · Solde {id.balance} jetons</div>
      </div>

      {editing && (
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300">Choisis ton nom (2 à 14 lettres/chiffres)</label>
          <div className="flex gap-2">
            <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={14} placeholder="ex. awa"
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm" />
            <button disabled={busy || draft.trim().length < 2} onClick={saveName}
              className="min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-black font-black flex items-center gap-1 disabled:opacity-50"><Check className="w-4 h-4" />Valider</button>
            {id.name && <button onClick={() => setEditing(false)} className="min-h-[44px] px-3 rounded-xl border border-gray-300 dark:border-gray-700"><X className="w-4 h-4" /></button>}
          </div>
          <div className="text-[10px] text-gray-500">Aperçu : S-{draft.trim().toLowerCase() || '…'}-{id.number}</div>
        </div>
      )}
      {!editing && (
        <button onClick={() => { setDraft(id.name); setEditing(true); }}
          className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1"><Pencil className="w-4 h-4" />Modifier mon nom</button>
      )}
      <button onClick={openShop}
        className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black font-black flex items-center justify-center gap-1"><Coins className="w-4 h-4" />Changer mon numéro</button>

      <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-800/80">
        <div className="flex items-center justify-between">
          <span className="font-bold text-gray-700 dark:text-gray-300">Avatar public de Sentinelle</span>
          <span className="text-[10px] text-gray-400">Jamais ta vraie photo</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[{ id: 'none', label: 'Aucun', url: '' }, ...robots, ...owned.map(o => ({ id: o.id, label: o.name, url: o.previewUrl }))].map(a => (
            <button key={a.id} disabled={busy} onClick={() => pickAvatar(a.id)}
              className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl border ${avatarId === a.id ? 'bg-[#D4AF37]/20 border-[#D4AF37]' : 'border-gray-200 dark:border-gray-800'}`}>
              <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-900 flex items-center justify-center text-white text-[10px]">
                {a.url ? <img src={a.url} alt={a.label} className="w-full h-full object-cover" /> : '∅'}
              </div>
              <span className="text-[9px] font-bold text-center leading-tight">{a.label}</span>
            </button>
          ))}
        </div>
        <button onClick={() => setAvatarShopOpen(true)}
          className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1"><Coins className="w-4 h-4" />Acheter un avatar 3D</button>
      </div>

      {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}

      {shopOpen && (
        <div className="space-y-2 border-t border-gray-200 dark:border-gray-800 pt-3">
          <div className="flex items-center justify-between">
            <div className="font-black">Numéros favoris (payants)</div>
            <button onClick={() => setShopOpen(false)} className="text-gray-500"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(['all', ...Object.keys(WATCHER_NUMBER_CATEGORIES)] as const).map(c => (
              <button key={c} onClick={() => setCat(c as any)}
                className={`px-3 min-h-[36px] rounded-full whitespace-nowrap text-[11px] font-bold border ${cat === c ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700'}`}>
                {c === 'all' ? 'Tous' : WATCHER_NUMBER_CATEGORIES[c as WatcherNumberCategory].emoji + ' ' + WATCHER_NUMBER_CATEGORIES[c as WatcherNumberCategory].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto">
            {shown.map(it => (
              <button key={it.number} disabled={busy} onClick={() => buy(it)}
                className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 text-center hover:border-[#D4AF37] disabled:opacity-50">
                <div className="font-black text-sm">{it.number}</div>
                <div className="text-[10px] text-gray-500">{it.priceTokens} jetons</div>
              </button>
            ))}
            {shown.length === 0 && <div className="col-span-3 text-gray-500 text-center py-4">Aucun numéro disponible ici.</div>}
          </div>
          <div className="text-[10px] text-gray-500">Les numéros ordinaires sont gratuits et attribués au hasard. Seuls les favoris s'achètent.</div>
        </div>
      )}
      <AvatarShopModal isOpen={avatarShopOpen} onClose={() => { setAvatarShopOpen(false); loadAvatars(); }} currentUserId={getAuth().currentUser?.uid || ''} isFounder={!!id.isFounder} />
    </div>
  );
};
