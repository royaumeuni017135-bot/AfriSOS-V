import React, { useEffect, useState } from 'react';
import { WheelService } from '../../services/communityService';
import { WHEEL_PRIZES, wheelExpectedReturn } from '../../shared/wheelFortune';

export const WheelAdmin: React.FC = () => {
  const [cost, setCost] = useState('50');
  const [limit, setLimit] = useState('10');
  const [free, setFree] = useState('1');
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<Awaited<ReturnType<typeof WheelService.founderStats>> | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStats = () => WheelService.founderStats().then(setStats).catch((e) => setMsg(e.message));
  useEffect(() => {
    WheelService.founderSettings().then((s) => {
      setCost(String(s.cost)); setLimit(String(s.dailyLimit)); setFree(String(s.freeDaily));
      setWeights(Object.fromEntries(Object.entries(s.weights).map(([k, v]) => [k, String(v)])));
    }).catch((e) => setMsg(e.message));
    loadStats();
  }, []);

  const numW = (id: string, def: number) => { const n = Number(weights[id]); return Number.isFinite(n) && weights[id] !== '' ? n : def; };
  const cfg = { cost: Number(cost) || 0, dailyLimit: Number(limit) || 0, freeDaily: Number(free) || 0, weights: Object.fromEntries(WHEEL_PRIZES.map((p) => [p.id, numW(p.id, p.weight)])) };
  const total = WHEEL_PRIZES.reduce((a, p) => a + (p.oneIn ? 0 : cfg.weights[p.id]), 0);
  const ev = wheelExpectedReturn(cfg);
  const margin = cfg.cost > 0 ? Math.round((1 - ev / cfg.cost) * 100) : 0;

  const save = async () => {
    setBusy(true); setMsg('');
    try { const r = await WheelService.founderSaveSettings(cfg.cost, cfg.dailyLimit, cfg.freeDaily, cfg.weights); setMsg(`Enregistré. Retour moyen : ${r.expectedReturn.toFixed(1)} jetons par tour.`); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const field = 'rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-2 py-1 text-xs text-[#171513] dark:text-white';
  const profit = stats ? stats.tokensIn - stats.tokensOut : 0;

  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 space-y-3 max-w-3xl">
      <p className="text-sm font-black text-[#171513] dark:text-white">🎡 Roue à jetons</p>
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{stats.spins}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">tours joués</p></div>
          <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{stats.tokensIn}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">jetons encaissés</p></div>
          <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{stats.tokensOut}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">jetons distribués</p></div>
          <div className="rounded-xl bg-[#D4AF37]/10 p-2"><p className="text-lg font-black text-[#8A6A12] dark:text-[#D4AF37]">{profit}</p><p className="text-[10px] text-[#57524D] dark:text-slate-400">marge (jetons)</p></div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#57524D] dark:text-slate-300">
        <label className="flex items-center gap-1">Prix d'un tour <input className={`${field} w-20`} inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))} /> jetons</label>
        <label className="flex items-center gap-1">Tours gratuits/jour <input className={`${field} w-14`} inputMode="numeric" value={free} onChange={(e) => setFree(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="flex items-center gap-1">Tours max/jour <input className={`${field} w-16`} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} /></label>
      </div>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">Chances par lot (poids). Plus le poids est grand, plus le lot sort souvent. Le serveur refuse un réglage qui rendrait plus de 60 % de la mise.</p>
      <div className="space-y-1.5">
        {WHEEL_PRIZES.filter((p) => !p.oneIn).map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-xs text-[#171513] dark:text-slate-200">
            <span className="w-6 text-center">{p.emoji}</span>
            <span className="flex-1 truncate">{p.label}</span>
            <input className={`${field} w-20`} inputMode="numeric" value={weights[p.id] ?? String(p.weight)} onChange={(e) => setWeights({ ...weights, [p.id]: e.target.value.replace(/\D/g, '') })} aria-label={`Poids ${p.label}`} />
            <span className="w-14 text-right text-[10px] text-[#57524D] dark:text-slate-400">{total > 0 ? ((cfg.weights[p.id] / total) * 100).toFixed(2) : '0'} %</span>
            <span className="w-10 text-right text-[10px] text-[#57524D] dark:text-slate-400">{stats?.byPrize?.[p.id] ?? 0}x</span>
          </div>
        ))}
      </div>
      <p className={`text-xs font-bold ${margin >= 40 ? 'text-emerald-600' : 'text-red-500'}`}>Retour moyen : {ev.toFixed(1)} jetons pour {cfg.cost} misés. Ta marge : {margin} %.</p>
      {stats && stats.recentWins.length > 0 && (
        <div className="text-[11px] text-[#57524D] dark:text-slate-400">
          <p className="font-bold">Derniers gros gains</p>
          {stats.recentWins.slice(0, 8).map((w, i) => <p key={i}>{w.label} · {new Date(w.createdAt).toLocaleString('fr-FR')}</p>)}
        </div>
      )}
      {msg && <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
      <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-xs font-black cursor-pointer">Enregistrer</button>
    </div>
  );
};

export default WheelAdmin;
