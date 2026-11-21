import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Target } from 'lucide-react';
import { auth } from '../../config/firebase';

async function api(path: string, init?: { method?: string; body?: any }): Promise<any> {
  const token = await (auth.currentUser as any)?.getIdToken?.();
  if (!token) return { success: false, error: 'Non connecté.' };
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) data.error = 'Erreur serveur.';
  return data;
}

const box = 'rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] p-4 text-[#F5F1E6] light:text-[#2D2821]';
const field = 'w-20 px-2 py-1.5 rounded-lg bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]';
const gold = 'px-3 py-2 rounded-lg bg-[#D4AF37] text-black text-[11px] font-extrabold disabled:opacity-50 cursor-pointer';
const KIND_LABELS: Record<string, string> = { daily: 'Du jour', long: 'Longues', legendary: 'Légendaires' };

/** Réglages du Fondateur : XP par les votes, missions du jour / longues / légendaires, budget de jetons. */
export const GamificationCenter: React.FC = () => {
  const [cfg, setCfg] = useState<any>(null);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ kind: 'daily', title: '', description: '', metric: 'validationsToday', target: 3, xp: 10, tokens: 0, requests: 0 });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api('/api/admin/gamification/config');
    if (d.success) {
      setCfg(d.config);
      setCatalog(d.catalog || []);
      setMetrics(d.metrics || {});
    } else setMsg(d.error || 'Chargement impossible.');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (patch: any, okMsg = 'Enregistré.') => {
    setBusy(true);
    const d = await api('/api/admin/gamification/config', { method: 'POST', body: patch });
    setMsg(d.success ? okMsg : d.error || 'Enregistrement impossible.');
    if (d.success) setCfg(d.config);
    setBusy(false);
  };

  const DAILY_METRICS = ['validationsToday', 'conversationsToday', 'summaryOpenToday', 'safetyToday', 'likesReceivedToday'];
  const TOTAL_METRICS = ['likesReceived', 'validationsGiven', 'usageDays'];
  const metricChoices = form.kind === 'daily' ? DAILY_METRICS : TOTAL_METRICS;

  const addMission = async () => {
    setBusy(true);
    const d = await api('/api/admin/gamification/missions', { method: 'POST', body: { action: 'add', mission: { ...form, tokens: form.kind === 'legendary' ? form.tokens : 0, requests: form.requests } } });
    setMsg(d.success ? 'Mission ajoutée.' : d.error || 'Ajout impossible.');
    if (d.success) {
      setForm(f => ({ ...f, title: '', description: '' }));
      await load();
    }
    setBusy(false);
  };

  const deleteMission = async (id: string) => {
    if (!window.confirm('Supprimer cette mission ?')) return;
    setBusy(true);
    const d = await api('/api/admin/gamification/missions', { method: 'POST', body: { action: 'delete', id } });
    setMsg(d.success ? 'Mission supprimée.' : d.error || 'Suppression impossible.');
    await load();
    setBusy(false);
  };

  if (!cfg) {
    return <div className={box}>{msg ? <p className="text-xs">{msg}</p> : <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />}</div>;
  }

  const num = (label: string, value: number, onSave: (n: number) => void) => (
    <label className="flex items-center justify-between gap-2 text-[11px]">
      <span>{label}</span>
      <input
        key={value}
        type="number"
        defaultValue={value}
        onBlur={e => {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n) && n !== value) onSave(n);
        }}
        className={field}
      />
    </label>
  );

  return (
    <div className={`${box} space-y-3`}>
      <h4 className="text-xs font-black flex items-center gap-1.5"><Target className="w-4 h-4 text-[#D4AF37]" /> XP et missions des citoyens</h4>
      {msg && <p className="text-[11px] font-bold text-[#D4AF37]">{msg}</p>}

      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={cfg.enabled} disabled={busy} onChange={e => save({ enabled: e.target.checked }, e.target.checked ? 'Missions et XP par votes ACTIVÉS pour les citoyens.' : 'Missions et XP par votes désactivés.')} />
        <span className="text-[11px] font-bold">Activer les missions et l'XP par les votes (interrupteur général)</span>
      </label>
      <p className="text-[10px] opacity-70">Tant que c'est décoché, rien n'est calculé ni versé et les citoyens ne voient aucune mission.</p>

      <div className="space-y-1.5 pt-2 border-t border-[#181818] light:border-[#D8D0C2]">
        <p className="text-[11px] font-black">Votes de comptes vérifiés</p>
        {num('XP gagnée par confirmation reçue', cfg.voteXp.like, n => save({ voteXp: { like: n } }))}
        {num('XP perdue (si assez de comptes contestent)', cfg.voteXp.dislikePenalty, n => save({ voteXp: { dislikePenalty: n } }))}
        {num('Comptes vérifiés différents nécessaires pour contester', cfg.voteXp.minContestors, n => save({ voteXp: { minContestors: n } }))}
        {num('Gain maximum par jour (votes)', cfg.voteXp.dailyGainCap, n => save({ voteXp: { dailyGainCap: n } }))}
        {num('Perte maximum par jour (votes)', cfg.voteXp.dailyLossCap, n => save({ voteXp: { dailyLossCap: n } }))}
        {num('Max par votant vers le même auteur et par jour', cfg.voteXp.perVoterPerDay, n => save({ voteXp: { perVoterPerDay: n } }))}
        {num('Distance max (mètres) pour qu\'une confirmation compte', cfg.voteXp.onSiteRadiusM ?? 500, n => save({ voteXp: { onSiteRadiusM: n } }))}
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#181818] light:border-[#D8D0C2]">
        <p className="text-[11px] font-black">Missions et jetons</p>
        {num('Nombre de missions du jour', cfg.dailyMissionCount, n => save({ dailyMissionCount: n }))}
        {num('Budget total de jetons offerts (FCFA ≈ 4 par jeton)', cfg.tokenBudget, n => save({ tokenBudget: n }))}
        <p className="text-[10px] opacity-70">Jetons déjà offerts : {Number(cfg.tokensGranted).toLocaleString('fr-FR')} / {Number(cfg.tokenBudget).toLocaleString('fr-FR')}. Quand le budget est épuisé, l'XP est versée mais plus de jetons.</p>
      </div>

      <div className="space-y-2 pt-2 border-t border-[#181818] light:border-[#D8D0C2]">
        <p className="text-[11px] font-black">Liste des missions (active / XP / requêtes Raphaël / jetons)</p>
        {(['daily', 'long', 'legendary'] as const).map(kind => (
          <div key={kind} className="space-y-1">
            <p className="text-[10px] font-mono font-bold uppercase text-[#D4AF37]">{KIND_LABELS[kind]}</p>
            {catalog.filter(m => m.kind === kind).map(m => {
              const o = cfg.missionOverrides?.[m.id] || {};
              const enabled = o.enabled !== false;
              const xp = o.xp ?? m.xp;
              const tokens = o.tokens ?? m.tokens;
              const requests = o.requests ?? (m as any).requests ?? 0;
              return (
                <div key={m.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <label className="flex items-center gap-1.5 min-w-0 cursor-pointer">
                    <input type="checkbox" checked={enabled} disabled={busy} onChange={e => save({ missionOverrides: { [m.id]: { enabled: e.target.checked } } })} />
                    <span className="truncate">{m.title}</span>
                  </label>
                  {m.custom && (
                    <button type="button" disabled={busy} onClick={() => deleteMission(m.id)} className="px-2 py-1 rounded-md border border-red-500/40 text-red-400 text-[10px] font-extrabold disabled:opacity-50 cursor-pointer shrink-0">Supprimer</button>
                  )}
                  <span className="flex items-center gap-1 shrink-0">
                    <input key={`x${xp}`} type="number" defaultValue={xp} title="XP" onBlur={e => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n) && n !== xp) save({ missionOverrides: { [m.id]: { xp: n } } }); }} className={field} />
                    <input key={`r${requests}`} type="number" defaultValue={requests} title="Requêtes en plus pour Raphaël" onBlur={e => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n) && n !== requests) save({ missionOverrides: { [m.id]: { requests: n } } }); }} className={field} />
                    {kind === 'legendary' && (
                      <input key={`t${tokens}`} type="number" defaultValue={tokens} title="Jetons" onBlur={e => { const n = Math.round(Number(e.target.value)); if (Number.isFinite(n) && n !== tokens) save({ missionOverrides: { [m.id]: { tokens: n } } }); }} className={field} />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
        <p className="text-[10px] opacity-70">Seules les missions légendaires peuvent donner des jetons. Toutes peuvent donner des requêtes en plus pour Raphaël (la 2e case).</p>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#181818] light:border-[#D8D0C2]">
        <p className="text-[11px] font-black">Ajouter une mission</p>
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span>Type</span>
          <select value={form.kind} onChange={e => { const kind = e.target.value; setForm(f => ({ ...f, kind, metric: kind === 'daily' ? 'validationsToday' : 'likesReceived' })); }} className={field + ' !w-44'}>
            <option value="daily">Du jour (disparaît à minuit)</option>
            <option value="long">Longue (sans limite de temps)</option>
            <option value="legendary">Légendaire (peut donner des jetons)</option>
          </select>
        </label>
        <input value={form.title} maxLength={60} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Titre (ex : Valider 6 signalements)" className={field + ' !w-full'} />
        <input value={form.description} maxLength={160} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Explication courte pour le citoyen" className={field + ' !w-full'} />
        <label className="flex items-center justify-between gap-2 text-[11px]">
          <span>Ce qui est mesuré</span>
          <select value={form.metric} onChange={e => setForm(f => ({ ...f, metric: e.target.value }))} className={field + ' !w-44'}>
            {metricChoices.map(k => <option key={k} value={k}>{metrics[k] || k}</option>)}
          </select>
        </label>
        <label className="flex items-center justify-between gap-2 text-[11px]"><span>Objectif à atteindre</span><input type="number" value={form.target} min={1} onChange={e => setForm(f => ({ ...f, target: Number(e.target.value) }))} className={field} /></label>
        <label className="flex items-center justify-between gap-2 text-[11px]"><span>Récompense en XP</span><input type="number" value={form.xp} min={0} onChange={e => setForm(f => ({ ...f, xp: Number(e.target.value) }))} className={field} /></label>
        <label className="flex items-center justify-between gap-2 text-[11px]"><span>Récompense en requêtes pour Raphaël</span><input type="number" value={form.requests} min={0} onChange={e => setForm(f => ({ ...f, requests: Number(e.target.value) }))} className={field} /></label>
        {form.kind === 'legendary' && (
          <label className="flex items-center justify-between gap-2 text-[11px]"><span>Récompense en jetons</span><input type="number" value={form.tokens} min={0} onChange={e => setForm(f => ({ ...f, tokens: Number(e.target.value) }))} className={field} /></label>
        )}
        <button type="button" disabled={busy || form.title.trim().length < 3} onClick={addMission} className={gold}>Ajouter la mission</button>
      </div>
    </div>
  );
};
