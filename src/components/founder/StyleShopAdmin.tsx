import React, { useEffect, useState } from 'react';
import { StyleService } from '../../services/communityService';
import { STYLE_CATALOG, STYLE_KINDS } from '../../shared/styleShop';

/** Centre Fondateur : prix et disponibilité des articles de la Boutique de style. */
export const StyleShopAdmin: React.FC = () => {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [disabled, setDisabled] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    StyleService.founderSettings()
      .then((r) => {
        const p: Record<string, string> = {};
        Object.entries(r.priceOverrides).forEach(([k, v]) => { p[k] = String(v); });
        setPrices(p);
        setDisabled(r.disabled);
      })
      .catch((e) => setMsg(e.message));
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const overrides: Record<string, number> = {};
      Object.entries(prices).forEach(([k, v]) => { const n = Number(v); if (n >= 1) overrides[k] = n; });
      await StyleService.founderSaveSettings(overrides, disabled);
      setMsg('Boutique de style enregistrée.');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 space-y-3 max-w-3xl">
      <p className="text-sm font-black text-[#171513] dark:text-white">🎨 Boutique de style : prix et disponibilité</p>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">Laisse un prix vide pour garder le prix par défaut. Décoche un article pour le retirer de la vente (ceux qui l'ont déjà le gardent).</p>
      {STYLE_KINDS.map((k) => (
        <div key={k.id} className="space-y-1">
          <p className="text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37]">{k.label}</p>
          {STYLE_CATALOG.filter((i) => i.kind === k.id).map((i) => (
            <label key={i.id} className="flex items-center gap-2 text-xs text-[#171513] dark:text-slate-200">
              <input type="checkbox" checked={!disabled.includes(i.id)} onChange={(e) => setDisabled(e.target.checked ? disabled.filter((x) => x !== i.id) : [...disabled, i.id])} />
              <span className="flex-1 truncate">{i.name}</span>
              <input
                className="w-16 rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-2 py-1 text-xs"
                inputMode="numeric"
                placeholder={String(i.price)}
                value={prices[i.id] ?? ''}
                onChange={(e) => setPrices({ ...prices, [i.id]: e.target.value.replace(/\D/g, '') })}
              />
            </label>
          ))}
        </div>
      ))}
      {msg && <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
      <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-xs font-black cursor-pointer">Enregistrer</button>
    </div>
  );
};

export default StyleShopAdmin;
