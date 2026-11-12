import React, { useEffect, useState } from 'react';
import { StyleService, CommunicationsService } from '../../services/communityService';
import { STYLE_CATALOG, STYLE_KINDS } from '../../shared/styleShop';

type Edition = { maxQuantity?: number; endsAt?: string };
const toLocalInput = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Centre Fondateur : ventes, prix, disponibilité et éditions limitées de la Boutique de style. */
export const StyleShopAdmin: React.FC = () => {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [disabled, setDisabled] = useState<string[]>([]);
  const [editions, setEditions] = useState<Record<string, { maxQuantity: string; endsAt: string }>>({});
  const [stats, setStats] = useState<Record<string, { sold: number; tokensSpent: number }>>({});
  const [totals, setTotals] = useState({ sold: 0, tokens: 0 });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStats = () => StyleService.founderStats().then((r) => {
    const m: Record<string, { sold: number; tokensSpent: number }> = {};
    r.items.forEach((i) => { m[i.itemId] = { sold: i.sold, tokensSpent: i.tokensSpent }; });
    setStats(m);
    setTotals({ sold: r.totalSold, tokens: r.totalTokens });
  }).catch(() => {});

  useEffect(() => {
    StyleService.founderSettings()
      .then((r) => {
        const p: Record<string, string> = {};
        Object.entries(r.priceOverrides).forEach(([k, v]) => { p[k] = String(v); });
        setPrices(p);
        setDisabled(r.disabled);
        const e: Record<string, { maxQuantity: string; endsAt: string }> = {};
        Object.entries(r.editions || {}).forEach(([k, v]) => { e[k] = { maxQuantity: v.maxQuantity ? String(v.maxQuantity) : '', endsAt: toLocalInput(v.endsAt) }; });
        setEditions(e);
      })
      .catch((e) => setMsg(e.message));
    loadStats();
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const overrides: Record<string, number> = {};
      Object.entries(prices).forEach(([k, v]) => { const n = Number(v); if (n >= 1) overrides[k] = n; });
      const eds: Record<string, Edition> = {};
      Object.entries(editions).forEach(([k, v]) => {
        const e: Edition = {};
        if (Number(v.maxQuantity) >= 1) e.maxQuantity = Number(v.maxQuantity);
        if (v.endsAt) e.endsAt = new Date(v.endsAt).toISOString();
        if (e.maxQuantity || e.endsAt) eds[k] = e;
      });
      await StyleService.founderSaveSettings(overrides, disabled, eds);
      setMsg('Boutique de style enregistrée.');
      loadStats();
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const announce = async (id: string) => {
    const it = STYLE_CATALOG.find((i) => i.id === id);
    const ed = editions[id];
    if (!it) return;
    const qty = Number(ed?.maxQuantity) >= 1 ? `${ed!.maxQuantity} exemplaires seulement` : 'édition spéciale';
    const until = ed?.endsAt ? ` jusqu'au ${new Date(ed.endsAt).toLocaleDateString('fr-FR')}` : '';
    setBusy(true);
    try {
      await CommunicationsService.founderPublish(`🎁 Édition limitée : ${it.name}`, `Nouveau dans la Boutique de style : « ${it.name} » (${qty}${until}). Profites-en avant la fin !`, 'news');
      setMsg('Annonce envoyée dans Communication & Alertes.');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const field = 'rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-2 py-1 text-xs text-[#171513] dark:text-white';

  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 space-y-3 max-w-3xl">
      <p className="text-sm font-black text-[#171513] dark:text-white">🎨 Boutique de style</p>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{totals.sold}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">articles vendus</p></div>
        <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{totals.tokens}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">jetons dépensés</p></div>
      </div>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">Par article : coche = en vente · prix (vide = prix par défaut) · quantité max et date de fin pour une édition limitée · 📣 annonce l'édition dans Communication & Alertes.</p>
      {STYLE_KINDS.map((k) => (
        <div key={k.id} className="space-y-1.5">
          <p className="text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37]">{k.label}</p>
          {STYLE_CATALOG.filter((i) => i.kind === k.id).map((i) => {
            const st = stats[i.id];
            const ed = editions[i.id] || { maxQuantity: '', endsAt: '' };
            return (
              <div key={i.id} className="rounded-xl border border-[#E5E0D5] dark:border-gray-800 p-2 space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-[#171513] dark:text-slate-200">
                  <input type="checkbox" checked={!disabled.includes(i.id)} onChange={(e) => setDisabled(e.target.checked ? disabled.filter((x) => x !== i.id) : [...disabled, i.id])} />
                  <span className="flex-1 truncate">{i.name}</span>
                  <span className="text-[10px] text-[#57524D] dark:text-slate-400">{st ? `${st.sold} vendu(s) · ${st.tokensSpent} jetons` : '0 vendu'}</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#57524D] dark:text-slate-300">
                  <input className={`${field} w-16`} inputMode="numeric" placeholder={String(i.price)} value={prices[i.id] ?? ''} onChange={(e) => setPrices({ ...prices, [i.id]: e.target.value.replace(/\D/g, '') })} aria-label="Prix en jetons" />
                  <span>jetons</span>
                  <input className={`${field} w-16`} inputMode="numeric" placeholder="Qté" value={ed.maxQuantity} onChange={(e) => setEditions({ ...editions, [i.id]: { ...ed, maxQuantity: e.target.value.replace(/\D/g, '') } })} aria-label="Quantité maximale" />
                  <input type="datetime-local" className={field} value={ed.endsAt} onChange={(e) => setEditions({ ...editions, [i.id]: { ...ed, endsAt: e.target.value } })} aria-label="Fin de l'édition" />
                  <button type="button" disabled={busy} onClick={() => announce(i.id)} className="px-2 py-1 rounded-lg bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-bold cursor-pointer" title="Annoncer dans Communication & Alertes">📣</button>
                </div>
              </div>
            );
          })}
        </div>
      ))}
      {msg && <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
      <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-xs font-black cursor-pointer">Enregistrer</button>
    </div>
  );
};

export default StyleShopAdmin;
