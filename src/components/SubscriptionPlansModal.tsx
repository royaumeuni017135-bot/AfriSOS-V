import React, { useState, useEffect } from 'react';
import { X, Crown, Check, ShieldCheck, Sparkles, CheckCircle2, Zap, Lock } from 'lucide-react';
import { SubscriptionPlanId, UserPlan } from '../types';
import { BUSINESS_PLANS, formatXof } from '../config/businessPlans';
import { getStoredUserPlan, upgradePlan, logAnalyticsEvent } from '../services/businessService';
import { useSubFeature } from '../context/ModuleRegistryContext';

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
  const plansSub = useSubFeature('monetization_plans');
  const sentinelPassSub = useSubFeature('monetization_sentinel_pass');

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
    if (!plansSub.active) {
      alert("⚠️ Les souscriptions aux forfaits sont momentanément suspendues par la municipalité.");
      return;
    }
    if (planId === userPlan.planId) return;
    if (planId === 'FREE') {
      const updated: UserPlan = { ...userPlan, planId: 'FREE', status: 'active' as const };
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

  const handleSentinelPassCheckout = () => {
    if (!sentinelPassSub.active) {
      alert("⚠️ L'achat du Pass Sentinelle est momentanément suspendu par la municipalité.");
      return;
    }
    setSuccessMessage("Félicitations ! Votre Pass Sentinelle & Privilèges est actif.");
    if (onPlanChanged) onPlanChanged();
    setTimeout(() => setSuccessMessage(null), 4000);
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 light:bg-black/45 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/40 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-bottom-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-[#1A160A] via-[#0E0E0E] to-[#141414] light:from-[#F7F4EC] light:via-[#FFFDF8] light:to-[#F7F4EC] border-b border-white/10 light:border-[#E5E0D5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] flex items-center justify-center shrink-0 shadow-sm">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black font-serif tracking-wide text-[#171513] dark:text-white flex items-center gap-1.5">
                Abonnements <span className="text-[#D4AF37] light:text-[#A98720]">AfriSOS</span>
              </h2>
              <p className="text-xs text-gray-400 light:text-[#57524D]">
                Chauffeurs, Indépendants & Flottes Professionnelles
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/5 light:bg-[#EFECE3] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Success Banner */}
        {successMessage && (
          <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-emerald-950/80 light:bg-emerald-50 border border-emerald-500/50 light:border-emerald-300 text-emerald-300 light:text-emerald-800 text-xs flex items-center gap-2.5 shadow-md animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 light:text-emerald-600" />
            <span className="font-semibold">{successMessage}</span>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          
          {/* Current Status Box */}
          <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider block">Plan Actuel</span>
              <span className="text-sm font-black text-[#D4AF37] light:text-[#A98720]">
                {BUSINESS_PLANS[userPlan.planId]?.name || 'Standard AfriSOS'}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase bg-emerald-500/20 text-emerald-400 light:bg-emerald-100 light:text-emerald-800 border border-emerald-500/30 light:border-emerald-200">
              Actif
            </span>
          </div>

          {/* Billing Period Switcher */}
          <div className="flex items-center justify-center p-1 rounded-2xl bg-black/50 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
            <button
              onClick={() => setBillingPeriod('monthly')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                billingPeriod === 'monthly'
                  ? 'bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] shadow-sm'
                  : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              Mensuel
            </button>
            <button
              onClick={() => setBillingPeriod('yearly')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                billingPeriod === 'yearly'
                  ? 'bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] shadow-sm'
                  : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
              }`}
            >
              Annuel (-15% 🎁)
            </button>
          </div>

          {/* Checkout Simulator Modal Overlay */}
          {selectedPlanForCheckout ? (
            <div className="p-4 rounded-2xl bg-[#121212] light:bg-[#FFFDF8] border border-[#D4AF37] light:border-[#D4AF37] space-y-3.5 shadow-lg animate-in fade-in">
              <div className="flex items-center justify-between border-b border-white/10 light:border-[#E5E0D5] pb-2.5">
                <h3 className="text-xs font-black uppercase text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <Zap className="w-4 h-4" /> Activer {BUSINESS_PLANS[selectedPlanForCheckout].name}
                </h3>
                <button 
                  onClick={handleCancelCheckout}
                  className="text-xs text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] font-bold cursor-pointer"
                >
                  Annuler
                </button>
              </div>
              <p className="text-xs text-gray-300 light:text-[#57524D]">
                Montant : <strong className="text-[#D4AF37] light:text-[#A98720] font-mono font-extrabold text-sm">
                  {formatXof(billingPeriod === 'monthly' ? BUSINESS_PLANS[selectedPlanForCheckout].priceMonthlyXof : BUSINESS_PLANS[selectedPlanForCheckout].priceYearlyXof)}
                </strong> / {billingPeriod === 'monthly' ? 'mois' : 'an'}
              </p>
              <p className="text-xs text-gray-400 light:text-[#57524D]">Choisissez votre mode de paiement mobile ou carte :</p>
              
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => handleConfirmCheckout('orange_money')}
                  className="min-h-[44px] p-3 rounded-xl bg-orange-600/15 light:bg-orange-50 border border-orange-500/40 text-orange-300 light:text-orange-900 font-bold text-xs hover:bg-orange-600/25 active:scale-[0.98] transition-all text-left flex items-center gap-2 cursor-pointer"
                >
                  <span>🍊</span> <span>Orange Money</span>
                </button>
                <button
                  onClick={() => handleConfirmCheckout('mtn_momo')}
                  className="min-h-[44px] p-3 rounded-xl bg-amber-500/15 light:bg-amber-50 border border-amber-500/40 text-amber-300 light:text-amber-900 font-bold text-xs hover:bg-amber-500/25 active:scale-[0.98] transition-all text-left flex items-center gap-2 cursor-pointer"
                >
                  <span>🟡</span> <span>MTN MoMo</span>
                </button>
                <button
                  onClick={() => handleConfirmCheckout('wave')}
                  className="min-h-[44px] p-3 rounded-xl bg-cyan-500/15 light:bg-cyan-50 border border-cyan-500/40 text-cyan-300 light:text-cyan-900 font-bold text-xs hover:bg-cyan-500/25 active:scale-[0.98] transition-all text-left flex items-center gap-2 cursor-pointer"
                >
                  <span>🌊</span> <span>Wave Money</span>
                </button>
                <button
                  onClick={() => handleConfirmCheckout('card')}
                  className="min-h-[44px] p-3 rounded-xl bg-[#D4AF37]/15 light:bg-[#F7F4EC] border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#A98720] font-bold text-xs hover:bg-[#D4AF37]/25 active:scale-[0.98] transition-all text-left flex items-center gap-2 cursor-pointer"
                >
                  <span>💳</span> <span>Carte Bancaire</span>
                </button>
              </div>
            </div>
          ) : (
            /* Plans List */
            <div>
              {!plansSub.visible ? (
                <div className="p-6 text-center text-xs text-gray-400 bg-black/40 rounded-2xl border border-white/10">
                  ⚠️ Les forfaits d'abonnement sont temporairement masqués.
                </div>
              ) : (
                <div className={`space-y-3 ${!plansSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                  {!plansSub.active && (
                    <div className="p-3.5 mb-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0 text-amber-500" />
                      <span>Les souscriptions aux forfaits sont temporairement suspendues.</span>
                    </div>
                  )}

                  {sentinelPassSub.visible && (
                    <div className={`p-4 rounded-2xl bg-gradient-to-r from-[#1A160A] to-[#0A0A0A] border border-[#D4AF37]/50 shadow-sm space-y-2 mb-3 ${!sentinelPassSub.active ? 'opacity-50 pointer-events-none select-none' : ''}`}>
                      {!sentinelPassSub.active && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2 mb-2">
                          <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Le Pass Sentinelle est suspendu.</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-serif font-black text-[#D4AF37] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" /> Pass Sentinelle & Privilèges
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                          5 000 FCFA
                        </span>
                      </div>
                      <p className="text-xs text-gray-300">
                        Accès prioritaire aux missions de vérification, insignes dorés et privilèges sentinelles.
                      </p>
                      <button
                        onClick={handleSentinelPassCheckout}
                        className="w-full min-h-[44px] py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Activer le Pass Sentinelle
                      </button>
                    </div>
                  )}

                  {(['FREE', 'PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'] as SubscriptionPlanId[]).map((planKey) => {
                const plan = BUSINESS_PLANS[planKey];
                const isCurrent = userPlan.planId === planKey;
                const price = billingPeriod === 'monthly' ? plan.priceMonthlyXof : plan.priceYearlyXof;

                return (
                  <div 
                    key={planKey}
                    className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                      isCurrent
                        ? 'bg-[#1A160A] light:bg-[#FBF9F4] border-[#D4AF37] light:border-[#D4AF37] shadow-md ring-1 ring-[#D4AF37]/40'
                        : plan.popular
                        ? 'bg-black/40 light:bg-[#FFFDF8] border-[#D4AF37]/50 light:border-[#D4AF37]/50 shadow-sm'
                        : 'bg-black/20 light:bg-[#F7F4EC] border-white/10 light:border-[#E5E0D5]'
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
                          <h3 className="font-serif font-black text-sm text-[#171513] dark:text-white">{plan.name}</h3>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${plan.badgeColor}`}>
                            {planKey === 'FREE' ? 'Gratuit' : formatXof(price)}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 light:text-[#57524D] mt-0.5">{plan.tagline}</p>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-white/10 light:border-[#E5E0D5] pt-2.5">
                      {plan.features.map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs text-gray-300 light:text-[#171513]">
                          <Check className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1">
                      {isCurrent ? (
                        <div className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-[#D4AF37]/15 light:bg-[#F7F4EC] border border-[#D4AF37]/40 light:border-[#D4AF37]/40 text-[#D4AF37] light:text-[#A98720] font-black text-xs text-center flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Plan Actuel</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleSelectPlan(planKey)}
                          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-sm border border-white/20 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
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
          )}

        </div>

        {/* Footer */}
        <div className="p-3.5 bg-black/60 light:bg-[#F7F4EC] border-t border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400 light:text-[#57524D] shrink-0">
          Devise officielle : XOF (FCFA) • Paiement sécurisé mobile & carte
        </div>

      </div>
    </div>
  );
};
