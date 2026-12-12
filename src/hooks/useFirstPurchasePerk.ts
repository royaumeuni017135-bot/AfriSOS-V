import { useCallback, useEffect, useState } from 'react';
import { ShopPerkService } from '../services/communityService';
import { perkPrice, PERK_PERCENT, PERK_PURCHASES } from '../shared/firstPurchasePerk';

/** Réduction de bienvenue : nombre d'achats réduits restants (le serveur décide, ici on affiche seulement). */
export function useFirstPurchasePerk(enabled: boolean = true) {
  const [remaining, setRemaining] = useState(0);
  const refresh = useCallback(() => {
    ShopPerkService.get().then((r) => setRemaining(Math.max(0, Number(r?.remaining) || 0))).catch(() => setRemaining(0));
  }, []);
  useEffect(() => { if (enabled) refresh(); }, [enabled, refresh]);
  const used = PERK_PURCHASES - remaining;
  return { remaining, percent: PERK_PERCENT, refresh, price: (p: number) => perkPrice(p, used) };
}
