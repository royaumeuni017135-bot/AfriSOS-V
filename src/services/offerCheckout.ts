import { getAuth } from 'firebase/auth';

export type OfferIntent =
  | { type: 'SENTINEL_PASS' }
  | { type: 'TRIP_PASS'; itemId: 'TRIP_PASS_1D' | 'TRIP_PASS_7D' }
  | { type: 'AINES_PACK'; itemId: 'AINES_30D' }
  | { type: 'SHOP_PACK'; itemId: string }
  | { type: 'PLAN_SUBSCRIPTION'; itemId: string; billingPeriod: 'monthly' | 'yearly' }
  | { type: 'FAMILY_PLAN'; itemId: string; billingPeriod: 'monthly' | 'yearly'; targetId: string };

async function authed(path: string, body?: unknown, method = 'POST') {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Veuillez vous connecter.');
  const idToken = await user.getIdToken();
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** SasPay est-il actif sur ce serveur ? */
export async function isSaspayEnabled(): Promise<boolean> {
  try {
    const r = await authed('/api/saspay/status', undefined, 'GET');
    return Boolean(r.data?.enabled);
  } catch {
    return false;
  }
}

/** Démarre le paiement direct d'une offre : renvoie l'adresse de la page de paiement. */
export async function startOfferCheckout(
  intent: OfferIntent,
  expectedPriceXof?: number
): Promise<{ ok: boolean; orderId?: string; checkoutUrl?: string; amountXof?: number; error?: string }> {
  try {
    const r = await authed('/api/saspay/offer-checkout', { ...intent, expectedPriceXof });
    if (r.ok && r.data?.checkoutUrl) {
      return { ok: true, orderId: String(r.data.orderId), checkoutUrl: String(r.data.checkoutUrl), amountXof: Number(r.data.amountXof) || undefined };
    }
    return { ok: false, error: r.data?.error || r.data?.message || "Le paiement n'a pas pu démarrer." };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Erreur réseau.' };
  }
}

/** Interroge le serveur jusqu'à confirmation (le serveur vérifie lui-même auprès de SasPay). */
export async function pollOfferPayment(
  orderId: string,
  onPaid: () => void,
  shouldStop: () => boolean,
  intervalMs = 4000,
  maxTries = 150
): Promise<void> {
  for (let i = 0; i < maxTries; i += 1) {
    if (shouldStop()) return;
    try {
      const r = await authed('/api/saspay/confirm', { orderId });
      if (r.data?.state === 'PAID') {
        onPaid();
        return;
      }
    } catch {
      /* on réessaie */
    }
    await new Promise((res) => setTimeout(res, intervalMs));
  }
}

/** Tout-en-un : ouvre la page de paiement Mobile Money puis attend la confirmation. */
export async function payOfferWithSaspay(
  intent: OfferIntent,
  expectedPriceXof: number | undefined,
  handlers: { onWaiting?: () => void; onPaid: () => void; onError: (message: string) => void }
): Promise<void> {
  const r = await startOfferCheckout(intent, expectedPriceXof);
  if (!r.ok || !r.checkoutUrl || !r.orderId) {
    handlers.onError(r.error || "Le paiement n'a pas pu démarrer.");
    return;
  }
  window.open(r.checkoutUrl, '_blank', 'noopener');
  handlers.onWaiting?.();
  void pollOfferPayment(r.orderId, handlers.onPaid, () => false);
}
