import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Tag, Percent, Banknote, RefreshCw, Power, Handshake } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';

async function adminApi<T = any>(method: 'GET' | 'POST', path: string, body?: any): Promise<{ ok: boolean; data: T & { error?: string; message?: string } }> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    const res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data: any = await res.json().catch(() => ({}));
    return { ok: res.ok && data?.success !== false, data };
  } catch {
    return { ok: false, data: { error: 'Connexion impossible. Réessaie.' } as any };
  }
}

const card = 'p-4 rounded-2xl bg-white dark:bg-[#0B0F19] border border-[#E5E0D5] dark:border-white/10 space-y-3';
const inputCls = 'w-full px-3 py-2.5 rounded-xl bg-[#FBF9F4] dark:bg-black/40 border border-[#E5E0D5] dark:border-white/15 text-sm text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]';
const btnCls = 'px-4 min-h-[42px] rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs disabled:opacity-40 cursor-pointer active:scale-95 transition';
const fmtXof = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} F`;

/** Codes promo : création, liste, activation / désactivation (le serveur valide tout). */
export const PromoCodesPanel: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'pct' | 'xof'>('pct');
  const [value, setValue] = useState('');
  const [maxUses, setMaxUses] = useState('100');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await adminApi<{ items: any[] }>('GET', '/api/admin/promo-codes');
    if (r.ok) setItems(r.data.items || []);
    else setMsg({ ok: false, text: r.data.message || r.data.error || 'Liste impossible à charger.' });
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const v = Number(value);
    const r = await adminApi('POST', '/api/admin/promo-codes', {
      code,
      ...(kind === 'pct' ? { discountPercentage: v } : { discountXof: v }),
      maxUses: Number(maxUses),
      ...(expires ? { expiresAt: new Date(expires + 'T23:59:59').toISOString() } : {}),
    });
    setBusy(false);
    setMsg({ ok: r.ok, text: r.data.message || r.data.error || (r.ok ? 'Créé.' : 'Échec.') });
    if (r.ok) { setCode(''); setValue(''); setExpires(''); load(); }
  };

  const toggle = async (c: any) => {
    const r = await adminApi('POST', `/api/admin/promo-codes/${encodeURIComponent(c.id)}/active`, { active: !c.active });
    if (!r.ok) setMsg({ ok: false, text: r.data.error || 'Échec.' });
    load();
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex items-center gap-2 text-sm font-black text-[#171513] dark:text-white"><Tag className="w-4 h-4 text-[#D4AF37]" /> Créer un code promo</div>
        <p className="text-[11px] text-[#57524D] dark:text-gray-400">Le citoyen le tape à l'achat d'un abonnement Famille. Un code ne peut être utilisé qu'une fois par personne.</p>
        <form onSubmit={create} className="grid gap-2 sm:grid-cols-2">
          <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code (ex : BIENVENUE10)" maxLength={32} autoCapitalize="characters" />
          <div className="flex gap-2">
            <select className={inputCls + ' max-w-[130px]'} value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <option value="pct">En %</option>
              <option value="xof">En francs</option>
            </select>
            <input className={inputCls} value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder={kind === 'pct' ? 'Ex : 10' : 'Ex : 500'} />
          </div>
          <input className={inputCls} value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Nombre d'utilisations max" />
          <input className={inputCls} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} aria-label="Date d'expiration (facultative)" />
          <button type="submit" disabled={busy || !code.trim() || !value} className={btnCls + ' sm:col-span-2'}>{busy ? 'Création…' : 'Créer le code'}</button>
        </form>
        {msg && <div className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-rose-500'}`}>{msg.text}</div>}
      </div>

      <div className={card}>
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-[#171513] dark:text-white">Codes existants ({items.length})</div>
          <button type="button" onClick={load} className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer" aria-label="Actualiser"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {!loading && items.length === 0 && <p className="text-xs text-gray-500">Aucun code pour le moment.</p>}
        <div className="space-y-2">
          {items.map((c) => {
            const expired = c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now();
            const used = Number(c.usesCount || 0);
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/[0.03] dark:bg-white/5">
                <div className="min-w-0">
                  <div className="font-mono font-black text-sm text-[#171513] dark:text-white flex items-center gap-1.5">
                    {c.id}
                    {c.discountPercentage > 0 ? <span className="inline-flex items-center text-[#8A6A12] dark:text-[#D4AF37]"><Percent className="w-3 h-3" />{c.discountPercentage}</span> : <span className="inline-flex items-center gap-0.5 text-[#8A6A12] dark:text-[#D4AF37]"><Banknote className="w-3 h-3" />{fmtXof(c.discountXof || 0)}</span>}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Utilisé {used}{c.maxUses ? ` / ${c.maxUses}` : ''}{c.expiresAt ? ` · expire le ${new Date(c.expiresAt).toLocaleDateString('fr-FR')}` : ''}{expired ? ' · EXPIRÉ' : ''}
                  </div>
                </div>
                <button type="button" onClick={() => toggle(c)} className={`shrink-0 px-3 min-h-[36px] rounded-xl text-[11px] font-extrabold border cursor-pointer flex items-center gap-1 ${c.active ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/50' : 'bg-rose-500/10 text-rose-600 dark:text-rose-300 border-rose-500/40'}`}>
                  <Power className="w-3.5 h-3.5" /> {c.active ? 'ACTIF' : 'ÉTEINT'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** Commissions : enregistrer la part d'AfriSOS sur un paiement d'un prestataire + voir ce qui reste dû. */
export const CommissionsPanel: React.FC = () => {
  const [partners, setPartners] = useState<any[]>([]);
  const [dues, setDues] = useState<any[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('10');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Clé anti-doublon : change seulement après un succès, donc un double clic ne compte qu'une fois
  const keyRef = useRef<string>(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);

  useEffect(() => {
    if (!db) return;
    const u1 = onSnapshot(collection(db, 'partners'), (s) => setPartners(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(collection(db, 'partnerDues'), (s) => setDues(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); };
  }, []);

  const selected = useMemo(() => partners.find((p) => (p.partnerId || p.id) === partnerId), [partners, partnerId]);
  const amountN = Number(amount) || 0;
  const rateN = Number(rate);
  const commission = Math.round((amountN * (Number.isFinite(rateN) ? rateN : 0)) / 100);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !partnerId || amountN <= 0) return;
    const name = selected?.businessName || selected?.displayName || partnerId;
    if (!window.confirm(`Enregistrer ${fmtXof(commission)} pour AfriSOS et ${fmtXof(amountN - commission)} dus à « ${name} » ?`)) return;
    setBusy(true);
    setMsg(null);
    const r = await adminApi('POST', '/api/admin/commissions', { partnerId, partnerName: name, totalAmount: amountN, commissionRate: rateN, idempotencyKey: keyRef.current });
    setBusy(false);
    setMsg({ ok: r.ok, text: r.data.message || r.data.error || (r.ok ? 'Enregistré.' : 'Échec.') });
    if (r.ok) { setAmount(''); keyRef.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; }
  };

  const totalDue = dues.reduce((s, d) => s + Number(d.amountDue || 0), 0);

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex items-center gap-2 text-sm font-black text-[#171513] dark:text-white"><Handshake className="w-4 h-4 text-[#D4AF37]" /> Enregistrer une commission</div>
        <p className="text-[11px] text-[#57524D] dark:text-gray-400">Indique le montant payé au prestataire : la part d'AfriSOS entre dans le grand livre, le reste s'ajoute à ce qui lui est dû.</p>
        <form onSubmit={submit} className="grid gap-2 sm:grid-cols-2">
          <select className={inputCls + ' sm:col-span-2'} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">Choisis un prestataire…</option>
            {partners.map((p) => <option key={p.id} value={p.partnerId || p.id}>{p.businessName || p.displayName || p.id}</option>)}
          </select>
          <input className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Montant total (en francs)" />
          <input className={inputCls} value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="Commission en %" />
          {amountN > 0 && <div className="sm:col-span-2 text-xs text-[#57524D] dark:text-gray-300">AfriSOS : <b>{fmtXof(commission)}</b> · Prestataire : <b>{fmtXof(amountN - commission)}</b></div>}
          <button type="submit" disabled={busy || !partnerId || amountN <= 0 || !(rateN >= 0 && rateN <= 100)} className={btnCls + ' sm:col-span-2'}>{busy ? 'Enregistrement…' : 'Enregistrer la commission'}</button>
        </form>
        {msg && <div className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-rose-500'}`}>{msg.text}</div>}
      </div>

      <div className={card}>
        <div className="text-sm font-black text-[#171513] dark:text-white">Dû aux prestataires · total {fmtXof(totalDue)}</div>
        {dues.length === 0 && <p className="text-xs text-gray-500">Rien d'enregistré pour le moment.</p>}
        <div className="space-y-2">
          {dues.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-3 rounded-xl bg-black/[0.03] dark:bg-white/5 text-sm">
              <span className="font-bold text-[#171513] dark:text-white truncate">{d.partnerName || d.id}</span>
              <span className="font-mono font-black text-[#8A6A12] dark:text-[#D4AF37] shrink-0">{fmtXof(Number(d.amountDue || 0))}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
