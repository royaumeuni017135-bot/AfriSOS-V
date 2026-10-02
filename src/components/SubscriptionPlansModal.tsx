import React, { useState, useEffect } from 'react';
import {
  X,
  Crown,
  Check,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Zap,
  Lock,
  Clock,
  AlertTriangle,
  AlertCircle,
  Phone,
  Send,
  Info,
  RefreshCw
} from 'lucide-react';
import {
  SubscriptionPlanId,
  UserPlan,
  SubscriptionRequest,
  SubscriptionPaymentMethod,
  AfriSOSCreditAccount
} from '../types';
import { BUSINESS_PLANS, formatXof } from '../config/businessPlans';
import {
  getStoredUserPlan,
  getPaymentMethodsConfig,
  subscribePaymentMethods,
  PaymentMethodConfig,
  PaymentMethodId,
  logAnalyticsEvent
} from '../services/businessService';
import { SubscriptionService } from '../services/SubscriptionService';
import { 
  subscribeToCreditAccount, 
  purchasePlanWithWallet 
} from '../services/walletService';
import { useSubFeature } from '../context/ModuleRegistryContext';
import { useAuth } from '../context/AuthContext';
import { useSentinelPass } from '../hooks/useSentinelPass';
import { SENTINEL_PASS_CONFIG } from '../config/sentinelPass';

