import React from 'react';
import { Building2, ShieldCheck, Clock, ShieldAlert, Edit3, Sparkles, Crown, Trash2 } from 'lucide-react';
import { BusinessAccount } from '../../types';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';

interface ProHeaderProps {
  business: BusinessAccount;
  onRequestVerification: () => void;
  onEditBusiness: () => void;
  onDeleteBusiness?: () => void;
  isSubmitting?: boolean;
}

export const ProHeader: React.FC<ProHeaderProps> = ({
  business,
  onRequestVerification,
  onEditBusiness,
  onDeleteBusiness,
  isSubmitting = false
}) => {
  const { planId } = useEffectivePlan();
  const isProOrUltra = planId === 'PRO' || planId === 'ENTERPRISE';
  
  const status = business.verificationStatus || 'none';

  const renderBadge = () => {
    if (!isProOrUltra) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black bg-gray-100 dark:bg-gray-800 text-gray-500 border border-gray-200 dark:border-gray-700 uppercase tracking-widest">
          <ShieldAlert className="w-3 h-3" />
          <span>Équipe non vérifiée</span>
        </span>
      );
    }

    switch (status) {
      case 'verified':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 uppercase tracking-widest">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Équipe Vérifiée</span>
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30 uppercase tracking-widest animate-pulse">
            <Clock className="w-3.5 h-3.5" />
            <span>Vérification...</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 uppercase tracking-widest">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Non Vérifiée</span>
          </span>
        );
    }
  };

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xl space-y-4 text-gray-950 dark:text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 shadow-sm">
            <Building2 className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-serif font-black text-gray-950 dark:text-white truncate">
                {business.companyName}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/10 text-[#8A6A12] dark:text-[#D4AF37] text-[9px] font-black uppercase tracking-wider border border-[#D4AF37]/20">
                {business.sector}
              </span>
              <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">
                {business.rccm || 'Sans RCCM'}
              </span>
            </div>
          </div>
        </div>
        
        <div className="flex flex-col gap-2">
          <button
            onClick={onEditBusiness}
            title="Modifier l'équipe"
            className="p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 text-gray-400 hover:text-amber-500 transition-all border border-transparent hover:border-amber-500/20 shadow-sm"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          
          {onDeleteBusiness && (
            <button
              onClick={onDeleteBusiness}
              title="Supprimer l'équipe"
              className="p-2.5 rounded-xl bg-red-500/5 text-red-400/50 hover:text-red-500 hover:bg-red-500/10 transition-all border border-transparent hover:border-red-500/20 shadow-sm"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="pt-1 flex items-center justify-between">
        {renderBadge()}
        
        {isProOrUltra && status !== 'verified' && status !== 'pending' && (
          <button
            onClick={onRequestVerification}
            disabled={isSubmitting}
            className="px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-widest hover:bg-amber-500/20 transition-all border border-amber-500/20"
          >
            Vérifier
          </button>
        )}
      </div>
    </div>
  );
};
