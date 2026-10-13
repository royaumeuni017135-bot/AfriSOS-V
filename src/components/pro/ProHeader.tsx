import React from 'react';
import { Building2, ShieldCheck, Clock, ShieldAlert, AlertCircle, Edit3, Sparkles } from 'lucide-react';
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
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Entreprise Vérifiée</span>
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/40 animate-pulse motion-reduce:animate-none">
            <Clock className="w-3.5 h-3.5" />
            <span>Vérification en cours</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/40">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Vérification Refusée</span>
          </span>
        );
      case 'none':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Non Vérifié</span>
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[#0D1527] border border-amber-500/25 shadow-xl space-y-4">
      {/* Top row: Name & Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-gray-800/80">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0 mt-0.5">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-serif font-black text-white leading-tight">
              {business.companyName}
            </h2>
            <p className="text-xs text-amber-400/90 font-mono mt-0.5">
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
        <div className="p-2.5 rounded-xl bg-[#070B14]/70 border border-gray-800/60">
          <span className="text-[10px] text-gray-400 block font-medium uppercase tracking-wider">Secteur d'activité</span>
          <span className="font-bold text-gray-200 mt-0.5 block truncate">{business.sector}</span>
        </div>
        <div className="p-2.5 rounded-xl bg-[#070B14]/70 border border-gray-800/60">
          <span className="text-[10px] text-gray-400 block font-medium uppercase tracking-wider">Contact Officiel</span>
          <span className="font-bold text-gray-200 mt-0.5 block truncate">{business.contactEmail}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch gap-2 pt-1">
        {status !== 'verified' && status !== 'pending' && (
          <button
            onClick={onRequestVerification}
            disabled={isSubmitting}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Demander la vérification officielle</span>
          </button>
        )}
        <button
          onClick={onEditBusiness}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gray-800/80 hover:bg-gray-700 text-gray-200 border border-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Edit3 className="w-4 h-4 shrink-0" />
          <span>Modifier les informations</span>
        </button>
      </div>
    </div>
  );
};
