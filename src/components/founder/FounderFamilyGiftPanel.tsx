import React, { useCallback, useEffect, useState } from 'react';
import { Gift, Copy, Check } from 'lucide-react';
import { ProtectionGiftService, giftShareText } from '../../services/ProtectionGiftService';

/** Fondateur : créer un code « Cercle familial offert » (le proche ne paie rien). Le code n'est montré qu'une fois. */
export const FounderFamilyGiftPanel: React.FC = () => {
  const [plan, setPlan] = useState('PLUS');
  const [months, setMonths] = useState(3);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [list, setList] = useState<Awaited<ReturnType<typeof ProtectionGiftService.founderListFamily>>>([]);

  const load = useCallback(async () => { try { setList(await ProtectionGiftService.founderListFamily()); } catch { /* silencieux */ } }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setBusy(true); setErr(null); setCode(null);
    try { const r = await ProtectionGiftService.founderCreateFamily(plan, months, note); setCode(r.code); setNote(''); load(); }
    catch (e: any) { setErr(e?.message || 'Erreur.'); }
    finally { setBusy(false); }
  };

  return (
    <details className="rounded-3xl border border-[#D4AF37]/40 bg-white dark:bg-[#0C0F17] p-4 text-[#171513] dark:text-white">
      <summary className="cursor-pointer min-h-[44px] flex items-center gap-2 text-sm font-black list-none"><Gift className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" /> Offrir un Cercle familial (code cadeau)</summary>
      <div className="space-y-3 pt-3">
        <div className="grid grid-cols-2 gap-2">
          <select value={plan} onChange={(e) => setPlan(e.target.value)} aria-label="Offre" className="min-h-[44px] px-3 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm">
            <option value="PLUS">Family Plus (5 membres)</option>
            <option value="PRO">Family Pro (10 membres)</option>
            <option value="MAX">Family Max</option>
          </select>
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="Durée" className="min-h-[44px] px-3 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm">
            <option value={1}>1 mois</option><option value={3}>3 mois</option><option value={12}>12 mois</option>
          </select>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} placeholder="Pour qui ? (note pour toi, facultatif)" aria-label="Note"
          className="w-full min-h-[44px] px-3 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-sm outline-none" />
        <button type="button" disabled={busy} onClick={create} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer disabled:opacity-40">{busy ? 'Patiente…' : 'Créer le code cadeau'}</button>
        {err && <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">{err}</p>}
        {code && (
          <div className="rounded-2xl border border-dashed border-[#D4AF37] p-3 space-y-2 bg-amber-50 dark:bg-black/30">
            <p className="text-[11px] font-bold">Code (montré une seule fois) :</p>
            <p className="text-lg font-black tracking-widest text-center select-all">{code}</p>
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(giftShareText(code, `un Cercle familial (${months} mois)`)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }}
              className="w-full min-h-[44px] rounded-xl border border-gray-400 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? 'Message copié' : 'Copier le message à envoyer'}</button>
          </div>
        )}
        {list.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-bold">Derniers codes créés</p>
            {list.slice(0, 10).map((g) => (
              <p key={g.id} className="text-[11px] py-1 border-b border-gray-100 dark:border-gray-800">{g.plan} · {g.months} mois{g.note ? ` · ${g.note}` : ''} — {g.status === 'ACTIVE' ? 'pas encore utilisé' : g.status === 'REDEEMED' ? 'utilisé ✅' : g.status}</p>
            ))}
          </div>
        )}
      </div>
    </details>
  );
};
