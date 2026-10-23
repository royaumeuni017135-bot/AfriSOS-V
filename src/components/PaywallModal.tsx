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
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 light:bg-black/45 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/40 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden text-center space-y-4 animate-bottom-sheet afrisos-desktop-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Glow Accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-10 bg-gradient-to-r from-transparent via-[#D4AF37]/25 to-transparent blur-xl pointer-events-none" />

        <div className="flex items-center justify-between pb-3 border-b border-white/10 light:border-[#E5E0D5]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <span className="text-xs font-mono font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720]">
              Accès Restreint
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 light:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-1 space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#2D220E] via-[#1C160B] to-[#0A0A0A] light:from-[#F7F4EC] light:to-[#EFECE3] border border-[#D4AF37]/40 light:border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] light:text-[#A98720] shadow-[0_0_20px_rgba(212,175,55,0.25)]">
            <Crown className="w-7 h-7 text-[#D4AF37] light:text-[#A98720]" />
          </div>

          <h3 className="font-serif font-black text-base sm:text-lg text-[#171513] dark:text-white">
            Fonctionnalité {planInfo.name}
          </h3>

          <p className="text-xs text-gray-300 light:text-[#57524D] leading-relaxed px-1">
            Pour accéder à <strong className="text-[#D4AF37] light:text-[#A98720]">{featureName}</strong> et optimiser vos trajets en toute sécurité, passez au plan <span className="text-[#D4AF37] light:text-[#A98720] font-bold">{planInfo.name}</span>.
          </p>

          <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-left space-y-2">
            <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider block">Avantages inclus :</span>
            {planInfo.features.slice(0, 3).map((feat, idx) => (
              <div key={idx} className="text-xs text-gray-300 light:text-[#171513] flex items-center gap-2">
                <span className="text-[#D4AF37] light:text-[#A98720] font-bold">✓</span>
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            onClick={() => {
              onClose();
              onOpenPlans();
            }}
            className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-md border border-white/20 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">Découvrir {planInfo.name} ({planInfo.priceMonthlyXof.toLocaleString('fr-FR')} FCFA/mois)</span>
          </button>
          
          <button
            onClick={onClose}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-transparent hover:bg-white/5 light:hover:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] active:scale-[0.98] transition-all cursor-pointer"
          >
            Plus tard
          </button>
        </div>

      </div>
    </div>
  );
};
