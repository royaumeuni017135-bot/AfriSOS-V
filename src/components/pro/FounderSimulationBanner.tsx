import React from 'react';
import { Crown, Sparkles, X, RotateCcw, AlertTriangle } from 'lucide-react';
import { SubscriptionPlanId } from '../../types';
import { BUSINESS_PLANS } from '../../config/businessPlans';

interface FounderSimulationBannerProps {
  simulatedPlanId: SubscriptionPlanId;
  realPlanId: SubscriptionPlanId;
  onClear: () => void;
  onChangePlan?: (planId: SubscriptionPlanId) => void;
}

export const FounderSimulationBanner: React.FC<FounderSimulationBannerProps> = ({
  simulatedPlanId,
  realPlanId,
  onClear,
  onChangePlan
}) => {
  const planName = BUSINESS_PLANS[simulatedPlanId]?.name || simulatedPlanId;

  return (
    <div className="w-full p-3 sm:p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-white dark:via-[#0F141F] to-purple-500/15 border-2 border-amber-500 text-gray-900 dark:text-white space-y-2 shadow-xl animate-in fade-in duration-200">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-[#D4AF37] bg-[#D4AF37]/20 px-2 py-0.5 rounded border border-[#D4AF37]/40">
                Mode Simulation Fondateur
              </span>
              <span className="text-xs font-black text-white font-serif">
                Plan : <span className="text-[#D4AF37]">{planName}</span>
              </span>
            </div>
            <p className="text-[11px] text-gray-300 truncate mt-0.5">
              Plan réel Firestore : <strong className="font-mono text-gray-200">{realPlanId}</strong> • Seules l'interface et les limites sont simulées.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          {onChangePlan && (
            <select
              value={simulatedPlanId}
              onChange={(e) => onChangePlan(e.target.value as SubscriptionPlanId)}
              className="px-2.5 py-1.5 rounded-xl bg-black/60 border border-[#D4AF37]/50 text-xs font-mono font-bold text-[#D4AF37] outline-none cursor-pointer"
            >
              <option value="FREE">Découverte (0 FCFA)</option>
              <option value="PREMIUM_CHAUFFEUR">Chauffeur (3k FCFA)</option>
              <option value="PRO">Pro (10k FCFA)</option>
              <option value="ENTERPRISE">Ultra (45k FCFA)</option>
            </select>
          )}

          <button
            type="button"
            onClick={onClear}
            className="px-3 py-1.5 rounded-xl bg-red-600/30 hover:bg-red-600/50 border border-red-500/50 text-red-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer min-h-[36px]"
            title="Quitter la simulation"
          >
            <X className="w-3.5 h-3.5" />
            <span>Quitter</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-amber-300/80 font-mono pt-1 border-t border-[#D4AF37]/20">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
        <span>Note : Les transactions réelles et écritures sécurisées vérifient le plan Firestore réel.</span>
      </div>
    </div>
  );
};
