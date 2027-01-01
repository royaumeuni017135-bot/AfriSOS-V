import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { jobPriceXof, parseQuoteInput, quoteBlocksProgress } from '../shared/serviceQuote';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('Devis prestataire → client', () => {
  it('valide la fiche : description, montants, total', () => {
    const ok = parseQuoteInput({ description: 'Remplacement de la batterie', labor: 5000, parts: 20000, delay: '2 heures' });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.quote.total).toBe(25000);
    expect(parseQuoteInput({ description: 'court', labor: 100 }).ok).toBe(false);
    expect(parseQuoteInput({ description: 'Description assez longue', labor: 0, parts: 0 }).ok).toBe(false);
    expect(parseQuoteInput({ description: 'Description assez longue', labor: -5, parts: 10 }).ok).toBe(false);
    expect(parseQuoteInput({ description: 'Description assez longue', labor: 'abc' }).ok).toBe(false);
  });

  it('le devis accepté fixe le prix, sinon estimation du catalogue', () => {
    expect(jobPriceXof({ estimatedPrice: 5000 })).toBe(5000);
    expect(jobPriceXof({ estimatedPrice: 5000, quote: { status: 'sent', total: 90000 } })).toBe(5000);
    expect(jobPriceXof({ estimatedPrice: 5000, quote: { status: 'accepted', total: 90000 } })).toBe(90000);
  });

  it('bloque l’intervention tant que le client n’a pas accepté le devis', () => {
    expect(quoteBlocksProgress({})).toBe(false);
    expect(quoteBlocksProgress({ needsQuote: true })).toBe(true);
    expect(quoteBlocksProgress({ needsQuote: true, quote: { status: 'sent' } })).toBe(true);
    expect(quoteBlocksProgress({ needsQuote: true, quote: { status: 'accepted' } })).toBe(false);
    expect(quoteBlocksProgress({ quote: { status: 'sent' } })).toBe(true);
    expect(quoteBlocksProgress({ quote: { status: 'refused' } })).toBe(true);
    expect(quoteBlocksProgress({ quote: { status: 'accepted' } })).toBe(false);
  });

  it('le serveur impose le devis à l’acceptation et protège la suite', () => {
    const s = read('server/partner/partnerRoutes.ts');
    expect(s).toContain('Le client demande un devis : remplissez la fiche de devis pour accepter.');
    expect(s).toContain('quoteBlocksProgress(r)');
    expect(s).toContain('const amount = jobPriceXof(r);');
    expect(s).toContain('expectedTotal');
    expect(s).toContain('"/api/partner/requests/quote"');
    expect(s).toContain('"/api/services/request/quote-decision"');
    expect(read('server/services/serviceRequests.ts')).toContain('needsQuote: req.body?.needsQuote === true');
  });

  it('côté client : case à cocher, carte du devis et option payante en avant', () => {
    const v = read('src/components/Views/ServicesView.tsx');
    expect(v).toContain('data-testid="needs-quote-checkbox"');
    expect(v).toContain('<ClientQuoteCard');
    expect(v).toContain('data-testid="paid-choice-promo"');
    expect(read('src/components/Partner/PartnerSpaceView.tsx')).toContain('data-testid="propose-quote"');
  });
});