const ESTIMATED_VERIFICATION_HOURS = 2;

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
  const { firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const plansSub = useSubFeature('monetization_plans');
  const sentinelPassSub = useSubFeature('monetization_sentinel_pass');
  const sentinelPass = useSentinelPass();

  const [userPlan, setUserPlan] = useState<UserPlan>(getStoredUserPlan());
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<SubscriptionPlanId | null>(null);

  // Form states for manual checkout
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<SubscriptionPaymentMethod>('wave');
  const [payerPhone, setPayerPhone] = useState<string>('+225 ');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [creditAccount, setCreditAccount] = useState<AfriSOSCreditAccount | null>(null);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsub = subscribeToCreditAccount(firebaseUser.uid, setCreditAccount);
    return () => unsub();
  }, [firebaseUser?.uid]);

  // Real-time payment methods configuration and user requests
  const [paymentConfigs, setPaymentConfigs] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(() =>
    getPaymentMethodsConfig()
  );
  const [myRequests, setMyRequests] = useState<SubscriptionRequest[]>([]);

  useEffect(() => {
    if (isOpen) {
      logAnalyticsEvent('premium_viewed', { currentPlan: userPlan.planId });
    }
  }, [isOpen]);

  // Subscribe to system payment methods
  useEffect(() => {
    const unsub = subscribePaymentMethods((configs) => {
      setPaymentConfigs(configs);
    });
    return () => unsub();
  }, []);

  // Subscribe to real-time subscription requests & active subscription
  useEffect(() => {
    if (!firebaseUser?.uid) {
      setMyRequests([]);
      return;
    }

    const unsubReqs = SubscriptionService.subscribeMyRequests(firebaseUser.uid, (requests) => {
      setMyRequests(requests);
    });

    const unsubSub = SubscriptionService.subscribeMySubscription(firebaseUser.uid, (sub) => {
      if (sub && sub.status === 'active') {
        setUserPlan({
          planId: sub.planId,
          status: 'active',
          expiresAt: sub.expiresAt,
          billingPeriod: sub.billingPeriod,
          startedAt: sub.startedAt,
          autoRenew: false
        });
      }
    });

    return () => {
      unsubReqs();
      unsubSub();
    };
  }, [firebaseUser?.uid]);

  if (!isOpen) return null;

  const pendingRequests = myRequests.filter((r) => r.status === 'PENDING');
  const pendingPlanIds = new Set(pendingRequests.map((r) => r.planId));

  const activeMethodConfig = paymentConfigs[selectedPaymentMethod];
  const isSelectedMethodUsable =
    activeMethodConfig?.status === 'ACTIVE' && !!activeMethodConfig?.phoneNumber?.trim();

  const handleSelectPlan = (planId: SubscriptionPlanId) => {
    if (!plansSub.active) {
      alert("⚠️ Les souscriptions aux forfaits sont momentanément suspendues par la municipalité.");
      return;
    }
    if (planId === userPlan.planId) return;

    if (planId === 'FREE') {
      if (userPlan.planId !== 'FREE') {
        setSuccessMessage("Votre abonnement reste actif jusqu'à son expiration.");
      } else {
        setSuccessMessage("Vous êtes déjà sur le plan gratuit Standard AfriSOS.");
      }
      setTimeout(() => setSuccessMessage(null), 4000);
      return;
    }

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour souscrire à un abonnement AfriSOS, vous devez vous connecter avec votre compte Google.");
      return;
    }

    logAnalyticsEvent('premium_checkout_started', { planId, billingPeriod });
    setCheckoutError(null);
    setTransactionRef('');
    setSelectedPlanForCheckout(planId);
  };

  const handleSentinelPassCheckout = async () => {
    if (!sentinelPassSub.active) {
      alert("⚠️ L'achat du Pass Sentinelle est momentanément suspendu par la municipalité.");
      return;
    }
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour acquérir le Pass Sentinelle, veuillez vous connecter avec votre compte Google.");
      return;
    }

    const confirmMsg = sentinelPass.active 
      ? `Voulez-vous renouveler votre Pass Sentinelle & Privilèges (${SENTINEL_PASS_CONFIG.priceXof.toLocaleString()} XOF pour ${SENTINEL_PASS_CONFIG.durationDays} jours supplémentaires) prélevé sur votre compte crédit AfriSOS ?`
      : `Voulez-vous acquérir le Pass Sentinelle & Privilèges (${SENTINEL_PASS_CONFIG.priceXof.toLocaleString()} XOF pour ${SENTINEL_PASS_CONFIG.durationDays} jours) prélevé sur votre compte crédit AfriSOS ?`;

    if (!confirm(confirmMsg)) {
      return;
    }

    try {
      const token = await firebaseUser.getIdToken();
      const idempotencyKey = `pass_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const res = await fetch('/api/wallet/spend', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          type: 'SENTINEL_PASS',
          itemId: 'SENTINEL_PASS',
          idempotencyKey
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMessage(sentinelPass.active 
          ? "Félicitations ! Votre Pass Sentinelle a été renouvelé avec succès." 
          : "Félicitations ! Votre Pass Sentinelle & Privilèges est désormais actif.");
        if (onPlanChanged) onPlanChanged();
        setTimeout(() => setSuccessMessage(null), 5000);
      } else {
        alert(data.error || "Échec de l'achat du Pass Sentinelle (crédit insuffisant ou erreur serveur).");
      }
    } catch (err: any) {
      alert(`Erreur réseau : ${err.message || err}`);
    }
  };

  const handleConfirmWalletPayment = async () => {
    if (!selectedPlanForCheckout || !firebaseUser?.uid) return;
    setCheckoutError(null);
    setIsSubmitting(true);

    const plan = BUSINESS_PLANS[selectedPlanForCheckout];
    const price = billingPeriod === 'monthly' ? plan.priceMonthlyXof : plan.priceYearlyXof;

    if (!creditAccount || creditAccount.availableCredits < price) {
      setCheckoutError(`Solde insuffisant. Votre solde actuel est de ${creditAccount?.availableCredits.toLocaleString() || 0} XOF.`);
      setIsSubmitting(false);
      return;
    }

    try {
      const idempotencyKey = `plan_${firebaseUser.uid}_${selectedPlanForCheckout}_${billingPeriod}_${Date.now()}`;
      const res = await purchasePlanWithWallet(
        firebaseUser.uid,
        selectedPlanForCheckout,
        billingPeriod,
        idempotencyKey
      );

      if (res.success) {
        setSuccessMessage(`Félicitations ! Votre abonnement ${plan.name} est désormais actif.`);
        setSelectedPlanForCheckout(null);
        if (onPlanChanged) onPlanChanged();
        setTimeout(() => setSuccessMessage(null), 5000);
      } else {
        setCheckoutError(res.error || "Une erreur est survenue lors du paiement.");
      }
    } catch (err: any) {
      setCheckoutError(err.message || "Erreur réseau.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelCheckout = () => {
    logAnalyticsEvent('premium_checkout_cancelled', { planId: selectedPlanForCheckout });
    setSelectedPlanForCheckout(null);
    setCheckoutError(null);
  };

  const handleSubmitSubscriptionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanForCheckout) return;
    setCheckoutError(null);

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour souscrire à un abonnement AfriSOS, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (!isSelectedMethodUsable) {
      setCheckoutError("Ce moyen de paiement est momentanément indisponible.");
      return;
    }

    const cleanRef = transactionRef.trim();
    if (!cleanRef || cleanRef.length < 3 || cleanRef.length > 64) {
      setCheckoutError("La référence de transaction SMS est obligatoire (3 à 64 caractères).");
      return;
    }

    const cleanPhone = payerPhone.trim();
    if (!cleanPhone || cleanPhone.length < 8) {
      setCheckoutError("Veuillez saisir le numéro de téléphone utilisé pour le transfert.");
      return;
    }

    const plan = BUSINESS_PLANS[selectedPlanForCheckout];
    const price = billingPeriod === 'monthly' ? plan.priceMonthlyXof : plan.priceYearlyXof;

    setIsSubmitting(true);
    try {
      const res = await SubscriptionService.createSubscriptionRequest({
        userId: firebaseUser.uid,
        userEmail: firebaseUser.email || '',
        planId: selectedPlanForCheckout,
        billingPeriod,
        amountXof: price,
        paymentMethod: selectedPaymentMethod,
        payerPhone: cleanPhone,
        transactionRef: cleanRef
      });

      if (res.success) {
        setSuccessMessage(
          `Demande envoyée. Votre abonnement sera activé après vérification de votre paiement (généralement sous ${ESTIMATED_VERIFICATION_HOURS} heure${ESTIMATED_VERIFICATION_HOURS > 1 ? 's' : ''}).`
        );
        setSelectedPlanForCheckout(null);
        setTransactionRef('');
        if (onPlanChanged) onPlanChanged();
        setTimeout(() => setSuccessMessage(null), 6000);
      } else {
        setCheckoutError(res.error || "Impossible d'enregistrer votre demande d'abonnement.");
      }
    } catch (err: any) {
      setCheckoutError(err.message || "Une erreur est survenue lors de l'envoi de votre demande.");
    } finally {
      setIsSubmitting(false);
    }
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
              <span className="text-[10px] font-mono font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider block">
                Plan Actuel
              </span>
              <span className="text-sm font-black text-[#D4AF37] light:text-[#A98720]">
                {BUSINESS_PLANS[userPlan.planId]?.name || 'Standard AfriSOS'}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase bg-emerald-500/20 text-emerald-400 light:bg-emerald-100 light:text-emerald-800 border border-emerald-500/30 light:border-emerald-200">
              Actif
            </span>
          </div>

          {/* Pending / Recent Subscription Requests Status list */}
          {myRequests.length > 0 && (
            <div className="space-y-2">
              {myRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className={`p-3 rounded-2xl border text-xs space-y-1 ${
                    req.status === 'PENDING'
                      ? 'bg-amber-500/10 light:bg-amber-50 border-amber-500/35 text-amber-300 light:text-amber-900'
                      : req.status === 'APPROVED'
                      ? 'bg-emerald-500/10 light:bg-emerald-50 border-emerald-500/35 text-emerald-300 light:text-emerald-900'
                      : 'bg-red-500/10 light:bg-red-50 border-red-500/35 text-red-300 light:text-red-900'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      {req.status === 'PENDING' && <Clock className="w-3.5 h-3.5 text-amber-400" />}
                      {req.status === 'APPROVED' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      {req.status === 'REJECTED' && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                      <span>
                        {BUSINESS_PLANS[req.planId]?.name || req.planId} ({req.billingPeriod === 'yearly' ? 'Annuel' : 'Mensuel'})
                      </span>
                    </span>
                    <span className="font-mono text-[10px] uppercase font-black px-2 py-0.5 rounded-full border border-current">
                      {req.status === 'PENDING' && 'En attente de validation'}
                      {req.status === 'APPROVED' && 'Approuvée'}
                      {req.status === 'REJECTED' && 'Refusée'}
                    </span>
                  </div>
                  {req.status === 'PENDING' && (
                    <p className="text-[11px] opacity-90">
                      Réf: <strong className="font-mono">{req.transactionRef}</strong> • Transfert {req.amountXof.toLocaleString('fr-FR')} XOF via {req.paymentMethod.toUpperCase()} en cours de vérification.
                    </p>
                  )}
                  {req.status === 'REJECTED' && req.rejectionReason && (
                    <p className="text-[11px] opacity-90 font-medium">
                      Motif du rejet : {req.rejectionReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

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

          {/* Wallet Checkout Section */}
          {selectedPlanForCheckout ? (
            <div className="p-5 rounded-3xl bg-[#121212] light:bg-[#FFFDF8] border border-[#D4AF37] space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-white/10 light:border-[#E5E0D5] pb-3">
                <h3 className="text-sm font-black uppercase text-[#D4AF37] light:text-[#A98720] flex items-center gap-2">
                  <Zap className="w-5 h-5" /> Confirmation d'Abonnement
                </h3>
                <button
                  type="button"
                  onClick={handleCancelCheckout}
                  className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-gray-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-1">
                  <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest font-bold">Plan sélectionné</span>
                  <div className="text-lg font-serif font-black text-white light:text-[#171513]">
                    {BUSINESS_PLANS[selectedPlanForCheckout].name}
                  </div>
                  <div className="text-xl font-black text-[#D4AF37] light:text-[#A98720]">
                    {formatXof(billingPeriod === 'monthly' ? BUSINESS_PLANS[selectedPlanForCheckout].priceMonthlyXof : BUSINESS_PLANS[selectedPlanForCheckout].priceYearlyXof)}
                    <span className="text-xs text-gray-400 font-normal"> / {billingPeriod === 'monthly' ? 'mois' : 'an'}</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-between">
                   <div>
                      <span className="text-[10px] text-gray-400 uppercase font-bold block">Votre Solde Wallet</span>
                      <span className="text-lg font-black text-white">
                        {creditAccount?.availableCredits.toLocaleString('fr-FR') || 0} <span className="text-xs">XOF</span>
                      </span>
                   </div>
                   <button 
                     onClick={() => { onClose(); /* Could open wallet here */ }}
                     className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black uppercase text-[#D4AF37]"
                   >
                     Recharger
                   </button>
                </div>

                {checkoutError && (
                  <div className="p-3.5 rounded-xl bg-red-950/80 light:bg-red-50 border border-red-500/50 text-red-300 light:text-red-800 text-xs flex items-center gap-2.5 shadow-lg animate-in shake-x">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    <span className="font-semibold">{checkoutError}</span>
                  </div>
                )}

                <button
                  onClick={handleConfirmWalletPayment}
                  disabled={isSubmitting}
                  className={`w-full min-h-[50px] py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-xl transition-all active:scale-95 ${
                    isSubmitting
                      ? 'bg-gray-800 text-gray-500 cursor-wait'
                      : 'bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] hover:brightness-110'
                  }`}
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                  <span>
                    {isSubmitting ? 'Paiement sécurisé en cours...' : "Confirmer le paiement et s'abonner"}
                  </span>
                </button>

                <p className="text-[10px] text-gray-500 text-center px-4 leading-relaxed">
                  Le montant sera débité de votre solde AfriSOS. L'abonnement est actif immédiatement après la transaction.
                </p>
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
                    <div
                      className={`p-4 rounded-2xl bg-gradient-to-r from-[#1A160A] to-[#0A0A0A] border border-[#D4AF37]/50 shadow-sm space-y-2 mb-3 ${
                        !sentinelPassSub.active ? 'opacity-50 pointer-events-none select-none' : ''
                      }`}
                    >
                      {!sentinelPassSub.active && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2 mb-2">
                          <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Le Pass Sentinelle est suspendu.</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-serif font-black text-[#D4AF37] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" /> Pass Sentinelle & Privilèges
                          {sentinelPass.active && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[8px] uppercase">ACTIF</span>
                          )}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                          {SENTINEL_PASS_CONFIG.priceXof.toLocaleString()} XOF
                        </span>
                      </div>
                      <p className="text-xs text-gray-300">
                        Accès prioritaire aux missions de vérification, insignes dorés et privilèges sentinelles pour {SENTINEL_PASS_CONFIG.durationDays} jours.
                      </p>
                      <button
                        onClick={handleSentinelPassCheckout}
                        className="w-full min-h-[44px] py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> 
                        {sentinelPass.active ? 'Prolonger mon Pass' : 'Acquérir le Pass Sentinelle'}
                      </button>
                      {sentinelPass.active && sentinelPass.expiresAt && (
                        <p className="text-[9px] text-gray-400 text-center">
                          Expire le : {new Date(sentinelPass.expiresAt).toLocaleDateString('fr-FR')}
                        </p>
                      )}
                    </div>
                  )}

                  {(['FREE', 'PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'] as SubscriptionPlanId[]).map((planKey) => {
                    const plan = BUSINESS_PLANS[planKey];
                    const isCurrent = userPlan.planId === planKey;
                    const isPending = pendingPlanIds.has(planKey);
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
                              <h3 className="font-serif font-black text-sm text-[#171513] dark:text-white">
                                {plan.name}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${plan.badgeColor}`}
                              >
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
                          ) : isPending ? (
                            <div className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-amber-500/15 light:bg-amber-50 border border-amber-500/40 text-amber-300 light:text-amber-800 font-black text-xs text-center flex items-center justify-center gap-2">
                              <Clock className="w-4 h-4 text-amber-400" />
                              <span>⏳ Demande en attente de validation</span>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleSelectPlan(planKey)}
                              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-sm border border-white/20 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                              <span>{planKey === 'FREE' ? 'Passer au Gratuit' : `Choisir ${plan.name}`}</span>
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
          Devise officielle : XOF (FCFA) • Validation souveraine des paiements Mobile Money
        </div>
      </div>
    </div>
  );
};
