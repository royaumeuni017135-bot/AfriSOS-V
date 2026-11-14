import React, { useEffect, useState } from 'react';
import { Users, Gift, ShieldCheck, RefreshCw } from 'lucide-react';
import { CommunityService } from '../../services/communityService';

/** Centre Fondateur : suivi de la « Communauté de confiance » (les interrupteurs sont dans l'engrenage et le Centre de Déploiement). */
const ReferralRewardsPanel: React.FC = () => {
  const [refTokens, setRefTokens] = useState('0');
  const [newTokens, setNewTokens] = useState('0');
  const [autoRewards, setAutoRewards] = useState(true);
  const [maxPerReferrer, setMaxPerReferrer] = useState('20');
  const [items, setItems] = useState<Array<{ refereeUid: string; refereeName: string; referrerName: string; code: string; redeemedAt: string | null; emailVerified: boolean; hasAction: boolean; eligible: boolean }>>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => {
    CommunityService.referralPending()
      .then((r) => {
        setItems(r.items);
        setRefTokens(String(r.settings.tokensReferrer));
        setNewTokens(String(r.settings.tokensReferee));
        setAutoRewards(r.settings.autoRewards !== false);
        setMaxPerReferrer(String(r.settings.maxRewardedPerReferrer ?? 20));
      })
      .catch((e) => setMsg(e.message));
  };
  useEffect(load, []);
  const save = async () => {
    setBusy(true);
    try {
      await CommunityService.saveReferralSettings(Number(refTokens), Number(newTokens), autoRewards, Math.max(1, Number(maxPerReferrer) || 20));
      setMsg('Bonus enregistré.');
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const reward = async (uid: string) => {
    setBusy(true);
    try {
      await CommunityService.rewardReferral(uid);
      setMsg('Récompense accordée.');
      load();
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const field = 'w-20 rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-black/40 px-2 py-1 text-sm text-[#171513] dark:text-white';
  return (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 space-y-3">
      <p className="text-sm font-black text-[#171513] dark:text-white">🎁 Bonus de parrainage (en jetons)</p>
      <div className="flex flex-wrap items-center gap-3 text-xs text-[#57524D] dark:text-slate-300">
        <label className="flex items-center gap-1.5">Parrain <input className={field} inputMode="numeric" value={refTokens} onChange={(e) => setRefTokens(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="flex items-center gap-1.5">Filleul <input className={field} inputMode="numeric" value={newTokens} onChange={(e) => setNewTokens(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="flex items-center gap-1.5">Max par parrain <input className={field} inputMode="numeric" value={maxPerReferrer} onChange={(e) => setMaxPerReferrer(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-testid="referral-auto-rewards" checked={autoRewards} onChange={(e) => setAutoRewards(e.target.checked)} /> Récompenses automatiques</label>
        <button type="button" disabled={busy} onClick={save} className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black text-xs font-black cursor-pointer">Enregistrer</button>
      </div>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">Filleul : jetons offerts dès que le code est saisi (email vérifié). Parrain : jetons quand le filleul fait sa première action. Plafond anti-abus par parrain. Si les récompenses automatiques sont coupées, tu valides à la main ci-dessous. À 0, aucune récompense ne peut être accordée. La récompense n'est possible que si le filleul a vérifié son email et fait une première action (publication ou signalement).</p>
      {msg && <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37]">{msg}</p>}
      <div className="space-y-2">
        {items.length === 0 && <p className="text-xs text-[#57524D] dark:text-slate-400">Aucune récompense en attente.</p>}
        {items.map((it) => (
          <div key={it.refereeUid} className="rounded-xl border border-[#E5E0D5] dark:border-gray-800 p-3 space-y-1.5">
            <p className="text-xs font-bold text-[#171513] dark:text-white">{it.refereeName} <span className="font-normal text-[#57524D] dark:text-slate-400">parrainé par {it.referrerName}</span></p>
            <p className="text-[11px] text-[#57524D] dark:text-slate-400">{it.emailVerified ? '✅ Email vérifié' : '⏳ Email non vérifié'} · {it.hasAction ? '✅ Première action faite' : '⏳ Aucune action'}</p>
            <button type="button" disabled={busy || !it.eligible} onClick={() => reward(it.refereeUid)} className={`px-3 py-1.5 rounded-lg text-xs font-black ${it.eligible ? 'bg-emerald-500 text-white cursor-pointer' : 'bg-gray-200 dark:bg-gray-800 text-gray-500'}`}>Accorder la récompense</button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CommunityTrustCenter: React.FC = () => {
  const [stats, setStats] = useState<{ referrals: number; referralsRewardPending: number; neighborhoodGroups: number; neighborhoodReportsPending: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = () => {
    setLoading(true);
    setError('');
    CommunityService.founderStats()
      .then(setStats)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  const tile = (Icon: React.ElementType, label: string, value?: number) => (
    <div className="rounded-2xl border border-[#D4AF37]/30 bg-white dark:bg-black/40 p-4 text-center space-y-1">
      <Icon className="w-5 h-5 mx-auto text-[#8A6A12] dark:text-[#D4AF37]" />
      <p className="text-2xl font-black text-[#171513] dark:text-white">{value ?? '—'}</p>
      <p className="text-[11px] text-[#57524D] dark:text-slate-400">{label}</p>
    </div>
  );
  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-[#171513] dark:text-white">🤝 Communauté de confiance</h2>
        <button type="button" onClick={load} disabled={loading} className="p-2 rounded-xl border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer" aria-label="Actualiser">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      <p className="text-xs text-[#57524D] dark:text-slate-400">
        Parrainage, « Je suis bien arrivé », groupes de voisinage et transparence. Tout est masqué par défaut : utilise l'engrenage en bas de l'écran ou le Centre de Déploiement pour activer, masquer ou mettre en maintenance chaque service.
      </p>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tile(Gift, 'Parrainages enregistrés', stats?.referrals)}
        {tile(Gift, 'Récompenses à accorder', stats?.referralsRewardPending)}
        {tile(Users, 'Groupes de voisinage', stats?.neighborhoodGroups)}
        {tile(ShieldCheck, 'Messages signalés (à examiner)', stats?.neighborhoodReportsPending)}
      </div>
      <ReferralRewardsPanel />
      <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 p-4 text-xs text-[#57524D] dark:text-slate-400 flex gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
        <span>Les récompenses ne sont jamais versées automatiquement : tu les accordes toi-même, une par une, quand les conditions sont remplies.</span>
      </div>
    </div>
  );
};

export default CommunityTrustCenter;
