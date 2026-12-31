import React from 'react';
import { Crown, Check } from 'lucide-react';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import type { SubscriptionPlanId } from '../../types';
import { ProButton } from './ProButton';
import { useProLanguage } from '../../context/ProLanguageContext';

const ORDER: SubscriptionPlanId[] = ['FREE', 'PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'];

/** Onglet « Offres » de l'Espace Pro Entreprise : l'offre actuelle et les offres au-dessus. Le paiement passe par la page « Offres » existante. */
export const ProOffersTab: React.FC<{ currentPlanId: SubscriptionPlanId; canBuy: boolean; onOpenPlans: () => void }> = ({ currentPlanId, canBuy, onOpenPlans }) => {
  const { t } = useProLanguage();
  return (
  <div className="space-y-3" data-testid="pro-offers-tab">
    <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 space-y-1">
      <div className="flex items-center gap-2">
        <Crown className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        <h3 className="text-sm font-black text-[#171513] dark:text-white">{t('Offres et abonnements', 'Plans and subscriptions')}</h3>
      </div>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t("L'offre gratuite reste disponible. Une offre payante ajoute plus de membres, de véhicules et de fonctions.", 'The free plan stays available. A paid plan adds more members, vehicles and features.')}</p>
    </div>
    {ORDER.filter((id) => BUSINESS_PLANS[id]).map((id) => {
      const plan = BUSINESS_PLANS[id];
      const current = id === currentPlanId;
      return (
        <div key={id} data-testid={`pro-offer-${id}`} className={`p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border space-y-2 ${current ? 'border-[#D4AF37]' : 'border-gray-200 dark:border-gray-800'}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-sm font-black text-[#171513] dark:text-white">{plan.name}</span>
              <span className="block text-xs text-[#57524D] dark:text-[#CBD5E1]">{plan.tagline}</span>
            </div>
            {current && <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#D4AF37] text-[#171513] text-[11px] font-black">{t('Votre offre', 'Your plan')}</span>}
          </div>
          <p className="text-sm font-black text-[#8A6A12] dark:text-[#D4AF37]">{plan.priceMonthlyXof > 0 ? `${plan.priceMonthlyXof.toLocaleString('fr-FR')} ${plan.currency} / ${t('mois', 'month')}` : t('Gratuit', 'Free')}</p>
          <ul className="space-y-1">
            {plan.features.slice(0, 4).map((f) => (
              <li key={f} className="flex items-start gap-1.5 text-xs text-[#171513] dark:text-[#E2E8F0]"><Check className="w-3.5 h-3.5 mt-0.5 text-emerald-600 shrink-0" /><span>{f}</span></li>
            ))}
          </ul>
        </div>
      );
    })}
    {canBuy ? (
      <ProButton variant="primary" onClick={onOpenPlans} className="w-full min-h-[48px] text-sm" data-testid="pro-offers-open">{t('Voir toutes les offres et choisir', 'See all plans and choose')}</ProButton>
    ) : (
      <p className="text-xs text-center text-[#57524D] dark:text-[#CBD5E1]">{t("Seul le propriétaire ou un administrateur peut changer d'offre.", 'Only the owner or an administrator can change the plan.')}</p>
    )}
  </div>
  );
};
