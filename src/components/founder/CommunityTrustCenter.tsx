import React, { useEffect, useState } from 'react';
import { Users, Gift, ShieldCheck, RefreshCw } from 'lucide-react';
import { CommunityService } from '../../services/communityService';

/** Centre Fondateur : suivi de la « Communauté de confiance » (les interrupteurs sont dans l'engrenage et le Centre de Déploiement). */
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
      <div className="rounded-2xl border border-[#E5E0D5] dark:border-gray-800 p-4 text-xs text-[#57524D] dark:text-slate-400 flex gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#8A6A12] dark:text-[#D4AF37]" />
        <span>Les récompenses de parrainage ne sont pas versées automatiquement : tu les accordes toi-même (crédit manuel dans le Wallet) quand tu le décides.</span>
      </div>
    </div>
  );
};

export default CommunityTrustCenter;
