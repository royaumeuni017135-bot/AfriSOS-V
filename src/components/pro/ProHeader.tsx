import React from 'react';
import { Building2, ShieldCheck, Clock, ShieldAlert, AlertCircle, Edit3, Sparkles, Crown } from 'lucide-react';
import { BusinessAccount } from '../../types';

interface ProHeaderProps {
  business: BusinessAccount;
  onRequestVerification: () => void;
  onEditBusiness: () => void;
  isSubmitting?: boolean;
}

export const ProHeader: React.FC<ProHeaderProps> = ({
  business,
  onRequestVerification,
  onEditBusiness,
  isSubmitting = false
}) => {
  const status = business.verificationStatus || 'none';

  const renderBadge = () => {
    switch (status) {
      case 'verified':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Entreprise Vérifiée</span>
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-blue-500/15 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/35 animate-pulse motion-reduce:animate-none">
            <Clock className="w-3.5 h-3.5" />
            <span>Vérification en cours</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500/15 dark:bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/35">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Vérification Refusée</span>
          </span>
        );
      case 'none':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Non Vérifié</span>
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xl space-y-4 text-gray-950 dark:text-white">
      {/* Top row: Name & Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[#D4AF37]/20 dark:border-gray-800">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0 mt-0.5 shadow-xs">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-serif font-black text-gray-950 dark:text-white leading-tight">
                {business.companyName}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shadow-xs">
                <Crown className="w-3 h-3 text-[#B8860B] dark:text-[#D4AF37]" /> Fondateur & Gérant
              </span>
            </div>
            <p className="text-xs text-[#B8860B] dark:text-amber-400 font-mono mt-0.5">
              RCCM : {business.rccm || 'Non renseigné'}
            </p>
          </div>
        </div>
        <div className="self-start sm:self-auto shrink-0">
          {renderBadge()}
        </div>
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#05070D] border border-[#D4AF37]/30 dark:border-gray-800">
          <span className="text-[10px] text-gray-600 dark:text-gray-400 block font-bold uppercase tracking-wider">Secteur d'activité</span>
          <span className="font-extrabold text-gray-900 dark:text-gray-100 mt-0.5 block truncate">{business.sector}</span>
        </div>
        <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-[#05070D] border border-[#D4AF37]/30 dark:border-gray-800">
          <span className="text-[10px] text-gray-600 dark:text-gray-400 block font-bold uppercase tracking-wider">Contact Officiel</span>
          <span className="font-extrabold text-gray-900 dark:text-gray-100 mt-0.5 block truncate">{business.contactEmail}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-1">
        {status !== 'verified' && status !== 'pending' && (
          <button
            onClick={onRequestVerification}
            disabled={isSubmitting}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-black" />
            <span>Demander la vérification officielle</span>
          </button>
        )}
        <button
          onClick={onEditBusiness}
          disabled={isSubmitting}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37] hover:bg-[#D4AF37]/15 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
        >
          <Edit3 className="w-4 h-4" />
          <span>Modifier les coordonnées légales</span>
        </button>
      </div>
    </div>
  );
};

