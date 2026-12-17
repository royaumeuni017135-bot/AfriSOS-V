import { describe, it, expect, vi } from 'vitest';

vi.mock('../config/firebase', () => ({ db: {}, isFirestore: () => false }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), onSnapshot: vi.fn(), setDoc: vi.fn(), getDoc: vi.fn() }));

import { INITIAL_FAQ_DATA, mergeNewDefaultFaqItems, FAQ_ADDITIONS_VERSION } from '../services/faqConfigService';

describe('Aide & Support : nouvelles questions sans toucher aux réglages du Fondateur', () => {
  const saved = [
    { id: 'carte', title: 'Carte', description: '', enabled: false, items: [{ id: 'faq_carte_1', question: 'Q1', answer: 'A1' }] },
    { id: 'wallet', title: 'Wallet', description: '', items: [{ id: 'faq_wallet_1', question: 'W1', answer: 'A' }] },
  ];

  it('ajoute dans les sections existantes, garde enabled et les textes', () => {
    const out = mergeNewDefaultFaqItems(saved as any);
    const carte = out.find(c => c.id === 'carte')!;
    expect(carte.enabled).toBe(false); // section désactivée : reste désactivée
    expect(carte.items[0].answer).toBe('A1');
    expect(carte.items.map(i => i.id)).toContain('faq_carte_8');
    expect(out.find(c => c.id === 'wallet')!.items.map(i => i.id)).toContain('faq_wallet_6');
  });

  it('ne crée jamais une section absente de sa FAQ', () => {
    const out = mergeNewDefaultFaqItems(saved as any);
    expect(out.map(c => c.id)).toEqual(['carte', 'wallet']);
  });

  it('une fois sa FAQ enregistrée (même version), ses suppressions sont respectées', () => {
    const out = mergeNewDefaultFaqItems(saved as any, FAQ_ADDITIONS_VERSION);
    expect(out).toEqual(saved);
  });

  it('pas de doublon si la question existe déjà', () => {
    const withIt = [{ id: 'carte', title: 'Carte', description: '', items: [{ id: 'faq_carte_8', question: 'déjà', answer: 'là' }] }];
    const out = mergeNewDefaultFaqItems(withIt as any);
    expect(out[0].items.filter(i => i.id === 'faq_carte_8')).toHaveLength(1);
  });

  it('les nouvelles questions sont dans les sections par défaut', () => {
    const all = INITIAL_FAQ_DATA.flatMap(c => c.items.map(i => i.id));
    for (const id of ['faq_sig_7', 'faq_sig_8', 'faq_carte_9', 'faq_notif_5', 'faq_wallet_6', 'faq_biz_7', 'faq_sent_4', 'faq_ass_3']) expect(all).toContain(id);
  });
});

describe('Aide : textes corrigés, vouvoiement et questions liées aux modules', () => {
  const texts = INITIAL_FAQ_DATA.flatMap(c => c.items.map(i => `${i.question} ${i.answer}`)).join('\n');
  it('plus de tutoiement ni de jargon technique', () => {
    expect(texts).not.toMatch(/\b(Ouvre|choisis|appuie|ton offre|tes jetons|Patiente)\b/);
    expect(texts).not.toMatch(/OfflineReportQueue|ModuleStatusGuard|OSRM|Sentinelle d’Or|Gardien Territorial/);
  });
  it('nouvelles questions présentes et liées à leur module', async () => {
    const mod = await import('../services/faqConfigService');
    const ids = INITIAL_FAQ_DATA.flatMap(c => c.items.map(i => i.id));
    for (const id of ['faq_sig_11', 'faq_sig_12', 'faq_notif_6', 'faq_compte_5']) expect(ids).toContain(id);
    expect(mod.FAQ_ITEM_MODULES['faq_sig_12']).toBe('missing_persons');
    expect(mod.FAQ_ITEM_MODULES['faq_sig_11']).toBe('sos');
  });
  it('un ancien texte par défaut enregistré est corrigé, un texte modifié par le Fondateur est gardé', () => {
    const fresh = INITIAL_FAQ_DATA.find(c => c.id === 'trajet')!.items.find(i => i.id === 'faq_trajet_5')!;
    const mine = [{ id: 'trajet', title: 'T', description: '', items: [{ id: 'faq_trajet_5', question: 'Q', answer: 'Mon texte à moi' }] }];
    const out = mergeNewDefaultFaqItems(mine as any, '2026-11-a');
    expect(out[0].items[0].answer).toBe('Mon texte à moi');
    expect(fresh.answer).toContain('Cercle familial');
  });
});

describe('Aide : toutes les questions spécifiques à un module sont liées', () => {
  it('liens ajoutés (les questions générales restent libres)', async () => {
    const { FAQ_ITEM_MODULES: m } = await import('../services/faqConfigService');
    expect(m['faq_carte_6']).toBe('map_location_picker');
    expect(m['faq_notif_3']).toBe('settings_notifications');
    expect(m['faq_notif_4']).toBe('settings_notification_sounds');
    expect(m['faq_ass_2']).toBe('support_chat');
    expect(m['faq_biz_3']).toBe('pro_dashboard');
    expect(m['faq_sig_2']).toBeUndefined();
    expect(m['faq_cpt_1']).toBeUndefined();
  });
});
