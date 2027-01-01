import React, { useState } from 'react';
import type { ServiceQuote } from '../../shared/serviceQuote';

const box = 'rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] p-4';
const field =
  'w-full px-3 py-2.5 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37] placeholder-[#B8B3A5]/50';
const gold =
  'py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs active:scale-95 transition-transform disabled:opacity-50 cursor-pointer min-h-[44px]';
const ghost =
  'py-2 px-3 rounded-xl bg-white/5 light:bg-black/5 border border-[#D4AF37]/30 text-[#D4AF37] font-bold text-[11px] active:scale-95 disabled:opacity-50 cursor-pointer min-h-[44px]';
const fmt = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export type QuoteDraft = { description: string; labor: number; parts: number; delay: string };

/** Fiche de devis du prestataire : description courte, main-d'œuvre, pièces, délai. */
export const QuoteForm: React.FC<{
  title: string;
  submitLabel: string;
  busy: boolean;
  error?: string | null;
  initial?: Partial<QuoteDraft>;
  onSubmit: (q: QuoteDraft) => void;
  onCancel?: () => void;
}> = ({ title, submitLabel, busy, error, initial, onSubmit, onCancel }) => {
  const [description, setDescription] = useState(initial?.description || '');
  const [labor, setLabor] = useState(initial?.labor ? String(initial.labor) : '');
  const [parts, setParts] = useState(initial?.parts ? String(initial.parts) : '');
  const [delay, setDelay] = useState(initial?.delay || '');
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const total = num(labor) + num(parts);
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 8);
  return (
    <div className={`${box} space-y-2 border-[#D4AF37]/50`} data-testid="quote-form">
      <p className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821]">{title}</p>
      <textarea className={field} rows={3} maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Décrivez le travail à faire" data-testid="quote-description" />
      <div className="grid grid-cols-2 gap-2">
        <input className={field} inputMode="numeric" value={labor} onChange={(e) => setLabor(digits(e.target.value))} placeholder="Main-d'œuvre (FCFA)" data-testid="quote-labor" />
        <input className={field} inputMode="numeric" value={parts} onChange={(e) => setParts(digits(e.target.value))} placeholder="Pièces (FCFA)" data-testid="quote-parts" />
      </div>
      <input className={field} maxLength={60} value={delay} onChange={(e) => setDelay(e.target.value)} placeholder="Délai (ex. 2 heures)" data-testid="quote-delay" />
      <p className="text-xs font-extrabold text-[#D4AF37]" data-testid="quote-total">Total : {fmt(total)}</p>
      {error && <p className="text-[11px] font-bold text-red-500" data-testid="quote-error">{error}</p>}
      <div className="flex gap-2">
        {onCancel && <button type="button" className={ghost} onClick={onCancel} disabled={busy}>Annuler</button>}
        <button type="button" className={`${gold} flex-1`} disabled={busy} onClick={() => onSubmit({ description, labor: num(labor), parts: num(parts), delay })} data-testid="quote-submit">
          {busy ? 'Envoi…' : submitLabel}
        </button>
      </div>
    </div>
  );
};

/** Résumé d'un devis (lecture seule). */
export const QuoteSummary: React.FC<{ quote: ServiceQuote }> = ({ quote }) => (
  <div className="space-y-1 text-[11px] text-[#F5F1E6] light:text-[#2D2821]">
    <p className="whitespace-pre-wrap break-words">{quote.description}</p>
    <p>Main-d'œuvre : {fmt(quote.labor)} · Pièces : {fmt(quote.parts)}</p>
    {quote.delay && <p>Délai : {quote.delay}</p>}
    <p className="text-xs font-extrabold text-[#D4AF37]">Total : {fmt(quote.total)}</p>
  </div>
);

/** Côté client : le devis reçu, à accepter ou refuser. */
export const ClientQuoteCard: React.FC<{
  request: any;
  call: (path: string, init?: { method?: string; body?: any }) => Promise<any>;
}> = ({ request, call }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const q: ServiceQuote | undefined = request?.quote;
  if (!q) return null;
  const decide = async (decision: 'accept' | 'refuse') => {
    setBusy(true);
    setErr(null);
    const d = await call('/api/services/request/quote-decision', { method: 'POST', body: { requestId: request.requestId, decision, expectedTotal: q.total } });
    if (!d?.success) setErr(d?.error || 'Action impossible.');
    setBusy(false);
  };
  return (
    <div className={`${box} space-y-2 border-[#D4AF37]/50`} data-testid="client-quote-card">
      <p className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821]">Devis de votre prestataire</p>
      <QuoteSummary quote={q} />
      {q.status === 'sent' && (
        <>
          <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Le prestataire ne part qu'après votre accord. Vous payez le prestataire directement, comme d'habitude.</p>
          <div className="flex gap-2">
            <button type="button" className={ghost} disabled={busy} onClick={() => decide('refuse')} data-testid="quote-refuse">Refuser</button>
            <button type="button" className={`${gold} flex-1`} disabled={busy} onClick={() => decide('accept')} data-testid="quote-accept">Accepter le devis</button>
          </div>
        </>
      )}
      {q.status === 'accepted' && <p className="text-[11px] font-bold text-emerald-500" data-testid="quote-accepted">Devis accepté.</p>}
      {q.status === 'refused' && <p className="text-[11px] font-bold text-red-500">Devis refusé.</p>}
      {err && <p className="text-[11px] font-bold text-red-500">{err}</p>}
    </div>
  );
};
