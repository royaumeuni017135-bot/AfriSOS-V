import { useEffect, useState } from 'react';

export interface LaunchOfferInfo {
  active: boolean;
  remaining: number;
  limit: number;
  monthlyXof: number;
  yearlyXof: number;
}
export type LaunchOffers = Record<string, LaunchOfferInfo>;

let cache: { at: number; offers: LaunchOffers } | null = null;
const TTL_MS = 30_000;

/** Prix de lancement des forfaits (places restantes réelles, tenues par le serveur). */
export function useLaunchPricing(): LaunchOffers | null {
  const [offers, setOffers] = useState<LaunchOffers | null>(cache ? cache.offers : null);
  useEffect(() => {
    let cancelled = false;
    if (cache && Date.now() - cache.at < TTL_MS) return;
    (async () => {
      try {
        const res = await fetch('/api/pricing/launch');
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.offers && typeof data.offers === 'object') {
          cache = { at: Date.now(), offers: data.offers as LaunchOffers };
          if (!cancelled) setOffers(cache.offers);
        }
      } catch {
        /* sans réponse : prix normal affiché, le serveur reste la référence */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return offers;
}

/** Prix net (avant frais) d'un forfait, avec le prix de lancement s'il reste des places. */
export function netWithLaunch(
  offers: LaunchOffers | null,
  planId: string,
  period: 'monthly' | 'yearly',
  baseMonthlyXof: number,
  baseYearlyXof: number
): number {
  const o = offers?.[planId];
  if (o && o.active && o.remaining > 0) return period === 'yearly' ? o.yearlyXof : o.monthlyXof;
  return period === 'yearly' ? baseYearlyXof : baseMonthlyXof;
}
