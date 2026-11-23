import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAuth } from 'firebase/auth';
import { Coins } from 'lucide-react';
import { AvatarShopModal } from '../Avatars/AvatarShopModal';

interface Opt { id: string; label: string; url: string }

async function api(path: string, init?: RequestInit) {
  const token = await getAuth().currentUser?.getIdToken();
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  return { ok: res.ok, body: await res.json().catch(() => ({})) };
}

/**
 * Avatar public (jamais la vraie photo) : « Aucun », robots gratuits, avatars 3D déjà achetés + accès à la boutique commune.
 * scope = 'sentinel' (espace Sentinelle) ou 'anonymity' (identité publique des citoyens).
 */
export const PublicAvatarPicker: React.FC<{ scope: 'sentinel' | 'anonymity'; showRobots?: boolean; isFounder?: boolean }> = ({ scope, showRobots = true, isFounder }) => {
  const base = scope === 'sentinel' ? '/api/sentinel/avatar' : '/api/anonymity/avatar';
  const [robots, setRobots] = useState<Opt[]>([]);
  const [owned, setOwned] = useState<{ id: string; name: string; previewUrl: string }[]>([]);
  const [current, setCurrent] = useState('none');
  const [shop, setShop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const r = await api(`${base}s`);
    if (r.ok) { setRobots(r.body.robots || []); setOwned(r.body.owned || []); setCurrent(r.body.currentId || 'none'); }
  }, [base]);
  useEffect(() => { load(); }, [load]);

  const pick = async (id: string) => {
    setBusy(true); setMsg('');
    const r = await api(base, { method: 'POST', body: JSON.stringify({ avatarId: id }) });
    setBusy(false);
    if (r.ok) { setCurrent(id); setMsg('Avatar public enregistré.'); } else setMsg(r.body?.error || 'Erreur.');
  };

  const list: Opt[] = [
    ...(showRobots ? [{ id: 'none', label: 'Aucun', url: '' }, ...robots] : []),
    ...owned.map(o => ({ id: o.id, label: o.name, url: o.previewUrl })),
  ];

  return (
    <div className="space-y-2 text-xs">
      {list.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-9 gap-1.5">
          {list.map(a => (
            <button key={a.id} type="button" disabled={busy} onClick={() => pick(a.id)}
              className={`flex flex-col items-center gap-0.5 p-1.5 rounded-xl border ${current === a.id ? 'bg-[#D4AF37]/20 border-[#D4AF37]' : 'border-gray-200 dark:border-gray-800'}`}>
              <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-900 flex items-center justify-center text-white text-[10px]">
                {a.url ? <img src={a.url} alt={a.label} className="w-full h-full object-cover" /> : '∅'}
              </div>
              <span className="text-[9px] font-bold text-center leading-tight">{a.label}</span>
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={() => setShop(true)}
        className="w-full min-h-[44px] rounded-xl border border-[#D4AF37]/50 font-black flex items-center justify-center gap-1">
        <Coins className="w-4 h-4" />Boutique d'avatars 3D
      </button>
      {msg && <div className="text-[11px] font-bold text-[#D4AF37]">{msg}</div>}
      {typeof document !== 'undefined' && createPortal(
      <AvatarShopModal isOpen={shop} onClose={() => { setShop(false); load(); }} currentUserId={getAuth().currentUser?.uid || ''}
        isFounder={!!isFounder} isSentinel={scope === 'sentinel'} />
      , document.body)}
    </div>
  );
};
