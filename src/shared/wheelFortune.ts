/**
 * Roue à jetons : configuration partagée (serveur + écran) et texte des CGU.
 * Les lots restent DANS l'application (jetons, cosmétiques). Aucun retrait en argent.
 * Environ 4 tours payants sur 5 ne donnent rien ; les gros lots sont très rares et le jackpot quasi impossible. Le tour gratuit du jour est généreux (voir WHEEL_FREE_WIN_DAYS). Le retour moyen reste en dessous de la mise (plafond WHEEL_MAX_RETURN_RATIO).
 */
export type WheelPrizeType = 'none' | 'tokens' | 'style' | 'avatar';

export interface WheelPrize {
  id: string;
  label: string;
  type: WheelPrizeType;
  /** jetons gagnés (type tokens) ; pour 'style' : valeur retenue dans le calcul du retour moyen */
  amount: number;
  /** poids par défaut sur 10 000 */
  weight: number;
  emoji: string;
  /** texte court affiché sur le secteur de la roue */
  short: string;
  /** type 'style' : articles de la boutique pouvant être gagnés (débloqués pour de vrai) */
  itemIds?: string[];
  /** jackpot : 1 chance sur N (tirage à part, non réglable) */
  oneIn?: number;
}

export const WHEEL_PRIZES: WheelPrize[] = [
  { id: 'rien', label: 'Perdu', type: 'none', amount: 0, weight: 786960, emoji: '💨', short: '—' },
  { id: 't20', label: '40 jetons', type: 'tokens', amount: 40, weight: 120000, emoji: '🪙', short: '40' },
  { id: 't50', label: '60 jetons', type: 'tokens', amount: 60, weight: 45000, emoji: '🪙', short: '60' },
  { id: 't100', label: '100 jetons', type: 'tokens', amount: 100, weight: 25000, emoji: '🪙', short: '100' },
  { id: 't200', label: '200 jetons', type: 'tokens', amount: 200, weight: 12000, emoji: '🪙', short: '200' },
  { id: 't500', label: '500 jetons', type: 'tokens', amount: 500, weight: 5000, emoji: '🪙', short: '500' },
  { id: 't1000', label: '1 000 jetons', type: 'tokens', amount: 1000, weight: 1500, emoji: '🪙', short: '1 000' },
  { id: 't5000', label: '5 000 jetons', type: 'tokens', amount: 5000, weight: 200, emoji: '🪙', short: '5 000' },
  { id: 't10000', label: '10 000 jetons', type: 'tokens', amount: 10000, weight: 40, emoji: '🪙', short: '10 000' },
  /** Jackpot : tirage à part, 1 chance sur 10 milliards. Le Fondateur ne peut pas le changer. */
  { id: 't1m', label: '1 000 000 de jetons', type: 'tokens', amount: 1000000, weight: 0, emoji: '🪙', short: '1 M', oneIn: 10_000_000_000 },
  { id: 'style', label: 'Article de style', type: 'style', amount: 120, weight: 2500, emoji: '🎨', short: 'Style', itemIds: ['bn_nuit', 'bn_or', 'ti_bouclier', 'ti_lanterne', 'ti_sage'] },
  { id: 'avatar', label: 'Avatar rare', type: 'avatar', amount: 120, weight: 1000, emoji: '🎭', short: 'Avatar' },
  { id: 'style_rare', label: 'Ambiance rare', type: 'style', amount: 300, weight: 800, emoji: '✨', short: 'Rare', itemIds: ['am_savane', 'am_pluie', 'am_fete'] }
];

export const WHEEL_DEFAULTS = { cost: 50, dailyLimit: 11, freeDaily: 1 };
/** Version du format des réglages : un réglage enregistré avec un autre format est ignoré (on repart des valeurs de départ). */
export const WHEEL_SCHEMA_VERSION = 4;
/** Après autant de tours payants perdus d'affilée, le tour suivant est gagnant (petit lot). */
export const WHEEL_PITY_STREAK = 10;
export const WHEEL_PITY_PRIZES: Array<[string, number]> = [['t20', 60], ['t50', 40]];
/** Plafond de jetons gagnés à la roue par personne et par jour. */
export const WHEEL_DAILY_WIN_CAP = 1_000_000;
/** Le retour moyen ne doit jamais dépasser cette part de la mise (protection contre une erreur de réglage). */
export const WHEEL_MAX_RETURN_RATIO = 0.75;
export const WHEEL_TOS_VERSION = 2;
/** Tour gratuit du jour : sur chaque série de 7 tours gratuits, ce nombre de tours donne un petit bonus (jours choisis au hasard par le serveur). */
export const WHEEL_FREE_WIN_DAYS = 3;
/** Petits lots du tour gratuit gagnant : [id, poids sur 100]. */
export const WHEEL_FREE_WIN_PRIZES: Array<[string, number]> = [['t20', 70], ['t50', 25], ['t100', 5]];

export interface WheelConfig { cost: number; dailyLimit: number; freeDaily?: number; weights: Record<string, number> }

export const wheelExpectedReturn = (cfg: WheelConfig): number => {
  const normal = WHEEL_PRIZES.filter((p) => !p.oneIn);
  const total = normal.reduce((a, p) => a + (cfg.weights[p.id] ?? p.weight), 0);
  if (total <= 0) return 0;
  const jackpot = WHEEL_PRIZES.reduce((a, p) => a + (p.oneIn ? p.amount / p.oneIn : 0), 0);
  return normal.reduce((a, p) => a + p.amount * ((cfg.weights[p.id] ?? p.weight) / total), 0) + jackpot;
};

export const WHEEL_TOS_TITLE = 'Conditions du Bonus Roue';
export const WHEEL_TOS: Array<{ title: string; text: string }> = [
  { title: '1. Qu\'est-ce que la Roue ?', text: 'La Roue est un bonus offert par AfriSOS à ses utilisateurs, sous forme de petits cadeaux (jetons ou articles de style). Le lot de chaque tour est choisi par le serveur : il ne peut être ni prévu, ni influencé.' },
  { title: '2. Les jetons ne valent pas de l\'argent', text: 'Les jetons gagnés ne peuvent JAMAIS être retirés, vendus, échangés contre de l\'argent ou transférés à une autre personne. Ils servent uniquement à utiliser les services et la boutique de style d\'AfriSOS.' },
  { title: '3. Aucun lot n\'est garanti', text: 'Selon les tours, le bonus peut être nul ou petit. Les gros lots sont très rares. Le tour gratuit du jour te donne un bonus au moins 3 fois sur 7 jours. Après une longue série de tours sans gain, un petit bonus t\'est accordé. Un plafond de gains par jour s\'applique. Les jetons utilisés pour un tour ne sont pas remboursables.' },
  { title: '4. Utilisation raisonnable', text: 'Le nombre de tours par jour est limité. Utilise tes jetons avec mesure. Si tu veux arrêter, contacte le support : nous pouvons fermer ton accès à la Roue.' },
  { title: '5. Équité et fraude', text: 'Toute tentative de tricherie (script, faille, comptes multiples) entraîne l\'annulation des gains et peut entraîner la suspension du compte.' },
  { title: '6. Modification', text: 'AfriSOS peut modifier les lots, le prix d\'un tour ou suspendre la Roue à tout moment. Les tours déjà joués restent acquis.' }
];

/** Les 12 secteurs affichés sur la roue : un secteur par lot, tous différents (purement visuel : le lot est tiré par le serveur). */
export const WHEEL_SECTORS: string[] = ['t20', 't100', 'rien', 't500', 'style', 't50', 't1000', 't200', 'style_rare', 't5000', 't10000', 't1m', 'avatar'];
