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
  RefreshCw,
  Upload,
  Smartphone
} from 'lucide-react';
import { PopupHeader } from './Navigation/PopupHeader';
import {
  SubscriptionPlanId,
  UserPlan,
  SubscriptionRequest,
  SubscriptionPaymentMethod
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
import { payOfferWithSaspay, isSaspayEnabled } from '../services/offerCheckout';
import { priceWithFees } from '../config/securityPacks';
import { OfferConfirmModal } from './OfferConfirmModal';
import { MediaUploadService } from '../services/MediaUploadService';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { useSubFeature } from '../context/ModuleRegistryContext';
import { useAuth } from '../context/AuthContext';
import { assertEmailVerifiedForAction } from '../utils/emailVerificationGuard';
import { useSentinelPass } from '../hooks/useSentinelPass';
import { useLaunchPricing, netWithLaunch } from '../hooks/useLaunchPricing';
import { SENTINEL_PASS_CONFIG } from '../config/sentinelPass';

const ESTIMATED_VERIFICATION_HOURS = 2;

const getNowLocalDateTime = () => {
  const d = new Date();
  const pad = (n: number) => n < 10 ? '0' + n : n;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const getMinLocalDateTime = () => {
  const d = new Date(Date.now() - 72 * 3600 * 1000);
  const pad = (n: number) => n < 10 ? '0' + n : n;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface SubscriptionPlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanChanged?: () => void;
  initialPlanId?: SubscriptionPlanId | null;
  initialFocus?: 'sentinel_pass' | 'plans' | null;
}

const PAYMENT_METHODS_LIST: { id: SubscriptionPaymentMethod; name: string }[] = [
  { id: 'wave', name: 'Wave' },
  { id: 'orange_money', name: 'Orange Money' },
  { id: 'mtn_momo', name: 'MTN MoMo' },
  { id: 'moov_money', name: 'Moov Money' }
];

export const SubscriptionPlansModal: React.FC<SubscriptionPlansModalProps> = ({
  isOpen,
  onClose,
  onPlanChanged,
  initialPlanId = null,
  initialFocus = null
}) => {
  const { firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const plansSub = useSubFeature('monetization_plans');
  const sentinelPassSub = useSubFeature('monetization_sentinel_pass');
  const sentinelModuleSub = useSubFeature('sentinel');
  const isSentinelPassOffered = sentinelPassSub.visible && sentinelPassSub.active && sentinelModuleSub.active;
  const walletSub = useSubFeature('wallet');
  const sentinelPass = useSentinelPass();

  const [userPlan, setUserPlan] = useState<UserPlan>(getStoredUserPlan());
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<SubscriptionPlanId | null>(null);
  const [showAllPlans, setShowAllPlans] = useState(false);

  // Form states for manual checkout request
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<SubscriptionPaymentMethod>('wave');
  const [payerPhone, setPayerPhone] = useState<string>('+225 ');
  const [payerName, setPayerName] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [transferTimestamp, setTransferTimestamp] = useState<string>(getNowLocalDateTime());
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofObjectKey, setProofObjectKey] = useState<string>('');
  const [isUploadingProof, setIsUploadingProof] = useState<boolean>(false);
  const [proofUploadProgress, setProofUploadProgress] = useState<number>(0);
  const fileInputId = 'subscription_proof_file_input';

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { creditAccount } = useWalletBalance(firebaseUser?.uid);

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

  const [showPassConfirm, setShowPassConfirm] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [saspayOn, setSaspayOn] = useState(false);
  useEffect(() => {
    if (!isOpen) {
      setShowAllPlans(false);
      setSelectedPlanForCheckout(null);
      setShowPassConfirm(false);
      setCheckoutError(null);
      return;
    }
    void isSaspayEnabled().then(setSaspayOn);
    if (initialFocus === 'sentinel_pass' && isSentinelPassOffered && !isGuest && firebaseUser) {
      setShowPassConfirm(true);
    } else if (initialPlanId && initialPlanId !== 'FREE' && plansSub.active && !isGuest && firebaseUser) {
      setSelectedPlanForCheckout(initialPlanId);
    }
  }, [isOpen, initialPlanId, initialFocus, isSentinelPassOffered, plansSub.active, isGuest, firebaseUser]);

  const launchOffers = useLaunchPricing();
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
    if (planId === 'FREE' && planId === userPlan.planId) return;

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

    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      return;
    }

    logAnalyticsEvent('premium_checkout_started', { planId, billingPeriod });
    setCheckoutError(null);
    setTransactionRef('');
    setPayerPhone('+225 ');
    setPayerName(firebaseUser?.displayName || '');
    setTransferTimestamp(getNowLocalDateTime());
    handleRemoveProof();
    setSelectedPlanForCheckout(planId);
  };

  const handleSentinelPassCheckout = async () => {
    if (!isSentinelPassOffered) {
      alert("⚠️ Le Pass Sentinelle n'est pas disponible tant que le module Sentinelle est « bientôt disponible ».");
      return;
    }
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour acquérir le Pass Sentinelle, veuillez vous connecter avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      return;
    }

    setShowPassConfirm(true);
  };

  const doSentinelPayment = async () => {
    setPassBusy(true);
    await payOfferWithSaspay(
      { type: 'SENTINEL_PASS' },
      priceWithFees(SENTINEL_PASS_CONFIG.priceXof),
      {
        onWaiting: () => setSuccessMessage("Page de paiement ouverte. Ton Pass s'activera tout seul après le paiement."),
        onPaid: () => {
          setSuccessMessage(sentinelPass.active
            ? "Félicitations ! Votre Pass Sentinelle a été renouvelé avec succès."
            : "Félicitations ! Votre Pass Sentinelle & Privilèges est désormais actif.");
          if (onPlanChanged) onPlanChanged();
          setTimeout(() => setSuccessMessage(null), 5000);
        },
        onError: (m) => alert(m)
      }
    );
    setPassBusy(false);
    setShowPassConfirm(false);
  };

  const handleConfirmWalletPayment = async () => {
    if (!selectedPlanForCheckout) return;
    if (isGuest || !firebaseUser?.uid) {
      triggerAuthRequiredModal("Pour souscrire à un abonnement AfriSOS, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      return;
    }
    setCheckoutError(null);
    setIsSubmitting(true);
    const plan = BUSINESS_PLANS[selectedPlanForCheckout];
    const net = planNet(selectedPlanForCheckout, billingPeriod);
    try {
      await payOfferWithSaspay(
        { type: 'PLAN_SUBSCRIPTION', itemId: selectedPlanForCheckout, billingPeriod },
        priceWithFees(net),
        {
          onWaiting: () => {
            setSelectedPlanForCheckout(null);
            setSuccessMessage(`Page de paiement ouverte. Ton abonnement ${plan.name} s'activera tout seul après le paiement.`);
          },
          onPaid: () => {
            setSuccessMessage(`Félicitations ! Votre abonnement ${plan.name} est désormais actif.`);
            if (onPlanChanged) onPlanChanged();
            setTimeout(() => setSuccessMessage(null), 5000);
          },
          onError: (m) => setCheckoutError(m)
        }
      );
    } catch (err: any) {
      setCheckoutError(err.message || "Erreur réseau.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (proofPreviewUrl && proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    const localUrl = URL.createObjectURL(file);
    setProofPreviewUrl(localUrl);
    setProofObjectKey('');
    setCheckoutError(null);
    setIsUploadingProof(true);
    setProofUploadProgress(10);
    try {
      const res = await MediaUploadService.uploadFile(
        file,
        'subscriptions/proofs',
        (_status, percent) => {
          setProofUploadProgress(percent);
        }
      );
      if (res.success && (res.objectKey || res.mediaUrl)) {
        setProofObjectKey(res.objectKey || res.mediaUrl);
      } else {
        setCheckoutError(res.error || "Échec du téléversement de la capture d'écran.");
      }
    } catch (err: any) {
      setCheckoutError(err?.message || "Erreur réseau lors du téléversement.");
    } finally {
      setIsUploadingProof(false);
    }
  };

  const handleRemoveProof = () => {
    if (proofPreviewUrl && proofPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofPreviewUrl(null);
    setProofObjectKey('');
  };

  const handleSubmitSubscriptionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanForCheckout) return;
    setCheckoutError(null);

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour souscrire à un abonnement AfriSOS, vous devez vous connecter avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      return;
    }
    if (!isSelectedMethodUsable) {
      setCheckoutError("Ce moyen de paiement est momentanément indisponible.");
      return;
    }
    const cleanRef = transactionRef.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanRef || cleanRef.length < 3 || cleanRef.length > 64) {
      setCheckoutError("La référence de transaction SMS est obligatoire (3 à 64 caractères).");
      return;
    }
    const cleanPhone = payerPhone.trim();
    if (!cleanPhone || cleanPhone.length < 8) {
      setCheckoutError("Veuillez saisir le numéro de téléphone utilisé pour le transfert.");
      return;
    }
    if (!proofObjectKey) {
      setCheckoutError("La capture d'écran du reçu de paiement est obligatoire.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await SubscriptionService.createSubscriptionRequest({
        userId: firebaseUser.uid,
        userEmail: firebaseUser.email || '',
        planId: selectedPlanForCheckout,
        billingPeriod,
        paymentMethod: selectedPaymentMethod,
        payerPhone: cleanPhone,
        payerName: payerName.trim() || firebaseUser.email || 'Citoyen AfriSOS',
        transactionRef: cleanRef,
        transferTimestamp,
        proofMediaUrl: proofObjectKey
      });

      if (res.success) {
        setSuccessMessage("Demande reçue, en attente de validation");
        setSelectedPlanForCheckout(null);
        setTransactionRef('');
        setPayerPhone('+225 ');
        setPayerName('');
        handleRemoveProof();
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

  const handleCancelCheckout = () => {
    logAnalyticsEvent('premium_checkout_cancelled', { planId: selectedPlanForCheckout });
    setSelectedPlanForCheckout(null);
    setCheckoutError(null);
    handleRemoveProof();
  };

  const handleCopyNumber = (id: string, num: string) => {
    navigator.clipboard.writeText(num);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 3000);
  };

  const isWalletActive = walletSub.active || saspayOn;
  const shownPrice = (n: number) => (saspayOn ? priceWithFees(n) : n);
  // Le prix de lancement s'applique à la première souscription d'un forfait, jamais à son renouvellement
  const planNet = (key: SubscriptionPlanId, period: 'monthly' | 'yearly') =>
    netWithLaunch(userPlan.planId === key && userPlan.status === 'active' ? null : launchOffers, key, period, BUSINESS_PLANS[key].priceMonthlyXof, BUSINESS_PLANS[key].priceYearlyXof);

  return (
    <>
    <OfferConfirmModal
      isOpen={showPassConfirm}
      title={sentinelPass.active ? 'Prolonger mon Pass Sentinelle' : 'Pass Sentinelle & Privilèges'}
      priceLabel={`${priceWithFees(SENTINEL_PASS_CONFIG.priceXof).toLocaleString('fr-FR')} FCFA`}
      periodLabel={`pour ${SENTINEL_PASS_CONFIG.durationDays} jours`}
      features={SENTINEL_PASS_CONFIG.features}
      busy={passBusy}
      onConfirm={doSentinelPayment}
      onClose={() => setShowPassConfirm(false)}
    />
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 light:bg-black/45 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/40 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-bottom-sheet afrisos-desktop-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <PopupHeader icon={Crown} title="Abonnements AfriSOS" subtitle="Chauffeurs, Indépendants & Flottes Professionnelles" onClose={onClose} />

        {/* Success Banner */}
        {successMessage && (
          <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-emerald-950/80 light:bg-emerald-50 border border-emerald-500/50 light:border-emerald-300 text-emerald-300 light:text-emerald-800 text-xs flex items-center gap-2.5 shadow-md animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 light:text-emerald-600" />
            <span className="font-semibold">{successMessage}</span>
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-5 flex-1 afrisos-keyboard-scroll-pad">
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

          {/* Checkout Section */}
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

              {/* WALLET ACTIVE PAYMENT FLOW */}
              {isWalletActive ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-1">
                    <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest font-bold">Plan sélectionné</span>
                    <div className="text-lg font-serif font-black text-white light:text-[#171513]">
                      {BUSINESS_PLANS[selectedPlanForCheckout].name}
                    </div>
                    <div className="text-xl font-black text-[#D4AF37] light:text-[#A98720]">
                      {formatXof(shownPrice(planNet(selectedPlanForCheckout, billingPeriod)))}
                      <span className="text-xs text-gray-400 font-normal"> / {billingPeriod === 'monthly' ? 'mois' : 'an'}</span>
                    </div>
                    <ul className="pt-2 space-y-1.5">
                      {BUSINESS_PLANS[selectedPlanForCheckout].features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-200 light:text-[#171513]">
                          <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400 light:text-emerald-700" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs text-gray-300">
                    Paiement direct par Mobile Money (Orange, MTN, Moov, Wave). Frais inclus dans le prix.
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
                      {isSubmitting ? 'Ouverture du paiement...' : 'Acheter'}
                    </span>
                  </button>
                  <p className="text-[10px] text-gray-500 text-center px-4 leading-relaxed">
                    Le montant sera débité de votre solde AfriSOS. L'abonnement est actif immédiatement après la transaction.
                  </p>
                </div>
              ) : (
                /* DIRECT MANUAL PAYMENT REQUEST FORM (WALLET NOT ACTIVE) */
                <form onSubmit={handleSubmitSubscriptionRequest} className="space-y-4">
                  <div className="p-4 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-1">
                    <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest font-bold">Plan sélectionné</span>
                    <div className="text-lg font-serif font-black text-white light:text-[#171513]">
                      {BUSINESS_PLANS[selectedPlanForCheckout].name}
                    </div>
                    <div className="text-xl font-black text-[#D4AF37] light:text-[#A98720]">
                      {formatXof(billingPeriod === 'monthly' ? BUSINESS_PLANS[selectedPlanForCheckout].priceMonthlyXof : BUSINESS_PLANS[selectedPlanForCheckout].priceYearlyXof)}
                      <span className="text-xs text-gray-400 font-normal"> / {billingPeriod === 'monthly' ? 'mois' : 'an'} (Montant fixe)</span>
                    </div>
                  </div>

                  {checkoutError && (
                    <div className="p-3.5 rounded-xl bg-red-950/80 light:bg-red-50 border border-red-500/50 text-red-300 light:text-red-800 text-xs flex items-center gap-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                      <span className="font-semibold">{checkoutError}</span>
                    </div>
                  )}

                  {/* 1. OPERATEUR */}
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1.5 uppercase font-mono font-bold">1. Réseau Mobile Money</label>
                    <div className="grid grid-cols-2 gap-2">
                      {PAYMENT_METHODS_LIST.map(op => {
                        const cfg = paymentConfigs[op.id];
                        const isAct = cfg?.status === 'ACTIVE' && Boolean(cfg?.phoneNumber?.trim());
                        const isSelected = selectedPaymentMethod === op.id;
                        return (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => setSelectedPaymentMethod(op.id)}
                            className={`py-2 px-3 rounded-xl text-[11px] font-bold border text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                              isSelected
                                ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]'
                                : 'bg-white/5 text-gray-300 border-gray-800 hover:border-gray-700'
                            }`}
                          >
                            <span className="truncate">{cfg?.name || op.name}</span>
                            {!isAct && (
                              <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                                Indispo
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* NUMERO DE DEPOT OFFICIEL */}
                  {activeMethodConfig?.phoneNumber && activeMethodConfig?.status === 'ACTIVE' ? (
                    <div className="p-3.5 rounded-2xl bg-black/50 border border-[#D4AF37]/40 text-xs space-y-1">
                      <div className="text-[10px] text-gray-400 font-mono">Numéro de dépôt officiel AfriSOS ({activeMethodConfig.name}) :</div>
                      <div className="text-sm font-black text-[#D4AF37] font-mono flex items-center justify-between bg-black p-2.5 rounded-xl border border-[#D4AF37]/20">
                        <span>{activeMethodConfig.phoneNumber}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyNumber(activeMethodConfig.id, activeMethodConfig.phoneNumber)}
                          className="text-[10px] px-2 py-1 rounded bg-[#D4AF37]/20 hover:bg-[#D4AF37] hover:text-black text-[#D4AF37] font-bold transition-all cursor-pointer"
                        >
                          {copiedId === activeMethodConfig.id ? '✓ Copié' : 'Copier'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                      ⚠️ Ce moyen de paiement est momentanément indisponible.
                    </div>
                  )}

                  {/* 2. NUMERO EMETTEUR & NOM */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] text-gray-400 mb-1 uppercase font-mono font-bold">2. Numéro émetteur</label>
                      <input
                        type="tel"
                        required
                        placeholder="+225 07..."
                        value={payerPhone}
                        onChange={e => setPayerPhone(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-white/5 border border-gray-800 text-white text-xs font-mono outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-400 mb-1 uppercase font-mono font-bold">3. Nom du compte</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Kouamé Jean"
                        value={payerName}
                        onChange={e => setPayerName(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-white/5 border border-gray-800 text-white text-xs outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  {/* 4. DATE ET HEURE */}
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1 uppercase font-mono font-bold">4. Date et heure du transfert</label>
                    <input
                      type="datetime-local"
                      required
                      min={getMinLocalDateTime()}
                      max={getNowLocalDateTime()}
                      value={transferTimestamp}
                      onChange={e => setTransferTimestamp(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-white/5 border border-gray-800 text-white text-xs font-mono outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  {/* 5. REFERENCE TRANSACTION */}
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1 uppercase font-mono font-bold">5. Référence de transaction (SMS)</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: CI230987.1234.A01928"
                      value={transactionRef}
                      onChange={e => setTransactionRef(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                      className="w-full p-2.5 rounded-xl bg-white/5 border border-gray-800 text-white text-xs font-mono uppercase tracking-wider outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  {/* 6. CAPTURE DU REÇU (subscriptions/proofs) */}
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1 uppercase font-mono font-bold flex items-center justify-between">
                      <span>6. Capture d'écran du reçu (Dossier sécurisé)</span>
                      {proofObjectKey && <span className="text-emerald-400 font-normal">Reçu prêt ✓</span>}
                    </label>
                    {proofPreviewUrl ? (
                      <div className="relative p-2 rounded-2xl bg-white/5 border border-emerald-500/40 flex items-center gap-3">
                        <img src={proofPreviewUrl} alt="Reçu" className="w-12 h-12 object-cover rounded-xl border border-gray-800" />
                        <div className="flex-1 min-w-0 text-xs">
                          <div className="text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Prêt
                          </div>
                          <div className="text-[10px] text-gray-400 truncate font-mono">
                            {proofObjectKey || 'Téléversé'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveProof}
                          className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          id={fileInputId}
                          type="file"
                          accept="image/*"
                          required
                          onChange={handleScreenshotUpload}
                          className="hidden"
                        />
                        <label
                          htmlFor={fileInputId}
                          className="w-full p-3.5 rounded-2xl bg-white/5 border border-dashed border-gray-700 hover:border-[#D4AF37] flex flex-col items-center justify-center gap-1 cursor-pointer transition-all"
                        >
                          <Upload className="w-4 h-4 text-[#D4AF37]" />
                          <span className="text-xs font-bold text-gray-300">
                            {isUploadingProof ? `Téléversement... ${proofUploadProgress}%` : "Sélectionner la capture du reçu"}
                          </span>
                          <span className="text-[9px] text-gray-500 font-mono">JPG, PNG, WEBP max 5 Mo</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* SOUMISSION */}
                  <button
                    type="submit"
                    disabled={isSubmitting || isUploadingProof || !proofObjectKey}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-xs active:scale-95 transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{isSubmitting ? 'Envoi de la demande...' : "Soumettre ma demande d'abonnement"}</span>
                  </button>
                  <p className="text-[10px] text-gray-400 text-center px-2">
                    Après envoi, votre demande sera examinée par l'administration (message : "Demande reçue, en attente de validation").
                  </p>
                </form>
              )}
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

                  {isSentinelPassOffered && (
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
                          {priceWithFees(SENTINEL_PASS_CONFIG.priceXof).toLocaleString()} XOF
                        </span>
                      </div>
                      <p className="text-xs text-gray-300 light:text-[#57524D]">
                        Tous les privilèges Sentinelle inclus pendant {SENTINEL_PASS_CONFIG.durationDays} jours :
                      </p>
                      <ul className="space-y-1.5 border-t border-white/10 light:border-[#E5E0D5] pt-2">
                        {SENTINEL_PASS_CONFIG.features.map((feat, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-xs text-gray-300 light:text-[#171513]">
                            <Check className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                      <button
                        onClick={handleSentinelPassCheckout}
                        className="w-full min-h-[44px] py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow hover:bg-[#E6C75A] transition-all cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> 
                        {sentinelPass.active ? 'Prolonger mon Pass' : 'Acheter le Pass'}
                      </button>
                      {sentinelPass.active && sentinelPass.expiresAt && (
                        <p className="text-[9px] text-gray-400 text-center">
                          Expire le : {new Date(sentinelPass.expiresAt).toLocaleDateString('fr-FR')}
                        </p>
                      )}
                    </div>
                  )}

                  {initialPlanId && initialPlanId !== 'FREE' && initialFocus === 'plans' && !selectedPlanForCheckout && !showAllPlans && (
                    <div className="p-3 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 flex items-center justify-between gap-2" data-testid="plans-focused-note">
                      <span className="text-xs font-bold text-[#D4AF37] light:text-[#7A5F10]">Offre choisie : {BUSINESS_PLANS[initialPlanId].name}</span>
                      <button type="button" onClick={() => setShowAllPlans(true)} className="min-h-[44px] px-2 text-xs font-bold underline text-gray-300 light:text-[#171513]">Voir tous les forfaits</button>
                    </div>
                  )}
                  {(['FREE', 'PREMIUM_CHAUFFEUR', 'COMMUNAUTE', 'PRO', 'ENTERPRISE'] as SubscriptionPlanId[])
                    .filter((k) => !(initialPlanId && initialPlanId !== 'FREE' && initialFocus === 'plans' && !showAllPlans) || k === initialPlanId)
                    .map((planKey) => {
                    const plan = BUSINESS_PLANS[planKey];
                    const isCurrent = userPlan.planId === planKey;
                    const isPending = pendingPlanIds.has(planKey);
                    const price = planNet(planKey, billingPeriod);
                    const launchInfo = launchOffers?.[planKey];
                    const onLaunch = Boolean(launchInfo && launchInfo.active && launchInfo.remaining > 0);

                    return (
                      <div
                        key={planKey}
                        className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                          isCurrent
                            ? 'bg-[#1A160A] light:bg-[#FAF9F5] border-[#D4AF37] shadow-xl ring-2 ring-[#D4AF37]/20'
                            : planKey === 'ENTERPRISE'
                            ? 'bg-[#0F0B05] light:bg-white border-[#D4AF37] light:border-[#D4AF37] shadow-lg ring-1 ring-[#D4AF37]/40'
                            : plan.popular
                            ? 'bg-black/40 light:bg-white border-[#D4AF37]/50 shadow-sm'
                            : 'bg-black/20 light:bg-[#F9F7F2] border-white/10 light:border-[#E5E0D5]'
                        }`}
                      >
                        {(plan.popular || planKey === 'ENTERPRISE') && !isCurrent && (
                          <span className="absolute top-0 right-0 bg-[#D4AF37] text-black text-[9px] font-black uppercase px-3 py-1 rounded-bl-xl font-mono shadow-sm">
                            {planKey === 'ENTERPRISE' ? 'RECOMMANDÉ' : 'Populaire'}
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
                                {planKey === 'FREE' ? 'Gratuit' : formatXof(shownPrice(price))}
                              </span>
                            </div>
                            {onLaunch && launchInfo && (
                              <p className="text-xs font-bold text-emerald-400 light:text-emerald-800 mt-0.5" data-testid={`launch-note-${planKey}`}>
                                Prix de lancement : il reste {launchInfo.remaining} offre{launchInfo.remaining > 1 ? 's' : ''} sur {launchInfo.limit} (puis {formatXof(shownPrice(billingPeriod === 'monthly' ? plan.priceMonthlyXof : plan.priceYearlyXof))})
                              </p>
                            )}
                            <p className="text-xs text-gray-400 light:text-[#57524D] mt-0.5">{plan.tagline}</p>
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-white/10 light:border-[#E5E0D5] pt-2.5">
                          {plan.features.map((feat, idx) => (
                            <div key={idx} className="flex items-center gap-2 text-xs text-gray-300 light:text-[#171513]">
                              <Check className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                              <span className="flex-1">
                                {feat.includes('(Bientôt)') ? (
                                  <span className="flex items-center gap-1.5 justify-between w-full">
                                    <span>{feat.replace('(Bientôt)', '').trim()}</span>
                                    <span className="px-1.5 py-0.2 rounded bg-gray-500/20 text-gray-400 text-[8px] font-black uppercase tracking-tighter border border-gray-500/30">
                                      Bientôt
                                    </span>
                                  </span>
                                ) : (
                                  feat
                                )}
                              </span>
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
    </>
  );
};
