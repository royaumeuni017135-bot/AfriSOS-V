import { describe, it, expect } from 'vitest';
import { botHandle, buildBotCategories, isGreeting, menuText, BotCategory } from '../utils/supportBot';
import { INITIAL_FAQ_DATA, FAQ_ITEM_MODULES } from '../services/faqConfigService';

const cats: BotCategory[] = [
  { id: 'a', title: 'Signaler', items: [{ question: 'Q1 ?', answer: 'R1' }, { question: 'Q2 ?', answer: 'R2' }] },
  { id: 'b', title: 'Carte', items: [{ question: 'Q3 ?', answer: 'R3' }] },
];

describe('Assistant automatique du Support', () => {
  it('reconnaît les salutations', () => {
    expect(isGreeting('Bonjour')).toBe(true);
    expect(isGreeting('  Salut !')).toBe(true);
    expect(isGreeting('bonjour je voudrais de l’aide pour mon compte svp merci')).toBe(false);
  });
  it('bonjour → menu numéroté, 1 → questions, 2 → réponse', () => {
    let r = botHandle({ level: 'menu' }, 'bonjour', cats);
    expect(r.handled).toBe(true);
    expect(r.replies[0]).toContain('1. Signaler');
    expect(r.replies[0]).toContain('3. Parler à un conseiller');
    r = botHandle(r.state, '1', cats);
    expect(r.replies[0]).toContain('2. Q2 ?');
    r = botHandle(r.state, '2', cats);
    expect(r.replies[0]).toContain('R2');
    expect(botHandle(r.state, '0', cats).replies[0]).toContain('1. Signaler');
  });
  it('« parler à un conseiller » et message libre partent vers l’équipe', () => {
    const r = botHandle({ level: 'menu' }, '3', cats);
    expect(r.state.level).toBe('human');
    expect(botHandle(r.state, '1', cats).handled).toBe(false);
    expect(botHandle({ level: 'menu' }, 'mon paiement a échoué hier soir', cats).handled).toBe(false);
  });
  it('numéro inconnu : message d’aide, rien n’est envoyé', () => {
    const r = botHandle({ level: 'menu' }, '9', cats);
    expect(r.handled).toBe(true);
    expect(r.replies[0]).toContain('n’existe pas');
  });
  it('les rubriques suivent les modules masqués et excluent Sentinelle', () => {
    const all = buildBotCategories(INITIAL_FAQ_DATA as any, () => true, FAQ_ITEM_MODULES);
    expect(all.find(c => c.id === 'sentinelle')).toBeUndefined();
    expect(all.length).toBeGreaterThan(3);
    const noMap = buildBotCategories(INITIAL_FAQ_DATA as any, id => id !== 'map', FAQ_ITEM_MODULES);
    expect(noMap.find(c => c.id === 'carte')).toBeUndefined();
    const noMissing = buildBotCategories(INITIAL_FAQ_DATA as any, id => id !== 'missing_persons', FAQ_ITEM_MODULES);
    const all2 = noMissing.flatMap(c => c.items.map(i => i.question)).join('|');
    expect(all2).not.toContain('personne disparue');
    expect(menuText(all)).toContain('Parler à un conseiller');
  });
});
