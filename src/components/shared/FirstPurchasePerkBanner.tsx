import React from 'react';

/** Bandeau « réduction de bienvenue » : visible seulement s'il reste des achats réduits. Couleurs inline (lisible en thème clair et sombre). */
export const FirstPurchasePerkBanner: React.FC<{ remaining: number; percent: number; className?: string }> = ({ remaining, percent, className = '' }) => {
  if (remaining <= 0) return null;
  return (
    <div data-testid="first-purchase-perk" className={`rounded-xl px-3 py-2 text-xs font-bold ${className}`} style={{ background: '#FEF3C7', color: '#78350F', border: '1px solid #D4AF37' }}>
      🎁 Réduction de bienvenue : −{percent} % sur tes {remaining} prochain{remaining > 1 ? 's' : ''} achat{remaining > 1 ? 's' : ''} en jetons.
    </div>
  );
};
