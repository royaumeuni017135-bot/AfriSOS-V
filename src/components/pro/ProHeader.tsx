import React from 'react';
import { displaySector } from '../../shared/businessSectors';
import { Building2, ShieldCheck, Clock, ShieldAlert, Edit3, Crown } from 'lucide-react';
import { BusinessAccount } from '../../types';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { PLAN_DISPLAY_NAMES } from '../../shared/proLimits';
import { ProButton } from './ProButton';
import { useProLanguage } from '../../context/ProLanguageContext';

interface ProHeaderProps {
  business: BusinessAccount;
  onRequestVerification?: () => void;
  onEditBusiness: () => void;
  isSubmitting?: boolean;
}

export const ProHeader: React.FC<ProHeaderProps> = ({
  business,
  onRequestVerification,
  onEditBusiness,
  isSubmitting = false
}) => {
  const { planId } = useEffectivePlan();
  const { t } = useProLanguage();
  const isProOrUltra = planId === 'PRO' || planId === 'ENTERPRISE';
  const status = business.verificationStatus || 'none';

  const renderBadge = () => {
    if (!isProOrUltra) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-[#D9D5CC] dark:bg-[#2A2F3A] text-[#57524D] dark:text-[#CBD5E1] border border-gray-300 dark:border-gray-700 uppercase tracking-widest">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{t('Équipe non vérifiée', 'Team not verified')}</span>
        </span>
      );
    }

    switch (status) {
      case 'verified':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40 uppercase tracking-widest">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('Pro Vérifié', 'Pro Verified')}</span>
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-500/40 uppercase tracking-widest">
            <Clock className="w-3.5 h-3.5" />
            <span>{t('Vérification en cours', 'Verification in progress')}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-500/40 uppercase tracking-widest">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{t('Non Vérifiée', 'Not Verified')}</span>
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
      {/* (c) carte équipe : logo, nom, secteur, badge */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-13 h-13 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-serif font-black text-[#171513] dark:text-white truncate">
              {business.companyName}
            </h2>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] text-xs font-black uppercase tracking-wider border border-[#D4AF37]/30">
                {displaySector(business.sector, business.sectorLabel)}
              </span>
              {(business.extraSectors || []).map((x) => (
                <span key={x} className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-white/10 text-[#57524D] dark:text-[#CBD5E1] text-xs font-bold border border-gray-200 dark:border-gray-700">
                  {displaySector(x, business.sectorLabel)}
                </span>
              ))}
              {business.sectorLabel && business.sectorLabelStatus === 'pending' && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold border border-amber-500/30">Activité en cours de validation</span>
              )}
              <span className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono">
                {business.rccm || t('Sans RCCM', 'No RCCM')}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={onEditBusiness}
          className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 flex items-center justify-center text-[#57524D] dark:text-[#CBD5E1] hover:text-[#D4AF37] transition-all shrink-0 cursor-pointer"
          aria-label={t("Modifier les informations de l'équipe", 'Edit team information')}
          title={t("Modifier l'équipe", 'Edit team')}
        >
          <Edit3 className="w-4 h-4" />
        </button>
      </div>

      <div className="pt-2 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            data-testid="pro-header-plan-badge"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border ${
              planId === 'FREE'
                ? 'bg-gray-100 dark:bg-white/5 text-[#57524D] dark:text-[#CBD5E1] border-gray-300 dark:border-gray-700'
                : 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/40'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{planId === 'FREE' ? t('Découverte (Gratuit)', 'Discovery (Free)') : t(`Vous êtes ${PLAN_DISPLAY_NAMES[planId]}`, `You are ${PLAN_DISPLAY_NAMES[planId]}`)}</span>
          </span>
          {renderBadge()}
        </div>

        {isProOrUltra && status !== 'verified' && status !== 'pending' && (
          <ProButton
            variant="secondary"
            onClick={onRequestVerification}
            disabled={isSubmitting}
            className="h-9 min-h-[44px] text-xs px-3.5"
          >
            {t('Demander la vérification', 'Request verification')}
          </ProButton>
        )}
      </div>
    </div>
  );
};
