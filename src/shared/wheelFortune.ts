/**
 * Roue à jetons : configuration partagée (serveur + écran) et texte des CGU.
 * Les lots restent DANS l'application (jetons, cosmétiques). Aucun retrait en argent.
 * Environ 3 tours payants sur 4 ne donnent rien ; les gros lots sont très rares. Le tour gratuit du jour est généreux (voir WHEEL_FREE_WIN_DAYS). Le retour moyen reste bien en dessous de la mise (plafond WHEEL_MAX_RETURN_RATIO).
 */
export type WheelPrizeType = 'none' | 'tokens' | 'style';

export interface WheelPrize {
  id: string;
  label: string;
  type: WheelPrizeType;
  /** jetons gagnés (type tokens) ; pour 'style' : valeur retenue dans le calcul du retour moyen */
  amount: number;
  /** poids par défaut sur 10 000 */
  weight: number;
  emoji: string;
}

export const WHEEL_PRIZES: WheelPrize[] = [
  { id: 'rien', label: 'Perdu', type: 'none', amount: 0, weight: 7300, emoji: '💨' },
  { id: 't10', label: '10 jetons', type: 'tokens', amount: 10, weight: 1600, emoji: '🪙' },
  { id: 't25', label: '25 jetons', type: 'tokens', amount: 25, weight: 700, emoji: '🪙' },
  { id: 't50', label: '50 jetons', type: 'tokens', amount: 50, weight: 280, emoji: '💰' },
  { id: 't100', label: '100 jetons', type: 'tokens', amount: 100, weight: 80, emoji: '💎' },
  { id: 'style', label: 'Article de style', type: 'style', amount: 60, weight: 30, emoji: '🎨' },
  { id: 't500', label: '500 jetons', type: 'tokens', amount: 500, weight: 10, emoji: '👑' }
];

export const WHEEL_DEFAULTS = { cost: 50, dailyLimit: 10, freeDaily: 1 };
/** Le retour moyen ne doit jamais dépasser cette part de la mise (protection contre une erreur de réglage). */
export const WHEEL_MAX_RETURN_RATIO = 0.6;
export const WHEEL_TOS_VERSION = 2;
/** Tour gratuit du jour : sur chaque série de 7 tours gratuits, ce nombre de tours donne un petit bonus (jours choisis au hasard par le serveur). */
export const WHEEL_FREE_WIN_DAYS = 3;
/** Petits lots du tour gratuit gagnant : [id, poids sur 100]. */
export const WHEEL_FREE_WIN_PRIZES: Array<[string, number]> = [['t10', 70], ['t25', 25], ['t50', 5]];

export interface WheelConfig { cost: number; dailyLimit: number; freeDaily?: number; weights: Record<string, number> }

export const wheelExpectedReturn = (cfg: WheelConfig): number => {
  const total = WHEEL_PRIZES.reduce((a, p) => a + (cfg.weights[p.id] ?? p.weight), 0);
  if (total <= 0) return 0;
  return WHEEL_PRIZES.reduce((a, p) => a + p.amount * ((cfg.weights[p.id] ?? p.weight) / total), 0);
};

export const WHEEL_TOS_TITLE = 'Conditions du Bonus Roue';
export const WHEEL_TOS: Array<{ title: string; text: string }> = [
  { title: '1. Qu\'est-ce que la Roue ?', text: 'La Roue est un bonus offert par AfriSOS à ses utilisateurs, sous forme de petits cadeaux (jetons ou articles de style). Le lot de chaque tour est choisi par le serveur : il ne peut être ni prévu, ni influencé.' },
  { title: '2. Les jetons ne valent pas de l\'argent', text: 'Les jetons gagnés ne peuvent JAMAIS être retirés, vendus, échangés contre de l\'argent ou transférés à une autre personne. Ils servent uniquement à utiliser les services et la boutique de style d\'AfriSOS.' },
  { title: '3. Aucun lot n\'est garanti', text: 'Selon les tours, le bonus peut être nul ou petit. Les gros lots sont très rares. Le tour gratuit du jour te donne un bonus au moins 3 fois sur 7 jours. Les jetons utilisés pour un tour ne sont pas remboursables.' },
  { title: '4. Utilisation raisonnable', text: 'Le nombre de tours par jour est limité. Utilise tes jetons avec mesure. Si tu veux arrêter, contacte le support : nous pouvons fermer ton accès à la Roue.' },
  { title: '5. Équité et fraude', text: 'Toute tentative de tricherie (script, faille, comptes multiples) entraîne l\'annulation des gains et peut entraîner la suspension du compte.' },
  { title: '6. Modification', text: 'AfriSOS peut modifier les lots, le prix d\'un tour ou suspendre la Roue à tout moment. Les tours déjà joués restent acquis.' }
];

/** Secteurs affichés sur la roue (purement visuel : le lot est tiré par le serveur). */
export const WHEEL_SECTORS: string[] = ['t10', 't25', 'rien', 't10', 't50', 't10', 'style', 't25', 'rien', 't100', 't10', 't500'];
