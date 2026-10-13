import React from 'react';
import { Crown, AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';
import { UserPlan } from '../../types';
import { BUSINESS_PLANS } from '../../config/businessPlans';

interface ProSubscriptionCardProps {
  userPlan: UserPlan;
  onOpenPlans: () => void;
}

export const ProSubscriptionCard: React.FC<ProSubscriptionCardProps> = ({
  userPlan,
  onOpenPlans
}) => {
  const planInfo = BUSINESS_PLANS[userPlan.planId] || BUSINESS_PLANS.PRO;

  // Calculate days remaining dynamically from expiresAt
  const calculateDaysRemaining = (): number => {
    if (!userPlan.expiresAt) return 30; // Default active period fallback
    const expDate = new Date(userPlan.expiresAt);
    const now = new Date();
    const diffTime = expDate.getTime() - now.getTime();
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return days > 0 ? days : 0;
  };

  const daysRemaining = calculateDaysRemaining();
  const maxDays = userPlan.billingPeriod === 'yearly' ? 365 : 30;
  const progressPercent = Math.min(100, Math.max(0, Math.round((daysRemaining / maxDays) * 100)));

  const isWarning = daysRemaining <= 7 && daysRemaining > 3;
  const isCritical = daysRemaining <= 3;

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xl space-y-4 text-gray-950 dark:text-white">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs">
            <Crown className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-mono text-gray-600 dark:text-gray-400 font-bold uppercase tracking-wider block">Abonnement Actif</span>
            <h3 className="text-sm font-serif font-black text-gray-950 dark:text-white">{planInfo.name}</h3>
          </div>
        </div>


        <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
          {userPlan.billingPeriod === 'yearly' ? 'Annuel' : 'Mensuel'}
        </span>
      </div>

      {/* Expiry Alerts */}
      {isCritical && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 animate-bounce" />
          <div>
            <strong className="block font-bold">Abonnement sur le point d'expirer !</strong>
            <span>Il vous reste seulement {daysRemaining} jour(s). Renouvelez dès maintenant pour éviter toute interruption.</span>
          </div>
        </div>
      )}

      {isWarning && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <div>
            <strong className="block font-bold">Expiration imminente ({daysRemaining} jours restants)</strong>
            <span>Pensez à renouveler votre forfait professionnel.</span>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-xs">
          <span className="text-gray-400">Période de validité :</span>
          <span className="font-mono font-bold text-amber-300">
            {daysRemaining === 0 ? 'Expiré' : `${daysRemaining} jour(s) restant(s)`}
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              isCritical
                ? 'bg-red-500'
                : isWarning
                ? 'bg-amber-500'
                : 'bg-gradient-to-r from-amber-500 to-amber-300'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Action Button */}
      <button
        onClick={onOpenPlans}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow"
      >
        <RefreshCw className="w-4 h-4" />
        <span>Renouveler / Changer de forfait</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};
