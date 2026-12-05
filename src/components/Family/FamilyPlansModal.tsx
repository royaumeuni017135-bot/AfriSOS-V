import React, { useEffect, useMemo, useState } from 'react';
import { Users, Check, CheckCircle2, AlertCircle, Sparkles, Lock } from 'lucide-react';
import { PopupHeader } from '../Navigation/PopupHeader';
import { OfferConfirmModal } from '../OfferConfirmModal';
import { FAMILY_PLANS, FamilyPlanInfo, subscribeFamilyPlans } from '../../config/familyPlans';
import { priceWithFees } from '../../config/securityPacks';
import { payOfferWithSaspay } from '../../services/offerCheckout';
import { useAuth } from '../../context/AuthContext';
import { useFamilyCircle } from '../../hooks/useFamilyCircle';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';

interface FamilyPlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubscribed?: () => void;
}

const PAID_PLAN_IDS: Array<'PLUS' | 'PRO' | 'MAX'> = ['PLUS', 'PRO', 'MAX'];

export const FamilyPlansModal: React.FC<FamilyPlansModalProps> = ({
  isOpen,
  onClose,
  onSubscribed,
}) => {
  const { user, firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const [familyPlansMap, setFamilyPlansMap] = useState<Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>>(FAMILY_PLANS);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [pendingPlan, setPendingPlan] = useState<'PLUS' | 'PRO' | 'MAX' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const circleUser = useMemo(() => {
    if (!firebaseUser?.uid) return null;
    return {
      uid: firebaseUser.uid,
      id: firebaseUser.uid,
      name: user?.name || firebaseUser.displayName || 'Citoyen AfriSOS',
      email: firebaseUser.email || user?.email || '',
      phone: (user as any)?.phone || '',
    };
  }, [firebaseUser?.uid, firebaseUser?.displayName, firebaseUser?.email, user?.name, user?.email, (user as any)?.phone]);

  const { circle, refreshCircle } = useFamilyCircle(circleUser);

  useEffect(() => {
    if (!isOpen) {
      setPendingPlan(null);
      setErrorMessage(null);
      return;
    }
    const unsub = subscribeFamilyPlans((plans) => {
      setFamilyPlansMap(plans);
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const isMemberNonOwner = Boolean(circle && firebaseUser?.uid && circle.ownerId !== firebaseUser.uid);
  const activePaidPlanName =
    circle && circle.plan !== 'FREE' && circle.active !== false
      ? (familyPlansMap[circle.plan] || FAMILY_PLANS[circle.plan])?.name
      : null;

  const handleSelectPlan = (planId: 'PLUS' | 'PRO' | 'MAX') => {
    setErrorMessage(null);
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Pour souscrire à un forfait AfriSOS Family, connecte-toi avec ton compte Google.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      return;
    }
    if (isMemberNonOwner) {
      setErrorMessage("Tu fais déjà partie d'un cercle géré par un proche : seul le responsable du cercle peut acheter ou changer sa formule.");
      return;
    }
    const info = familyPlansMap[planId] || FAMILY_PLANS[planId];
    if (circle && circle.members.length > info.maxMembers) {
      setErrorMessage(`Ton cercle compte déjà ${circle.members.length} membres : choisis une formule acceptant au moins ce nombre.`);
      return;
    }
    setPendingPlan(planId);
  };

  const handleConfirmPurchase = async () => {
    if (!pendingPlan || !firebaseUser?.uid) return;
    const info = familyPlansMap[pendingPlan] || FAMILY_PLANS[pendingPlan];
    const net = billingCycle === 'monthly' ? info.priceMonthlyXof : info.priceYearlyXof;
    setBusy(true);
    setErrorMessage(null);
    try {
      await payOfferWithSaspay(
        {
          type: 'FAMILY_PLAN',
          itemId: pendingPlan,
          billingPeriod: billingCycle,
          targetId: circle?.id || '',
        },
        priceWithFees(net),
        {
          onWaiting: () => {
            setPendingPlan(null);
            setSuccessMessage("Page de paiement ouverte. Ton abonnement Family s'activera tout seul dès que le paiement est reçu.");
          },
          onPaid: async () => {
            setPendingPlan(null);
            setSuccessMessage(
              `Félicitations ! Ton abonnement ${info.name} est actif. Tu peux consulter ton statut et gérer ta famille dans AfriSOS Family.`
            );
            await refreshCircle();
            onSubscribed?.();
          },
          onError: (msg) => setErrorMessage(msg),
        }
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erreur lors du lancement du paiement.');
    } finally {
      setBusy(false);
    }
  };

  const pendingInfo = pendingPlan ? (familyPlansMap[pendingPlan] || FAMILY_PLANS[pendingPlan]) : null;
  const pendingNet = pendingInfo
    ? (billingCycle === 'monthly' ? pendingInfo.priceMonthlyXof : pendingInfo.priceYearlyXof)
    : 0;

  return (
    <>
      <OfferConfirmModal
        isOpen={Boolean(pendingPlan && pendingInfo)}
        title={pendingInfo ? pendingInfo.name : ''}
        priceLabel={`${priceWithFees(pendingNet).toLocaleString('fr-FR')} FCFA`}
        periodLabel={billingCycle === 'monthly' ? 'par mois' : 'par an'}
        features={pendingInfo ? [`Jusqu'à ${pendingInfo.maxMembers} membres dans ton cercle`, ...pendingInfo.features] : []}
        confirmLabel="Acheter"
        busy={busy}
        onConfirm={handleConfirmPurchase}
        onClose={() => setPendingPlan(null)}
      />

      <div
        data-desktop-overlay="true"
        data-testid="family-plans-modal"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 light:bg-black/45 backdrop-blur-md animate-in fade-in duration-200"
      >
        <div
          className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/40 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-bottom-sheet afrisos-desktop-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <PopupHeader
            icon={Users}
            title="Abonnements AfriSOS Family"
            subtitle="Choisis ta formule et règle directement par Mobile Money"
            onClose={onClose}
          />

          {successMessage && (
            <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-emerald-950/80 light:bg-emerald-50 border border-emerald-500/50 light:border-emerald-300 text-emerald-300 light:text-emerald-800 text-xs flex items-center gap-2.5 shadow-md">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 light:text-emerald-600" />
              <span className="font-semibold">{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-red-950/80 light:bg-red-50 border border-red-500/50 text-red-300 light:text-red-800 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span className="font-semibold">{errorMessage}</span>
            </div>
          )}

          <div className="p-5 overflow-y-auto space-y-4 flex-1 afrisos-keyboard-scroll-pad">
            {/* Statut actuel */}
            <div className="p-3.5 rounded-2xl bg-white/5 light:bg-[#F7F4EC] border border-[#D4AF37]/30 flex items-center justify-between gap-2 flex-wrap">
              <div>
                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#57524D]">
                  Ton statut actuel
                </p>
                <p className="text-xs font-black text-[#D4AF37] light:text-[#A98720]">
                  {activePaidPlanName
                    ? `Vous êtes ${activePaidPlanName}${circle?.isTrial ? ' (Essai gratuit)' : ''}`
                    : 'Aucun abonnement payant actif (Gratuit · 2 membres max)'}
                </p>
              </div>
              {circle?.expiryDate && circle.plan !== 'FREE' && (
                <span className="text-[10px] font-mono text-gray-300 light:text-[#57524D]">
                  Expire le {new Date(circle.expiryDate).toLocaleDateString('fr-FR')}
                </span>
              )}
            </div>

            {isMemberNonOwner && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 light:text-amber-800 text-xs flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Tu es membre d'un cercle géré par un proche. Seul le responsable du cercle peut modifier l'abonnement.</span>
              </div>
            )}

            {/* Toggle Mensuel / Annuel */}
            <div className="flex items-center justify-center p-1 rounded-2xl bg-black/50 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`flex-1 min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] shadow-sm'
                    : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`flex-1 min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] shadow-sm'
                    : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                Annuel (-16% 🎁)
              </button>
            </div>

            {/* Liste des formules payantes */}
            <div className="space-y-3">
              {PAID_PLAN_IDS.map((planKey) => {
                const info = familyPlansMap[planKey] || FAMILY_PLANS[planKey];
                const isCurrent = circle?.plan === planKey && circle?.isTrial !== true;
                const price = priceWithFees(billingCycle === 'monthly' ? info.priceMonthlyXof : info.priceYearlyXof);

                return (
                  <div
                    key={planKey}
                    className={`p-4 rounded-2xl border transition-all space-y-3 relative overflow-hidden ${
                      isCurrent
                        ? 'bg-[#1A160A] light:bg-[#FAF9F5] border-[#D4AF37] ring-2 ring-[#D4AF37]/20'
                        : info.isRecommended
                        ? 'bg-black/40 light:bg-white border-[#D4AF37]/60'
                        : 'bg-black/20 light:bg-[#F9F7F2] border-white/10 light:border-[#E5E0D5]'
                    }`}
                  >
                    {info.isRecommended && (
                      <span className="absolute top-0 right-0 bg-[#D4AF37] text-black text-[9px] font-black uppercase px-3 py-1 rounded-bl-xl font-mono">
                        Recommandé
                      </span>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif font-black text-sm text-[#171513] dark:text-white">
                          {info.name}
                        </h3>
                        <p className="text-xs text-gray-400 light:text-[#57524D]">{info.tagline}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-extrabold bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 shrink-0">
                        {price.toLocaleString('fr-FR')} FCFA / {billingCycle === 'monthly' ? 'mois' : 'an'}
                      </span>
                    </div>

                    <ul className="space-y-1.5 border-t border-white/10 light:border-[#E5E0D5] pt-2.5">
                      {info.features.map((feat, idx) => (
                        <li key={idx} className="flex items-center gap-2 text-xs text-gray-300 light:text-[#171513]">
                          <Check className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      disabled={isMemberNonOwner || busy}
                      onClick={() => handleSelectPlan(planKey)}
                      data-testid={`family-buy-${planKey}`}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-sm hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{isCurrent ? `Prolonger ${info.name}` : `Acheter ${info.name}`}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-3.5 bg-black/60 light:bg-[#F7F4EC] border-t border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400 light:text-[#57524D] shrink-0">
            Devise officielle : XOF (FCFA) • Frais de paiement inclus
          </div>
        </div>
      </div>
    </>
  );
};
