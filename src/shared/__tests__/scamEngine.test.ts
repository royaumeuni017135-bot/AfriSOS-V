import { describe, it, expect } from 'vitest';
import { analyzeScamInput, canonicalScamValue, normalizePhone } from '../scamEngine';

describe('scamEngine', () => {
  it('classe en DANGER un faux agent qui demande le PIN avec un faux lien', () => {
    const r = analyzeScamInput('Votre compte Orange Money sera bloqué dans 2h. Donnez le code PIN reçu par SMS. https://orange-money-ci.xyz/verif');
    expect(r.level).toBe('DANGER');
    expect(r.signals.map(s => s.id)).toContain('ask_pin');
    expect(r.signals.map(s => s.id)).toContain('url_brand_fake');
  });

  it('détecte un faux gain avec frais à payer', () => {
    const r = analyzeScamInput('Félicitations vous avez gagné 5 millions ! Payez 15000 FCFA de frais de dossier.');
    expect(r.level).toBe('DANGER');
  });

  it('ne signale pas un message normal', () => {
    expect(analyzeScamInput('Salut, on se voit demain à 18h pour le match ?').level).toBe('PEU_DE_SIGNAUX');
  });

  it("ne pénalise pas un site officiel ni un nom qui contient seulement des lettres de marque", () => {
    expect(analyzeScamInput('https://wave.com/fr/').level).toBe('PEU_DE_SIGNAUX');
    expect(analyzeScamInput('https://specialiste-sante.com').level).toBe('PEU_DE_SIGNAUX');
  });

  it('normalise un même numéro écrit de plusieurs façons', () => {
    expect(normalizePhone('07 10 47 20 70')).toBe('+2250710472070');
    expect(canonicalScamValue('NUMERO', '+225 0710472070')).toBe('+2250710472070');
  });
});
