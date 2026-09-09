import React from 'react';
import { X, Crown, Sparkles, Lock, ShieldAlert } from 'lucide-react';
import { SubscriptionPlanId } from '../types';
import { BUSINESS_PLANS } from '../config/businessPlans';

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredPlan?: SubscriptionPlanId;
  featureName?: string;
  onOpenPlans: () => void;
}

export const PaywallModal: React.FC<PaywallModalProps> = ({
  isOpen,
  onClose,
  requiredPlan = 'PREMIUM_CHAUFFEUR',
  featureName = 'cette fonctionnalité avancée',
  onOpenPlans,
}) => {
  if (!isOpen) return null;

  const planInfo = BUSINESS_PLANS[requiredPlan] || BUSINESS_PLANS.PREMIUM_CHAUFFEUR;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFFFF] text-white light:text-gray-900 border border-[#D4AF37]/60 rounded-3xl p-5 shadow-2xl relative overflow-hidden text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Glow Accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-10 bg-gradient-to-r from-transparent via-[#D4AF37]/30 to-transparent blur-xl pointer-events-none" />

        <div className="flex items-center justify-between pb-2 border-b border-gray-800 light:border-gray-200">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
              <Lock className="w-4 h-4" />
            </div>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#D4AF37]">
              Accès Restreint
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-gray-800/80 light:bg-gray-200 text-gray-400 hover:text-white light:hover:text-black transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-2 space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#2D220E] via-[#1C160B] to-[#0A0D14] border border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.3)]">
            <Crown className="w-7 h-7 animate-pulse text-[#D4AF37]" />
          </div>

          <h3 className="font-serif font-black text-base text-white light:text-gray-900">
            Fonctionnalité {planInfo.name}
          </h3>

          <p className="text-xs text-gray-300 light:text-gray-700 leading-relaxed px-2">
            Pour accéder à <strong className="text-[#D4AF37]">{featureName}</strong> et optimiser vos trajets en toute sécurité, passez au plan <span className="text-[#D4AF37] font-bold">{planInfo.name}</span>.
          </p>

          <div className="p-3 rounded-2xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 text-left space-y-1">
            <span className="text-[10px] font-mono text-[#D4AF37] uppercase tracking-wider block">Avantages inclus :</span>
            {planInfo.features.slice(0, 3).map((feat, idx) => (
              <div key={idx} className="text-[11px] text-gray-300 light:text-gray-700 flex items-center gap-1.5">
                <span className="text-[#D4AF37]">✓</span> {feat}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            onClick={() => {
              onClose();
              onOpenPlans();
            }}
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg hover:bg-[#E6C75A] transition-all active:scale-98"
          >
            <Sparkles className="w-4 h-4" />
            <span>Découvrir {planInfo.name} ({planInfo.priceMonthlyXof.toLocaleString('fr-FR')} FCFA/mois)</span>
          </button>
          
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-2xl bg-black/40 light:bg-gray-200 text-gray-400 light:text-gray-700 hover:text-white light:hover:text-black font-bold text-xs border border-gray-800 light:border-gray-300 transition-all"
          >
            Plus tard
          </button>
        </div>

      </div>
    </div>
  );
};
