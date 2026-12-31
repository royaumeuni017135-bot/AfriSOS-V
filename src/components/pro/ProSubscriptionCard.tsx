import React, { useState } from 'react';
import { Crown, AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';
import { UserPlan } from '../../types';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import { ProButton } from './ProButton';
import { priceWithFees } from '../../config/securityPacks';
import { payOfferWithSaspay } from '../../services/offerCheckout';
import { splitInvoice } from '../../utils/proBilling';
import { netWithLaunch } from '../../hooks/useLaunchPricing';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProSubscriptionCardProps {
  userPlan: UserPlan;
  onOpenPlans: () => void;
  /** Propriétaire uniquement : permet de renouveler en un clic. */
  canRenew?: boolean;
  onRenewed?: () => void;
}

export const ProSubscriptionCard: React.FC<ProSubscriptionCardProps> = ({
  userPlan,
  onOpenPlans,
  canRenew = false,
  onRenewed
}) => {
  const { t, lang } = useProLanguage();
  const [renewBusy, setRenewBusy] = useState(false);
  const [renewMsg, setRenewMsg] = useState<string | null>(null);
  const planInfo = BUSINESS_PLANS[userPlan.planId] || BUSINESS_PLANS.FREE;
  const isPaidPlan =
    userPlan.planId === 'PREMIUM_CHAUFFEUR' ||
    userPlan.planId === 'COMMUNAUTE' ||
    userPlan.planId === 'PRO' ||
    userPlan.planId === 'ENTERPRISE';

  // Calculate days remaining dynamically from expiresAt
  const calculateDaysRemaining = (): number => {
    if (!userPlan.expiresAt) return 30;
    const expDate = new Date(userPlan.expiresAt);
    const now = new Date();
    const diffTime = expDate.getTime() - now.getTime();
    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return days > 0 ? days : 0;
  };

  const daysRemaining = calculateDaysRemaining();
  const maxDays = userPlan.billingPeriod === 'yearly' ? 365 : 30;
  const progressPercent = Math.min(100, Math.max(0, Math.round((daysRemaining / maxDays) * 100)));

  const isWarning = isPaidPlan && daysRemaining <= 7 && daysRemaining > 3;
  const isCritical = isPaidPlan && daysRemaining <= 3;

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-mono text-[#57524D] dark:text-[#CBD5E1] font-bold uppercase tracking-wider block">
              {t("Statut d'abonnement", 'Subscription status')}
            </span>
            <h3 className="text-sm font-serif font-black text-[#171513] dark:text-white truncate">
              {isPaidPlan ? t(`Vous êtes ${planInfo.name}`, `You are ${planInfo.name}`) : t('Aucun abonnement payant (Découverte gratuit)', 'No paid subscription (Free Discovery)')}
            </h3>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 shrink-0">
          {isPaidPlan ? (userPlan.billingPeriod === 'yearly' ? t('Annuel', 'Yearly') : t('Mensuel', 'Monthly')) : t('Gratuit', 'Free')}
        </span>
      </div>

      {/* Expiry Alerts for Paid Plans only */}
      {isCritical && (
        <div className="p-3 rounded-xl bg-red-100 dark:bg-red-950/40 border border-red-500/40 text-[#991B1B] dark:text-[#FF8A80] text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <strong className="block font-bold">{t('Expiration imminente', 'Expiring soon')}</strong>
            <span>{t(`Il reste ${daysRemaining} jour(s). Renouvelez pour éviter l'interruption.`, `${daysRemaining} day(s) left. Renew to avoid any interruption.`)}</span>
          </div>
        </div>
      )}

      {isWarning && (
        <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/40 border border-amber-500/40 text-[#92400E] dark:text-[#FCD34D] text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <strong className="block font-bold">{t(`Échéance proche (${daysRemaining} jours restants)`, `Due date approaching (${daysRemaining} days left)`)}</strong>
            <span>{t('Pensez à renouveler votre abonnement.', 'Remember to renew your subscription.')}</span>
          </div>
        </div>
      )}

      {/* Progress Bar (Paid plans only) */}
      {isPaidPlan && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <span className="text-[#57524D] dark:text-[#CBD5E1]">{t('Période de validité :', 'Validity period:')}</span>
            <span className="font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37]">
              {daysRemaining === 0 ? t('Expiré', 'Expired') : t(`${daysRemaining} jour(s) restant(s)`, `${daysRemaining} day(s) left`)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                isCritical
                  ? 'bg-red-500'
                  : isWarning
                  ? 'bg-amber-500'
                  : 'bg-[#D4AF37]'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Détail du prix et renouvellement en un clic (pas de renouvellement automatique) */}
      {isPaidPlan && (() => {
        const net = netWithLaunch(null, userPlan.planId, userPlan.billingPeriod === 'yearly' ? 'yearly' : 'monthly', planInfo.priceMonthlyXof, planInfo.priceYearlyXof);
        if (!net || net <= 0) return null;
        const inv = splitInvoice(net, priceWithFees(net));
        return (
          <div className="space-y-2" data-testid="pro-renew-block">
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]" data-testid="pro-renew-breakdown">
              {lang === 'en' ? (
                <>Next payment: {inv.netXof.toLocaleString('en-GB')} F + payment fees {inv.feesXof.toLocaleString('en-GB')} F = <strong className="text-[#171513] dark:text-white">{inv.totalXof.toLocaleString('en-GB')} F</strong>. No automatic debit: you renew whenever you want, remaining days are kept.</>
              ) : (
                <>Prochain paiement : {inv.netXof.toLocaleString('fr-FR')} F + frais de paiement {inv.feesXof.toLocaleString('fr-FR')} F = <strong className="text-[#171513] dark:text-white">{inv.totalXof.toLocaleString('fr-FR')} F</strong>. Pas de prélèvement automatique : vous renouvelez quand vous le souhaitez, les jours restants sont conservés.</>
              )}
            </p>
            {canRenew && (
              <ProButton
                variant="primary"
                isLoading={renewBusy}
                data-testid="pro-renew-btn"
                onClick={async () => {
                  setRenewBusy(true);
                  setRenewMsg(null);
                  await payOfferWithSaspay(
                    { type: 'PLAN_SUBSCRIPTION', itemId: userPlan.planId, billingPeriod: userPlan.billingPeriod === 'yearly' ? 'yearly' : 'monthly' },
                    inv.totalXof,
                    {
                      onWaiting: () => setRenewMsg(t("Page de paiement ouverte. Votre abonnement sera prolongé tout seul après le paiement.", 'Payment page opened. Your subscription will be extended automatically once paid.')),
                      onPaid: () => { setRenewMsg(t('Abonnement prolongé. Merci !', 'Subscription extended. Thank you!')); onRenewed?.(); },
                      onError: (m) => setRenewMsg(m)
                    }
                  );
                  setRenewBusy(false);
                }}
                className="w-full min-h-[44px]"
              >
                <span>{t(`Renouveler maintenant (${inv.totalXof.toLocaleString('fr-FR')} F)`, `Renew now (${inv.totalXof.toLocaleString('en-GB')} F)`)}</span>
              </ProButton>
            )}
            {renewMsg && (
              <p className="text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37]" role="status" data-testid="pro-renew-msg">{renewMsg}</p>
            )}
          </div>
        );
      })()}

      {/* Action Button */}
      <ProButton
        variant="secondary"
        onClick={onOpenPlans}
        leftIcon={<RefreshCw className="w-4 h-4" />}
        rightIcon={<ArrowRight className="w-4 h-4" />}
        className="w-full"
      >
        <span>{isPaidPlan ? t('Changer ou prolonger mon forfait', 'Change or extend my plan') : t('Souscrire à une offre', 'Subscribe to a plan')}</span>
      </ProButton>
    </div>
  );
};
