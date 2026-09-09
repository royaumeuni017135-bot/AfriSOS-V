import React from 'react';
import { Award, Briefcase, DollarSign, Smartphone, ShieldCheck, CheckCircle2, Users, Crown, Sparkles, AlertCircle, TrendingUp, Zap } from 'lucide-react';
import { FamilyService } from '../../services/FamilyService';

interface BusinessCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const BusinessCenter: React.FC<BusinessCenterProps> = ({ triggerQuickAction }) => {
  // Real family plans metrics calculated dynamically from user actions
  const familyMetrics = FamilyService.getFamilyMetrics();

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Business Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#0A0A0A] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Abonnements Chauffeurs Pro</span>
          <span className="text-2xl font-black text-white font-mono block">1,420 actifs</span>
          <span className="text-[10px] text-emerald-400 font-mono">5,000 FCFA / mois / chauffeur</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0A0A] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Partenaires Entreprises</span>
          <span className="text-2xl font-black text-[#D4AF37] font-mono block">38 partenaires</span>
          <span className="text-[10px] text-gray-400 font-mono">Assurances & Logistique</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0A0A] border border-gray-800 space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 font-mono">Volume Mensuel Chauffeurs</span>
          <span className="text-2xl font-black text-emerald-400 font-mono block">7.1M FCFA</span>
          <span className="text-[10px] text-emerald-400 font-mono">Devise officielle XOF</span>
        </div>
      </div>

      {/* SOVEREIGN FAMILY PLANS METRICS SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] border border-amber-500/20 space-y-6 shadow-xl">
        <div className="border-b border-gray-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-white font-serif flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" />
              <span>Suivi Souverain des Abonnements Family</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Statistiques d'utilisation réelles calculées dynamiquement à partir des cercles et transactions Family enregistrées.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
            Monétisation Active
          </span>
        </div>

        {/* Dynamic Family Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-black/40 border border-gray-800 rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 uppercase">Revenus Family</span>
            <span className="text-md sm:text-lg font-black text-emerald-400 font-mono block">
              {familyMetrics.totalRevenues.toLocaleString('fr-FR')} F
            </span>
            <span className="text-[8px] text-gray-500">FCFA cumulés réels</span>
          </div>

          <div className="p-3 bg-black/40 border border-gray-800 rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 uppercase">Abonnements Actifs</span>
            <span className="text-md sm:text-lg font-black text-white font-mono block">
              {familyMetrics.activeSubscriptions}
            </span>
            <span className="text-[8px] text-gray-500">Mises à niveau réelles</span>
          </div>

          <div className="p-3 bg-black/40 border border-gray-800 rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 uppercase">Taux de Conversion</span>
            <span className="text-md sm:text-lg font-black text-amber-400 font-mono block">
              {familyMetrics.conversionsRate.toFixed(1)}%
            </span>
            <span className="text-[8px] text-gray-500">Gratuit vers Payant</span>
          </div>

          <div className="p-3 bg-black/40 border border-gray-800 rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 uppercase">Abonnements Expirés</span>
            <span className="text-md sm:text-lg font-black text-gray-400 font-mono block">
              {familyMetrics.expiredSubscriptions}
            </span>
            <span className="text-[8px] text-gray-500">Relances requises</span>
          </div>
        </div>

        {/* Plan Breakdown Progress Bars */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] uppercase font-bold tracking-wider font-mono text-white">Répartition par Plan</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-gray-400">🆓 Family Free (2 membres max)</span>
                <span className="text-white font-bold">{familyMetrics.freeCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-gray-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.freeCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-amber-400">⭐ Family Plus (5 membres max)</span>
                <span className="text-white font-bold">{familyMetrics.plusCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-amber-400 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.plusCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-purple-400">👑 Family Pro (10 membres max)</span>
                <span className="text-white font-bold">{familyMetrics.proCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-purple-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.proCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-sky-400">💎 Family Max (15 membres max)</span>
                <span className="text-white font-bold">{familyMetrics.maxCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-sky-400 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.maxCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Local Mobile Money Gateway Readiness */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] border border-[#D4AF37]/30 space-y-4 shadow-xl">
        <div className="border-b border-gray-800 pb-3">
          <h3 className="text-sm font-black text-white font-serif flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#D4AF37]" />
            <span>Passerelles de Paiement Mobile Money & Partenaires locaux</span>
          </h3>
          <p className="text-[11px] text-gray-400">
            État des intégrations financières en zone UEMOA (XOF) et CEMAC.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { name: 'Wave Money', status: 'En attente API Live', active: false, color: 'text-emerald-400 bg-emerald-950/20 border-emerald-500/30' },
            { name: 'Orange Money', status: 'Prêt (Sandbox)', active: true, color: 'text-orange-400 bg-orange-950/20 border-orange-500/30' },
            { name: 'MTN MoMo', status: 'Prêt (Sandbox)', active: true, color: 'text-yellow-400 bg-yellow-950/20 border-yellow-500/30' },
            { name: 'Moov Money', status: 'En attente', active: false, color: 'text-gray-400 bg-gray-800/20 border-gray-500/30' }
          ].map((gw, idx) => (
            <div key={idx} className={`p-4 rounded-2xl border ${gw.color} space-y-2`}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-white">{gw.name}</span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${gw.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                  {gw.active ? '● Actif' : '○ Bientôt'}
                </span>
              </div>
              <p className="text-[10px] text-gray-300 font-mono">Statut : {gw.status}</p>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
