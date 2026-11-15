import React from 'react';
import { TIER_LABELS, type DossierTier } from '../../shared/partnerDossier';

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
