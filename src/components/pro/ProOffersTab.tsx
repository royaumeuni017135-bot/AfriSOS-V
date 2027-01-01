import React, { useState } from 'react';
import { Crown, Check } from 'lucide-react';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import type { SubscriptionPlanId } from '../../types';
import { ProButton } from './ProButton';
import { useProLanguage } from '../../context/ProLanguageContext';
import { sendQuoteRequest } from '../../services/proBusinessService';

const ORDER: SubscriptionPlanId[] = ['FREE', 'PREMIUM_CHAUFFEUR', 'PRO', 'ENTERPRISE'];

/** Onglet « Offres » de l'Espace Pro Entreprise : l'offre actuelle et les offres au-dessus. Le paiement passe par la page « Offres » existante. */
const QuoteBox: React.FC<{ businessId: string }> = ({ businessId }) => {
  const { t } = useProLanguage();
  const [open, setOpen] = useState(false);
  const [vehicles, setVehicles] = useState('');
  const [people, setPeople] = useState('');
  const [need, setNeed] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const inputCls = 'w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-black text-sm text-[#171513] dark:text-white';
  const submit = async () => {
    setErr('');
    setBusy(true);
    try {
      await sendQuoteRequest({ businessId, vehicles: Number(vehicles) || 0, people: Number(people) || 0, need, contact });
      setDone(true);
    } catch (e: any) {
      setErr(e?.message || t("Échec de l'envoi.", 'Sending failed.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 space-y-2" data-testid="pro-quote-box">
      <h3 className="text-sm font-black text-[#171513] dark:text-white">{t('Offre sur mesure', 'Custom plan')}</h3>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t("Grande entreprise ou besoin particulier ? Décrivez votre besoin, AfriSOS vous répond avec une offre adaptée.", 'Large company or special need? Describe it and AfriSOS will reply with a suitable offer.')}</p>
      {done ? (
        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400" data-testid="pro-quote-done">{t('Demande envoyée. Nous vous répondons bientôt.', 'Request sent. We will reply soon.')}</p>
      ) : !open ? (
        <ProButton variant="secondary" onClick={() => setOpen(true)} className="w-full min-h-[44px] text-sm" data-testid="pro-quote-open">{t('Demander un devis', 'Request a quote')}</ProButton>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} inputMode="numeric" placeholder={t('Véhicules', 'Vehicles')} value={vehicles} onChange={(e) => setVehicles(e.target.value.replace(/\D/g, '').slice(0, 6))} data-testid="pro-quote-vehicles" />
            <input className={inputCls} inputMode="numeric" placeholder={t('Personnes', 'People')} value={people} onChange={(e) => setPeople(e.target.value.replace(/\D/g, '').slice(0, 6))} data-testid="pro-quote-people" />
          </div>
          <textarea className={inputCls} rows={4} maxLength={1500} placeholder={t('Votre besoin', 'Your need')} value={need} onChange={(e) => setNeed(e.target.value)} data-testid="pro-quote-need" />
          <input className={inputCls} maxLength={120} placeholder={t('Téléphone ou e-mail pour vous répondre', 'Phone or e-mail to reply')} value={contact} onChange={(e) => setContact(e.target.value)} data-testid="pro-quote-contact" />
          {err && <p className="text-xs font-bold text-red-600" data-testid="pro-quote-error">{err}</p>}
          <ProButton variant="primary" onClick={submit} disabled={busy} className="w-full min-h-[44px] text-sm" data-testid="pro-quote-send">{busy ? t('Envoi…', 'Sending…') : t('Envoyer la demande', 'Send request')}</ProButton>
        </div>
      )}
    </div>
  );
};

export const ProOffersTab: React.FC<{ currentPlanId: SubscriptionPlanId; canBuy: boolean; onOpenPlans: () => void; businessId?: string }> = ({ currentPlanId, canBuy, onOpenPlans, businessId }) => {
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
    {canBuy && businessId && <QuoteBox businessId={businessId} />}
    {canBuy ? (
      <ProButton variant="primary" onClick={onOpenPlans} className="w-full min-h-[48px] text-sm" data-testid="pro-offers-open">{t('Voir toutes les offres et choisir', 'See all plans and choose')}</ProButton>
    ) : (
      <p className="text-xs text-center text-[#57524D] dark:text-[#CBD5E1]">{t("Seul le propriétaire ou un administrateur peut changer d'offre.", 'Only the owner or an administrator can change the plan.')}</p>
    )}
  </div>
  );
};
