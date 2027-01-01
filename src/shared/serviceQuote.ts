/**
 * Devis d'une intervention (prestataire → client).
 * - Si le client a coché « J'ai besoin d'un devis avant l'intervention », le prestataire ne peut accepter
 *   qu'en envoyant une fiche de devis.
 * - Sinon il peut en proposer un quand il veut.
 * - Tant que le client n'a pas accepté le devis, l'intervention n'avance pas (en route, arrivé, démarrer, terminer).
 * - Le devis accepté fixe le prix de l'intervention (et donc la commission).
 */
export type QuoteStatus = 'sent' | 'accepted' | 'refused';

export interface ServiceQuote {
  description: string;
  labor: number;
  parts: number;
  total: number;
  delay: string;
  status: QuoteStatus;
  sentAt: string;
  decidedAt?: string;
}

export const QUOTE_MAX_XOF = 10_000_000;

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const amount = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, QUOTE_MAX_XOF) : NaN;
};

export type QuoteParse =
  | { ok: true; quote: { description: string; labor: number; parts: number; total: number; delay: string } }
  | { ok: false; error: string };

export function parseQuoteInput(raw: any): QuoteParse {
  const description = clean(raw?.description, 600);
  const labor = amount(raw?.labor ?? 0);
  const parts = amount(raw?.parts ?? 0);
  const delay = clean(raw?.delay, 60);
  if (description.length < 10) return { ok: false, error: 'Décris le travail en quelques mots (10 caractères minimum).' };
  if (Number.isNaN(labor) || Number.isNaN(parts)) return { ok: false, error: 'Montants invalides.' };
  const total = labor + parts;
  if (total <= 0) return { ok: false, error: 'Indique au moins un montant (main-d\'œuvre ou pièces).' };
  if (total > QUOTE_MAX_XOF) return { ok: false, error: 'Montant total trop élevé.' };
  return { ok: true, quote: { description, labor, parts, total, delay } };
}

/** Prix retenu pour l'intervention : le devis accepté, sinon l'estimation du catalogue. */
export function jobPriceXof(r: any): number {
  if (r?.quote?.status === 'accepted' && Number(r.quote.total) > 0) return Math.round(Number(r.quote.total));
  return Math.max(0, Math.round(Number(r?.estimatedPrice) || 0));
}

/** Vrai tant que l'intervention ne peut pas avancer faute d'accord du client sur le devis. */
export function quoteBlocksProgress(r: any): boolean {
  if (!r) return false;
  const needs = r.needsQuote === true;
  const q = r.quote;
  if (!needs && !q) return false;
  return !q || q.status !== 'accepted';
}
