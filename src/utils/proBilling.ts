// Facturation Espace Pro : détail net + frais de paiement = total. Fonctions pures.

export interface InvoiceSplit {
  netXof: number;
  feesXof: number;
  totalXof: number;
}

export function splitInvoice(netXof: number, totalXof: number): InvoiceSplit {
  const net = Math.max(0, Math.round(netXof));
  const total = Math.max(net, Math.round(totalXof));
  return { netXof: net, feesXof: total - net, totalXof: total };
}

export function daysUntil(iso: string | undefined | null, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - nowMs) / 86400000));
}

/** Seuls les reçus d'abonnement sont des « factures » de l'Espace Pro. */
export function isSubscriptionReceiptLabel(label: string): boolean {
  return /^abonnement\b/i.test(String(label || '').trim());
}
