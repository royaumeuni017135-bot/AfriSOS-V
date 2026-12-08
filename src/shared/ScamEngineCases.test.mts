import assert from 'node:assert/strict';
import { analyzeScamInput } from './scamEngine.ts';

const lvl = (t: string) => analyzeScamInput(t).level;
const ids = (t: string) => analyzeScamInput(t).signals.map(s => s.id);
const rank = { PEU_DE_SIGNAUX: 0, SUSPECT: 1, DANGER: 2 } as const;
const atLeast = (t: string, min: keyof typeof rank) => assert.ok(rank[lvl(t)] >= rank[min], `${t} => ${lvl(t)} ${JSON.stringify(ids(t))}`);
const atMost = (t: string, max: keyof typeof rank) => assert.ok(rank[lvl(t)] <= rank[max], `${t} => ${lvl(t)} ${JSON.stringify(ids(t))}`);

// Arnaques qui passaient avant
atLeast('Gagnez 5 millions ! bit.ly/3xYz12 envoyez 5000 F de frais', 'DANGER');
assert.ok(ids('Clique ici cutt.ly/abc pour ton cadeau gratuit').includes('url_shortener'));
atLeast('C\'est maman, j\'ai changé de numéro. Envoie 30000 par Orange Money, c\'est urgent', 'DANGER');
atLeast('Vente iPhone 14 à 50 000 F, envoyez l\'avance par Orange Money pour réserver', 'SUSPECT');
atLeast('Vous êtes le bénéficiaire d\'un colis, payez 15000 F de frais pour le recevoir', 'SUSPECT');
assert.ok(ids('Connecte-toi sur http://0range-money.com/login').includes('url_lookalike'));
assert.ok(ids('https://paypa1.com/login').includes('url_lookalike'));
assert.ok(ids('https://оrange.ci/verif').includes('url_lookalike'));
assert.ok(ids('https://sites.google.com/view/wave-promo').includes('url_user_content'));
atLeast('Wave promo https://sites.google.com/view/wave-promo donnez le code reçu', 'DANGER');

// Cas déjà bien détectés : inchangés
atLeast('Votre compte Orange Money sera bloqué dans 2h. Donnez le code PIN reçu par SMS. https://orange-money-ci.xyz/verif', 'DANGER');
atLeast('Félicitations vous avez gagné 5 millions ! Payez 15000 FCFA de frais de dossier.', 'DANGER');

// Faux positifs corrigés : le vrai message de mise en garde
atMost('Orange Money : ne communiquez jamais votre code PIN à personne, pas même à un agent. Service client Orange.', 'PEU_DE_SIGNAUX');
// Mais un escroc qui glisse une mise en garde puis redemande le code reste détecté
atLeast('Ne donnez jamais votre code à un inconnu. Mais pour débloquer votre compte Orange Money, donnez-moi le code reçu par SMS, c\'est urgent.', 'SUSPECT');

// Messages normaux
atMost('Salut, on se voit demain à 18h pour le match ?', 'PEU_DE_SIGNAUX');
atMost('Rendez-vous à la CNPS demain à 9h', 'PEU_DE_SIGNAUX');
atMost('https://wave.com/fr/', 'PEU_DE_SIGNAUX');
atMost('https://docs.google.com/document/d/abc', 'PEU_DE_SIGNAUX');
atMost('Appelle-moi sur WhatsApp pour le repas de dimanche', 'PEU_DE_SIGNAUX');
atMost('Maman, je passe te voir ce soir, tu as besoin de quelque chose ?', 'PEU_DE_SIGNAUX');

const r = analyzeScamInput('Votre compte Orange Money sera bloqué. Donnez le code PIN. https://orange-money-ci.xyz');
assert.ok(r.summary.startsWith('Danger'));
console.log('ok');
