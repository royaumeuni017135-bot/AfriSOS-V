// Prix de lancement : les N premiers achats d'un forfait se font à un prix réduit, puis le prix normal
// s'applique automatiquement. Le compteur est tenu par le serveur (pricing_config/launch).

export interface LaunchOffer {
  monthlyXof: number;
  yearlyXof: number;
  limit: number;
}

export const LAUNCH_OFFERS: Record<string, LaunchOffer> = {
  PRO: { monthlyXof: 7000, yearlyXof: 70000, limit: 50 }
};

export const LAUNCH_DOC = { collection: 'pricing_config', id: 'launch' } as const;

export const soldField = (planId: string): string => `${planId}_sold`;

export function launchRemaining(planId: string, sold: number): number {
  const offer = LAUNCH_OFFERS[planId];
  if (!offer) return 0;
  const s = Number.isFinite(sold) && sold > 0 ? Math.floor(sold) : 0;
  return Math.max(0, offer.limit - s);
}

export function isLaunchActive(planId: string, sold: number): boolean {
  return launchRemaining(planId, sold) > 0;
}

/** Prix net (avant frais) d'un forfait selon la période, avec le prix de lancement s'il reste des places. */
export function planNetXof(
  planId: string,
  period: 'monthly' | 'yearly',
  baseMonthlyXof: number,
  baseYearlyXof: number,
  sold: number
): { netXof: number; launch: boolean } {
  const offer = LAUNCH_OFFERS[planId];
  if (offer && isLaunchActive(planId, sold)) {
    return { netXof: period === 'yearly' ? offer.yearlyXof : offer.monthlyXof, launch: true };
  }
  return { netXof: period === 'yearly' ? baseYearlyXof : baseMonthlyXof, launch: false };
}
