import React, { useState, useEffect } from 'react';
import { X, Crown, Check, ShieldCheck, Sparkles, CheckCircle2, Zap } from 'lucide-react';
import { SubscriptionPlanId, UserPlan } from '../types';
import { BUSINESS_PLANS, formatXof } from '../config/businessPlans';
import { getStoredUserPlan, upgradePlan, logAnalyticsEvent } from '../services/businessService';

interface SubscriptionPlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanChanged?: () => void;
}

export const SubscriptionPlansModal: React.FC<SubscriptionPlansModalProps> = ({
  isOpen,
  onClose,
  onPlanChanged
}) => {
  const [userPlan, setUserPlan] = useState<UserPlan>(getStoredUserPlan());
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<SubscriptionPlanId | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      logAnalyticsEvent('premium_viewed', { currentPlan: userPlan.planId });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectPlan = (planId: SubscriptionPlanId) => {
    if (planId === userPlan.planId) return;
    if (planId === 'FREE') {
      const updated = { ...userPlan, planId: 'FREE', status: 'active' as const };
      upgradePlan('FREE', 'monthly', 'cash');
      setUserPlan(updated);
      setSuccessMessage('Plan basculé vers Standard AfriSOS (Gratuit).');
      if (onPlanChanged) onPlanChanged();
      setTimeout(() => setSuccessMessage(null), 3000);
      return;
    }
    logAnalyticsEvent('premium_checkout_started', { planId, billingPeriod });
    setSelectedPlanForCheckout(planId);
  };

  const handleCancelCheckout = () => {
    logAnalyticsEvent('premium_checkout_cancelled', { planId: selectedPlanForCheckout });
    setSelectedPlanForCheckout(null);
  };

  const handleConfirmCheckout = (paymentMethod: 'orange_money' | 'mtn_momo' | 'wave' | 'moov_money' | 'card') => {
    if (!selectedPlanForCheckout) return;
    const { userPlan: newPlan } = upgradePlan(selectedPlanForCheckout, billingPeriod, paymentMethod);
    setUserPlan(newPlan);
    setSelectedPlanForCheckout(null);
    setSuccessMessage(`Félicitations ! Votre abonnement ${BUSINESS_PLANS[selectedPlanForCheckout].name} est actif.`);
    if (onPlanChanged) onPlanChanged();
    setTimeout(() => setSuccessMessage(null), 4000);
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-[#121212] light:bg-[#FFFDF7] text-white light:text-gray-900 border border-[#D4AF37]/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-[#1F190B] via-[#121212] to-[#1A1A1A] light:from-[#F5F1E6] light:to-white border-b border-[#D4AF37]/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black font-serif tracking-wide text-white light:text-gray-900 flex items-center gap-2">
                Abonnements <span className="text-[#D4AF37]">AfriSOS</span>
              </h2>
              <p className="text-[11px] text-gray-400 light:text-gray-600">
                Chauffeurs, Indépendants & Flottes Professionnelles
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-gray-800/80 light:bg-gray-200 text-gray-400 hover:text-white light:hover:text-black transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Banner */}
        {successMessage && (
          <div className="mx-4 mt-3 p-3 rounded-2xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs flex items-center gap-2 shadow-lg animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          
          {/* Current Status Box */}
          <div className="p-3.5 rounded-2xl bg-black/40 light:bg-gray-100 border border-gray-800 light:border-gray-300 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono text-gray-400 light:text-gray-600 uppercase tracking-wider block">Plan Actuel</span>
              <span className="text-sm font-black text-[#D4AF37]">
                {BUSINESS_PLANS[userPlan.planId]?.name || 'Standard AfriSOS'}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Actif
            </span>
          </div>

          {/* Billing Period Switcher */}
          <div className="flex items-center justify-center p-1 rounded-2xl bg-black/60 light:bg-gray-200 border border-gray-800 light:border-gray-300">
            <button
              onClick={() => setBillingPeriod('monthly')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                billingPeriod === 'monthly'
                  ? 'bg-[#D4AF37] text-black shadow'
                  : 'text-gray-400 hover:text-white light:hover:text-black'
              }`}
            >
              Mensuel
            </button>
            <button
              onClick={() => setBillingPeriod('yearly')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                billingPeriod === 'yearly'
                  ? 'bg-[#D4AF37] text-black shadow'
                  : 'text-gray-400 hover:text-white light:hover:text-black'
              }`}
            >
              Annuel (-15% 🎁)
            </button>
          </div>

          {/* Checkout Simulator Modal Overlay */}
          {selectedPlanForCheckout ? (
            <div className="p-4 rounded-2xl bg-black/80 light:bg-white border border-[#D4AF37] space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-2">
                <h3 className="text-xs font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                  <Zap className="w-4 h-4" /> Activer {BUSINESS_PLANS[selectedPlanForCheckout].name}
                </h3>
                <button 
                  onClick={handleCancelCheckout}
                  className="text-xs text-gray-400 hover:text-white"
                >
                  Annuler
                </button>
              </div>
              <p className="text-xs text-gray-300 light:text-gray-700">
                Montant : <strong className="text-[#D4AF37] font-mono font-bold text-sm">
                  {formatXof(billingPeriod === 'monthly' ? BUSINESS_PLANS[selectedPlanForCheckout].priceMonthlyXof : BUSINESS_PLANS[selectedPlanForCheckout].priceYearlyXof)}
                </strong> / {billingPeriod === 'monthly' ? 'mois' : 'an'}
              </p>
              <p className="text-[11px] text-gray-400">Choisissez votre mode de paiement mobile ou carte :</p>
              
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleConfirmCheckout('orange_money')}
                  className="p-3 rounded-xl bg-orange-600/20 border border-orange-500/40 text-orange-300 font-bold text-xs hover:bg-orange-600/30 transition-all text-left"
                >
                  🍊 Orange Money
                </button>
                <button
                  onClick={() => handleConfirmCheckout('mtn_momo')}
                  className="p-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-xs hover:bg-amber-500/30 transition-all text-left"
                >
                  🟡 MTN MoMo
                </button>
                <button
                  onClick={() => handleConfirmCheckout('wave')}
                  className="p-3 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-xs hover:bg-cyan-500/30 transition-all text-left"
                >
                  🌊 Wave Money
                </button>
                <button
                  onClick={() => handleConfirmCheckout('card')}
                  className="p-3 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs hover:bg-[#D4AF37]/30 transition-all text-left"
                >
                  💳 Carte Bancaire
                </button>
              </div>
            </div>
          ) : (
            /* Plans List */
            <div className="space-y-3">
              {(['FREE', 'PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'] as SubscriptionPlanId[]).map((planKey) => {
                const plan = BUSINESS_PLANS[planKey];
                const isCurrent = userPlan.planId === planKey;
                const price = billingPeriod === 'monthly' ? plan.priceMonthlyXof : plan.priceYearlyXof;

                return (
                  <div 
                    key={planKey}
                    className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                      isCurrent
                        ? 'bg-[#1A160A] light:bg-[#FFF8E7] border-[#D4AF37] shadow-lg ring-1 ring-[#D4AF37]/50'
                        : plan.popular
                        ? 'bg-black/40 light:bg-gray-50 border-[#D4AF37]/60'
                        : 'bg-black/20 light:bg-gray-50/50 border-gray-800 light:border-gray-200'
                    }`}
                  >
                    {plan.popular && !isCurrent && (
                      <span className="absolute top-0 right-0 bg-[#D4AF37] text-black text-[9px] font-black uppercase px-3 py-0.5 rounded-bl-xl font-mono">
                        Populaire
                      </span>
                    )}

                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-serif font-black text-sm text-white light:text-gray-900">{plan.name}</h3>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold ${plan.badgeColor}`}>
                            {planKey === 'FREE' ? 'Gratuit' : formatXof(price)}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 light:text-gray-600 mt-0.5">{plan.tagline}</p>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-gray-800/80 light:border-gray-200 pt-2.5">
                      {plan.features.map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-[11px] text-gray-300 light:text-gray-700">
                          <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1">
                      {isCurrent ? (
                        <div className="w-full py-2 px-3 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] font-bold text-xs text-center flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Plan Actuel</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleSelectPlan(planKey)}
                          className="w-full py-2 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-[#E6C75A] transition-all shadow active:scale-98"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{planKey === 'FREE' ? 'Passer au Gratuit' : `Passer à ${plan.name}`}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-3 bg-black light:bg-gray-100 border-t border-gray-800 light:border-gray-200 text-center text-[10px] text-gray-400 light:text-gray-600 shrink-0">
          Devise officielle : XOF (FCFA) • Paiement sécurisé mobile & carte
        </div>

      </div>
    </div>
  );
};
