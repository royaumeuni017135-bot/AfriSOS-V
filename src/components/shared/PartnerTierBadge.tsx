import React from 'react';
import { TIER_LABELS, computeReputation, type DossierTier, type ReputationInput } from '../../shared/partnerDossier';

const STYLE: Record<string, string> = {
  OR: 'bg-[#D4AF37] text-black border-[#D4AF37]',
  ARGENT: 'bg-slate-200 text-slate-900 border-slate-300',
  BRONZE: 'bg-orange-200 text-orange-900 border-orange-300',
};
const ICON: Record<string, string> = { OR: '🥇', ARGENT: '🥈', BRONZE: '🥉' };
const HINT: Record<string, string> = {
  OR: 'Dossier complet, identité vérifiée par AfriSOS',
  ARGENT: 'Dossier bien rempli, en cours de vérification',
  BRONZE: 'Dossier de base',
};

/** Badge de confiance du prestataire, visible par les clients. N'affiche rien pour un dossier « À compléter ». */
export const PartnerTierBadge: React.FC<{ tier?: DossierTier | string | null; className?: string }> = ({ tier, className = '' }) => {
  if (!tier || !STYLE[tier]) return null;
  return (
    <span
      data-testid="partner-tier-badge"
      title={HINT[tier]}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black ${STYLE[tier]} ${className}`}
    >
      {ICON[tier]} {TIER_LABELS[tier as DossierTier]}
    </span>
  );
};

const REP_STYLE: Record<string, string> = {
  NEW: 'bg-gray-200 text-gray-800 border-gray-300',
  RELIABLE: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  VERY_RELIABLE: 'bg-emerald-300 text-emerald-950 border-emerald-500',
  EXCELLENT: 'bg-[#D4AF37] text-black border-[#D4AF37]',
};

/** Niveau de réputation évolutif (interventions réussies + notes + dossier). */
export const PartnerReputationBadge: React.FC<{ partner: ReputationInput; className?: string }> = ({ partner, className = '' }) => {
  const r = computeReputation(partner);
  return (
    <span
      data-testid="partner-reputation-badge"
      title={`${r.jobs} intervention(s) terminée(s)`}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-black ${REP_STYLE[r.level]} ${className}`}
    >
      ⭐ {r.label}{r.jobs > 0 ? ` · ${r.jobs}` : ''}
    </span>
  );
};
