/**
 * Moteur d'analyse d'arnaques AfriSOS (Chasseur d'arnaques).
 * Code pur, sans dépendance : utilisé par le serveur (/api/scam/check, Raphaël) et par l'application (secours hors ligne).
 *
 * Principe : on ne dit jamais « c'est sûr ». Les verdicts possibles sont DANGER, SUSPECT ou PEU_DE_SIGNAUX.
 * On ne qualifie personne d'escroc : on décrit des signaux observables.
 */

export type ScamLevel = 'DANGER' | 'SUSPECT' | 'PEU_DE_SIGNAUX';

export interface ScamSignal {
  id: string;
  label: string;
  weight: number;
}

export interface ScamAnalysis {
  level: ScamLevel;
  score: number; // 0..100
  signals: ScamSignal[];
  urls: string[];
  phones: string[];
  advice: string[];
  /** Phrase simple qui explique pourquoi ce niveau. */
  summary: string;
}

/** Domaines officiels connus (opérateurs, banques, administrations). Un lien dont le domaine est ici n'est pas pénalisé. */
export const OFFICIAL_DOMAINS: string[] = [
  'wave.com', 'orange.ci', 'orange.com', 'orangemoney.ci', 'mtn.ci', 'mtn.com', 'moov-africa.ci', 'moov-africa.com',
  'societegenerale.ci', 'sgbci.ci', 'ecobank.com', 'bicici.com', 'nsiabanque.ci', 'coris.bank', 'uba.africa', 'bridgebank.ci',
  'bceao.int', 'cnps.ci', 'impots.gouv.ci', 'gouv.ci', 'douanes.ci', 'artci.ci', 'cie.ci', 'sodeci.ci',
  'google.com', 'facebook.com', 'whatsapp.com', 'tiktok.com', 'youtube.com', 'afrisos.com', 'afrisos.online',
];

/** Marques souvent imitées par les faux liens. */
const BRAND_WORDS = [
  'wave', 'orange', 'orangemoney', 'mtn', 'momo', 'moov', 'moovmoney', 'sgbci', 'societegenerale', 'ecobank', 'nsia', 'bici',
  'bceao', 'cnps', 'impots', 'douane', 'cie', 'sodeci', 'whatsapp', 'facebook', 'paypal', 'binance', 'western', 'ria',
];

const URL_SHORTENERS = [
  'bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at', 'ow.ly', 'tiny.cc', 'rebrand.ly', 'lnkd.in', 'wa.link',
];

const RISKY_TLDS = ['xyz', 'top', 'click', 'icu', 'tk', 'ml', 'ga', 'cf', 'gq', 'buzz', 'cyou', 'monster', 'rest', 'work', 'live', 'site', 'shop'];

interface TextRule {
  id: string;
  label: string;
  weight: number;
  test: RegExp;
}

const TEXT_RULES: TextRule[] = [
  {
    id: 'ask_pin',
    label: 'Demande de code PIN, de code reçu par SMS ou de mot de passe',
    weight: 40,
    test: /(code\s*(pin|secret|confidentiel|de\s*(validation|confirmation|verification|vérification))|\bpin\b|mot\s*de\s*passe|otp|code\s*recu|code\s*reçu|donne(z)?[- ]?(moi)?\s*le\s*code)/i,
  },
  {
    id: 'fake_urgency',
    label: 'Fausse urgence ou menace (compte bloqué, délai très court)',
    weight: 20,
    test: /(urgent|urgence|immediatement|immédiatement|dans\s*les?\s*\d+\s*(minutes?|heures?|h)\b|derniere\s*chance|dernière\s*chance|sera\s*(bloque|bloqué|suspendu|ferme|fermé)|compte\s*(bloque|bloqué|suspendu|desactive|désactivé)|avant\s*ce\s*soir|sous\s*\d+\s*(h\b|heures?))/i,
  },
  {
    id: 'fake_prize',
    label: 'Faux gain, tirage au sort ou lot',
    weight: 30,
    test: /(felicitations|félicitations|vous\s*avez\s*gagn|gagnant|tirage\s*au\s*sort|loterie|lot\s*de|million|iphone\s*gratuit|cadeau\s*gratuit|bonus\s*gratuit)/i,
  },
  {
    id: 'advance_fee',
    label: 'Argent à envoyer d\'avance (frais, caution, déblocage)',
    weight: 35,
    test: /(frais\s*(de\s*)?(dossier|deblocage|déblocage|livraison|douane|transfert|recrutement|inscription)|caution|payer\s*d['’]abord|envoy(er|ez)\s*(d['’]abord\s*)?\d[\d\s.]*\s*(f|fcfa|xof|cfa)|acompte\s*(obligatoire|exig))/i,
  },
  {
    id: 'wrong_transfer',
    label: 'Prétendu transfert « par erreur » à renvoyer',
    weight: 35,
    test: /(par\s*erreur.{0,60}(renvo|rembours|retourn)|(renvo|rembours|retourn).{0,60}par\s*erreur|erreur\s*de\s*(depot|dépôt|transfert|numero|numéro))/i,
  },
  {
    id: 'impersonate_operator',
    label: 'Se fait passer pour un opérateur, une banque ou une administration',
    weight: 20,
    test: /(bceao|banque\s*centrale|minist[eè]re|tr[eé]sor\s*public|service\s*client(ele|èle)?|agent\s*(orange|mtn|moov|wave)|(orange|mtn|moov|wave)\s*(money)?\s*(vous|informe|service)|votre\s*banque|support\s*technique|la\s*cnps|les?\s*impots|les?\s*imp[oô]ts|douane)/i,
  },
  {
    id: 'secrecy',
    label: 'Demande de garder le secret',
    weight: 20,
    test: /(ne\s*(le\s*)?(dis|dites|dire)\s*(a|à)\s*personne|reste\s*(entre\s*nous|discret)|garde\s*(ca|ça)\s*secret|confidentiel)/i,
  },
  {
    id: 'move_chat',
    label: 'Veut vous faire passer sur WhatsApp ou Telegram',
    weight: 15,
    test: /(whatsapp|telegram|wa\.me|t\.me|contactez[- ]nous\s*sur)/i,
  },
  {
    id: 'guaranteed_returns',
    label: 'Promesse de gains garantis ou d\'investissement miracle',
    weight: 35,
    test: /(gains?\s*garantis?|rentabilit(e|é)\s*garantie|doublez?\s*votre\s*(argent|mise)|investissez?\s*\d|multipli(er|ez)\s*votre\s*argent|crypto.{0,30}(garanti|rapide)|\d+\s*%\s*(par\s*(jour|semaine)|en\s*\d+\s*(jours?|heures?)))/i,
  },
  {
    id: 'fake_job',
    label: 'Offre d\'emploi facile avec paiement ou coordonnées demandés',
    weight: 25,
    test: /(emploi\s*(facile|garanti)|recrutement\s*(immediat|immédiat|urgent)|gagnez?\s*\d[\d\s.]*\s*(f|fcfa|xof)\s*par\s*(jour|semaine)|travail\s*a\s*domicile|travail\s*à\s*domicile)/i,
  },
  {
    id: 'romance_help',
    label: 'Demande d\'aide financière urgente d\'un inconnu',
    weight: 20,
    test: /(j['’]ai\s*besoin\s*de\s*votre\s*aide\s*financi|je\s*suis\s*bloqu(e|é)\s*a\s*l['’]aeroport|envoie[- ]moi\s*de\s*l['’]argent|mon\s*colis\s*est\s*bloqu)/i,
  },
  {
    id: 'family_in_distress',
    label: 'Se fait passer pour un proche avec un nouveau numéro et demande de l\'argent',
    weight: 35,
    test: /(c['’]est\s*(maman|papa|mamie|papi|ton\s*fils|ta\s*fille|ton\s*fr[eè]re|ta\s*s[oœ]ur|moi)|j['’]ai\s*chang[eé]\s*de\s*(num[eé]ro|t[eé]l[eé]phone)|nouveau\s*num[eé]ro)[\s\S]{0,160}(envoie|envoyer|transf[eè]re|d[eé]panne|urgent|besoin|momo|orange\s*money|wave)/i,
  },
  {
    id: 'fake_sale',
    label: 'Vente à prix cassé avec avance ou paiement avant livraison',
    weight: 30,
    test: /(\b(iphone|samsung|ps5|playstation|macbook|laptop|ordinateur|tv|moto|voiture|terrain|appartement|villa)\b[\s\S]{0,100}(avance|acompte|envoy(er|ez)|payer\s*d['’]abord|frais\s*d['’]exp[eé]dition|r[eé]server)|prix\s*(cass[eé]|imbattable|liquidation)[\s\S]{0,80}(avance|acompte|envoy)|avance\s*(de\s*)?\d)/i,
  },
  {
    id: 'gift_fee',
    label: 'Cadeau, colis ou héritage à recevoir contre un paiement',
    weight: 30,
    test: /(cadeau|colis|h[eé]ritage|b[eé]n[eé]ficiaire|\bdon\b)[\s\S]{0,120}(envoy\w+|pay\w+|frais)[^.]{0,40}\d{3,}/i,
  },
  {
    id: 'sensitive_data',
    label: 'Demande de pièces d\'identité, carte bancaire ou photos privées',
    weight: 25,
    test: /(envoy(er|ez)\s*(une\s*)?(copie|photo)\s*de\s*(votre\s*)?(cni|carte|passeport|piece|pièce)|numero\s*de\s*(votre\s*)?carte|cvv|date\s*d['’]expiration)/i,
  },
  {
    id: 'fake_breach',
    label: 'Prétend que votre compte est piraté ou compromis pour vous faire cliquer ou donner un code',
    weight: 30,
    test: /(compte\s*(a\s*[eé]t[eé]\s*)?(pirat[eé]|compromis|hack)|connexion\s*(suspecte|inhabituelle)|activit[eé]\s*suspecte|fuite\s*de\s*donn[eé]es|s[eé]curis(er|ez)\s*(votre|maintenant)|v[eé]rifi(er|ez)\s*(votre\s*)?(compte|identit[eé]))/i,
  },
  {
    id: 'kyc_update',
    label: 'Demande de « mise à jour » ou de « vérification » de compte (faux contrôle d\'identité)',
    weight: 25,
    test: /(mise\s*[aà]\s*jour\s*(de\s*)?(votre\s*)?(compte|kyc|identit|donn[eé]es)|\bkyc\b|actualis(er|ez)\s*(votre\s*)?(compte|identit))/i,
  },
  {
    id: 'remote_access',
    label: 'Veut installer une application ou prendre le contrôle de votre téléphone',
    weight: 40,
    test: /(anydesk|teamviewer|rustdesk|\.apk\b|partage(r|z)\s*(votre\s*)?[eé]cran)/i,
  },
  {
    id: 'qr_receive_money',
    label: 'Demande de scanner un code QR ou de valider un paiement pour « recevoir » de l\'argent',
    weight: 35,
    test: /(scann(er|ez)\s*(ce|le|ci[- ]dessous)?\s*(code\s*)?qr[\s\S]{0,80}(recev|encaiss|gagn|rembours)|(recev|encaiss|rembours)[\s\S]{0,80}scann(er|ez)\s*(ce|le)\s*(code\s*)?qr)/i,
  },
  {
    id: 'fake_authority',
    label: 'Se fait passer pour la police, la gendarmerie ou la justice et réclame de l\'argent',
    weight: 35,
    test: /((police|gendarmerie|justice|tribunal|interpol|procureur)[\s\S]{0,120}(amende|payer|paiement|caution|frais|virement)|(amende|infraction)[\s\S]{0,80}(payer|paiement)[\s\S]{0,60}(lien|wave|orange|momo|mtn|moov))/i,
  },
  {
    id: 'loan_fee',
    label: 'Prêt rapide sans garantie qui demande des frais avant de verser l\'argent',
    weight: 30,
    test: /(pr[eê]t\s*(rapide|imm[eé]diat|sans\s*(garantie|justificatif))|cr[eé]dit\s*(rapide|imm[eé]diat|sans\s*garantie)|obtenez?\s*un\s*pr[eê]t)[\s\S]{0,160}(frais|dossier|assurance|caution|avance|payer)/i,
  },
  {
    id: 'visa_scholarship',
    label: 'Visa, bourse ou voyage « garanti » contre paiement',
    weight: 25,
    test: /(visa|bourse|immigration|green\s*card|loterie\s*am[eé]ricaine|canada|travail\s*[aà]\s*l['’][eé]tranger)[\s\S]{0,120}(garanti|frais|payer|paiement|avance|dossier\s*(urgent|prioritaire))/i,
  },
  {
    id: 'delivery_smish',
    label: 'Faux message de livraison de colis avec frais ou lien',
    weight: 20,
    test: /((colis|livraison|commande)[\s\S]{0,100}(frais|retenu|bloqu[eé]|en\s*attente|[eé]chec|reprogramm)[\s\S]{0,100}(lien|cliquez|payer|http|www)|(cliquez|lien)[\s\S]{0,60}(colis|livraison))/i,
  },
  {
    id: 'fake_unpaid',
    label: 'Fausse facture ou fausse dette avec menace de coupure ou de poursuites',
    weight: 25,
    test: /((facture|imp[aä]y[eé]|arri[eé]r[eé]|dette)[\s\S]{0,100}(coupure|suspension|poursuite|huissier|saisie|derni[eè]re\s*relance)|(coupure|suspension|saisie)[\s\S]{0,80}(sous\s*\d+\s*(h|heures?|jours?)))/i,
  },
];

const URL_REGEX = /(?<![\p{L}\p{N}])((?:https?:\/\/|www\.)[^\s<>"'()]+|(?:bit\.ly|cutt\.ly|tinyurl\.com|rb\.gy|is\.gd|shorturl\.at|ow\.ly|tiny\.cc|rebrand\.ly|wa\.link|t\.co|lnkd\.in)\/[^\s<>"'()]+|(?:[\p{L}\p{N}-]+\.)+(?:com|net|org|info|xyz|top|click|icu|tk|ml|ga|cf|gq|buzz|cyou|ci|site|online|shop|live|work|link|me|co|app)(?:\/[^\s<>"'()]*)?)/giu;

const PHONE_REGEX = /(?:\+|00)?\s*(?:225[\s.-]?)?(?:\d[\s.-]?){8,10}/g;

export function extractUrls(text: string): string[] {
  const found = new Set<string>();
  const matches = String(text || '').match(URL_REGEX) || [];
  for (const m of matches) {
    const cleaned = m.replace(/[.,;:!?]+$/, '');
    if (cleaned.length >= 4) found.add(cleaned);
  }
  return Array.from(found).slice(0, 10);
}

export function normalizePhone(raw: string): string | null {
  let digits = String(raw || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);
  digits = digits.replace(/^\+/, '');
  if (digits.startsWith('225') && digits.length >= 13) digits = digits.slice(3);
  if (digits.length === 10) return '+225' + digits;
  if (digits.length === 8) return '+225' + digits; // anciens numéros à 8 chiffres
  if (digits.length >= 11 && digits.length <= 15) return '+' + digits; // numéro étranger
  return null;
}

export function extractPhones(text: string): string[] {
  const found = new Set<string>();
  const matches = String(text || '').match(PHONE_REGEX) || [];
  for (const m of matches) {
    const p = normalizePhone(m);
    if (p) found.add(p);
  }
  return Array.from(found).slice(0, 10);
}

export function hostnameOf(url: string): string {
  let u = String(url || '').trim().toLowerCase();
  u = u.replace(/^[a-z]+:\/\//, '');
  u = u.replace(/^www\./, '');
  const host = u.split(/[/?#]/)[0];
  return host.split('@').pop()!.split(':')[0];
}

/** Services publics où n'importe qui peut créer une page : une marque officielle n'y est pas garantie. */
const USER_CONTENT_HOSTS = ['sites.google.com', 'forms.gle', 'forms.google.com', 'docs.google.com', 'drive.google.com', 'linktr.ee', 'wixsite.com', 'blogspot.com', 'weebly.com', 'web.app', 'firebaseapp.com', 'github.io', 'netlify.app', 'vercel.app'];

/** Lettres d'autres alphabets qui ressemblent à une lettre latine (cyrillique, grec, arménien, etc.). */
const LOOKALIKE_LETTERS: Record<string, string> = {
  'а': 'a', 'в': 'b', 'с': 'c', 'ԁ': 'd', 'е': 'e', 'ё': 'e', 'һ': 'h', 'і': 'i', 'ї': 'i', 'ј': 'j', 'к': 'k', 'ӏ': 'l', 'м': 'm', 'н': 'h', 'о': 'o', 'р': 'p', 'ԛ': 'q', 'г': 'r', 'ѕ': 's', 'т': 't', 'ү': 'y', 'у': 'y', 'х': 'x', 'ѡ': 'w', 'ԝ': 'w',
  'α': 'a', 'β': 'b', 'γ': 'y', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'μ': 'u', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ω': 'w',
  'ɑ': 'a', 'ɡ': 'g', 'ı': 'i', 'ⅼ': 'l', 'ℓ': 'l', 'ɩ': 'i', 'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ɢ': 'g', 'ʜ': 'h', 'ɪ': 'i', 'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n', 'ᴏ': 'o', 'ᴘ': 'p', 'ʀ': 'r', 'ꜱ': 's', 'ᴛ': 't', 'ᴜ': 'u', 'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z',
  'ո': 'n', 'ս': 'u', 'օ': 'o', 'ց': 'g', 'զ': 'q', 'ԍ': 'g', 'ʋ': 'v', 'ɱ': 'm',
};
const INVISIBLE_CHARS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad\u034f\u180e]/g;
const NON_LATIN_LETTER = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Cherokee}\p{Script=Georgian}\p{Script=Coptic}]/u;
const SCRIPT_NAMES: Array<[RegExp, string]> = [
  [/\p{Script=Cyrillic}/u, 'cyrillique'], [/\p{Script=Greek}/u, 'grec'], [/\p{Script=Armenian}/u, 'arménien'],
  [/\p{Script=Cherokee}/u, 'cherokee'], [/\p{Script=Georgian}/u, 'géorgien'], [/\p{Script=Coptic}/u, 'copte'],
];

/** Ramène les lettres jumelles et les caractères invisibles à leur forme latine, pour que les règles ne soient pas contournées. */
export function foldLookalikes(text: string): string {
  const t = String(text || '').normalize('NFKC').replace(INVISIBLE_CHARS, '');
  return Array.from(t).map(ch => (ch.charCodeAt(0) > 127 ? (LOOKALIKE_LETTERS[ch.toLowerCase()] ?? ch) : ch)).join('');
}

/** Caractères d'un mot qui sont d'un autre alphabet alors que le mot contient aussi des lettres latines (ex. « Оrange » avec un O cyrillique). */
export function mixedScriptChars(word: string): string[] {
  const w = String(word || '');
  if (!/[a-zA-Z]/.test(w)) return [];
  const odd: string[] = [];
  for (const ch of Array.from(w)) {
    if (NON_LATIN_LETTER.test(ch)) {
      const name = SCRIPT_NAMES.find(([re]) => re.test(ch))?.[1] || 'autre alphabet';
      const d = `« ${ch} » (${name})`;
      if (!odd.includes(d)) odd.push(d);
    }
  }
  return odd;
}

/** Remplace les chiffres et lettres d'autres alphabets utilisés pour imiter une marque (0range, paypa1, оrange). */
export function deobfuscate(token: string): string {
  const map: Record<string, string> = {
    '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's',
  };
  return Array.from(String(token || '').normalize('NFKC').replace(INVISIBLE_CHARS, '').toLowerCase()).map(ch => map[ch] ?? LOOKALIKE_LETTERS[ch] ?? ch).join('');
}

function isUserContentHost(host: string): boolean {
  return USER_CONTENT_HOSTS.some(d => host === d || host.endsWith('.' + d));
}

function isOfficialHost(host: string): boolean {
  if (isUserContentHost(host)) return false;
  return OFFICIAL_DOMAINS.some(d => host === d || host.endsWith('.' + d));
}

/** Forme canonique d'une valeur signalée : sert à retrouver le même numéro/lien même écrit différemment. */
export function canonicalScamValue(type: string, value: string): string {
  const raw = String(value || '').trim().toLowerCase();
  if (type === 'NUMERO') {
    return normalizePhone(raw) || raw.replace(/\s+/g, '');
  }
  if (type === 'LIEN') {
    const host = hostnameOf(raw);
    const afterHost = raw.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').slice(host.length).replace(/\/+$/, '');
    return host + afterHost;
  }
  return raw.replace(/\s+/g, ' ');
}

function editDistance(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function hasDoubledLetter(label: string, base: string): boolean {
  for (let i = 0; i < label.length; i++) {
    if (label.slice(0, i) + label.slice(i + 1) === base && (label[i] === label[i - 1] || label[i] === label[i + 1])) return true;
  }
  return false;
}

/** Retourne le site officiel imité si le nom du domaine n'en diffère que d'une ou deux lettres (noms de 5 lettres ou plus). */
function typoOfOfficial(host: string): string | null {
  const parts = host.split('.');
  if (parts.length < 2) return null;
  const label = parts.length >= 3 && ['co', 'com', 'org', 'net', 'gouv'].includes(parts[parts.length - 2]) ? parts[parts.length - 3] : parts[parts.length - 2];
  for (const d of OFFICIAL_DOMAINS) {
    const base = d.split('.').filter(x => !['com', 'ci', 'gouv', 'org', 'net', 'int', 'bank', 'africa', 'online'].includes(x))[0] || '';
    if (base.length < 5 || label === base) continue;
    const dist = editDistance(label, base);
    if (dist < 1) continue;
    // Noms courts (5-6 lettres) : seulement une lettre doublée (« orrange »), pour ne pas accuser « tiktokv » ou « doris ».
    if (base.length < 7) { if (label.length === base.length + 1 && dist === 1 && hasDoubledLetter(label, base)) return d; continue; }
    if (dist <= (base.length >= 10 ? 2 : 1)) return d;
  }
  return null;
}

function analyzeUrl(url: string): ScamSignal[] {
  const signals: ScamSignal[] = [];
  const host = hostnameOf(url);
  if (!host) return signals;
  if (isOfficialHost(host)) return signals;

  if (isUserContentHost(host)) {
    const path = String(url || '').toLowerCase();
    const mentionsBrand = BRAND_WORDS.some(b => path.includes(b));
    signals.push({
      id: 'url_user_content',
      label: `Page créée par un particulier sur ${host} : n'importe qui peut y écrire le nom d'une marque${mentionsBrand ? ' (ici une marque connue est citée)' : ''}`,
      weight: mentionsBrand ? 35 : 15,
    });
    return signals;
  }

  if (/\.apk(\?|#|$)/i.test(String(url || '').split('?')[0] + (String(url).includes('?') ? '?' : ''))) {
    signals.push({ id: 'url_apk', label: 'Le lien télécharge une application (.apk) : elle peut voler vos codes et votre argent', weight: 40 });
  }
  let mixedFlagged = false;
  if (/[^\x00-\x7f]/.test(host)) {
    if (INVISIBLE_CHARS.test(host)) {
      signals.push({ id: 'url_invisible', label: 'Nom de site contenant des caractères invisibles (technique pour tromper l\'œil)', weight: 40 });
    }
    INVISIBLE_CHARS.lastIndex = 0;
    const odd = Array.from(new Set(host.split('.').flatMap(l => mixedScriptChars(l))));
    if (odd.length) {
      mixedFlagged = true;
      signals.push({ id: 'url_mixed_script', label: `Nom de site écrit avec des lettres d'un autre alphabet qui ressemblent aux nôtres : ${odd.slice(0, 3).join(', ')}. À l'œil nu, ça paraît normal`, weight: 55 });
    }
    // Faux jumeau exact d'un site officiel, écrit avec des lettres déguisées
    const folded = deobfuscate(host.replace(/^www\./, ''));
    const twin = OFFICIAL_DOMAINS.find(d => folded === d || folded.endsWith('.' + d));
    if (twin && !isOfficialHost(host)) {
      signals.push({ id: 'url_homograph_official', label: `Faux jumeau du site officiel ${twin} : le nom est écrit avec des lettres déguisées (${host})`, weight: 70 });
    }
  }
  if (URL_SHORTENERS.includes(host)) {
    signals.push({ id: 'url_shortener', label: `Lien raccourci (${host}) : impossible de voir la vraie destination`, weight: 20 });
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    signals.push({ id: 'url_ip', label: 'Lien qui pointe vers une adresse numérique au lieu d\'un nom de site', weight: 30 });
  }
  if (host.startsWith('xn--') || host.includes('.xn--')) {
    signals.push({ id: 'url_punycode', label: 'Nom de site avec caractères déguisés', weight: 30 });
  }
  if (/@/.test(url.replace(/^[a-z]+:\/\//i, '').split('/')[0])) {
    signals.push({ id: 'url_at', label: 'Lien qui cache sa vraie destination avec « @ »', weight: 30 });
  }
  const labels = host.split('.');
  const tld = labels[labels.length - 1];
  const tokens = host.split(/[.-]/).filter(Boolean);
  // Marques longues : présentes dans un morceau du nom. Marques courtes : seulement si le morceau commence par la marque (ex. wave2024).
  const brand = BRAND_WORDS.find(b =>
    tokens.some(t => (b.length >= 5 ? t.includes(b) : t === b || (t.startsWith(b) && /^\d+$/.test(t.slice(b.length)))))
  ) || BRAND_WORDS.find(b => b.length <= 4 && tokens.length >= 2 && tokens.slice(0, -1).some(t => t === b));
  if (brand) {
    signals.push({ id: 'url_brand_fake', label: `Imite le nom « ${brand} » mais n'est pas un site officiel (${host})`, weight: 45 });
  }
  if (!brand) {
    // Même test après remplacement des chiffres et des lettres d'autres alphabets (0range, paypa1, оrange…)
    const decoded = tokens.map(deobfuscate);
    const disguised = BRAND_WORDS.find(b =>
      b.length >= 4 && decoded.some((t, i) => t !== tokens[i] && (b.length >= 5 ? t.includes(b) : t === b))
    );
    if (disguised) {
      signals.push({ id: 'url_lookalike', label: `Imite « ${disguised} » avec des lettres ou chiffres déguisés (${host})`, weight: 50 });
    } else if ((NON_LATIN_LETTER.test(host) || Array.from(host).some(c => LOOKALIKE_LETTERS[c])) && !mixedFlagged) {
      signals.push({ id: 'url_lookalike', label: 'Nom de site avec des lettres d\'un autre alphabet, souvent utilisées pour imiter une marque', weight: 35 });
    }
  }
  if (!brand) {
    // Faute de frappe sur un site officiel : « orrange.ci », « societegenrale.ci »…
    const typo = typoOfOfficial(host);
    if (typo) signals.push({ id: 'url_typosquat', label: `Ressemble beaucoup au site officiel ${typo} sans être le même (${host})`, weight: 50 });
  }
  if (RISKY_TLDS.includes(tld)) {
    signals.push({ id: 'url_risky_tld', label: `Terminaison de site souvent utilisée pour les arnaques (.${tld})`, weight: 15 });
  }
  if ((host.match(/-/g) || []).length >= 3) {
    signals.push({ id: 'url_hyphens', label: 'Nom de site avec beaucoup de tirets', weight: 10 });
  }
  if (labels.length >= 5) {
    signals.push({ id: 'url_subdomains', label: 'Nom de site avec trop de sous-parties', weight: 10 });
  }
  if (/^http:\/\//i.test(url)) {
    signals.push({ id: 'url_http', label: 'Lien non sécurisé (http, pas https)', weight: 5 });
  }
  return signals;
}

function adviceFor(level: ScamLevel, signalIds: Set<string>): string[] {
  const advice: string[] = [];
  if (signalIds.has('ask_pin')) {
    advice.push('Ne donnez JAMAIS votre code PIN ni un code reçu par SMS, même à quelqu\'un qui dit être de l\'opérateur.');
  }
  if (signalIds.has('advance_fee') || signalIds.has('wrong_transfer') || signalIds.has('guaranteed_returns')) {
    advice.push('N\'envoyez aucun argent. Un vrai gain ou emploi ne demande jamais de payer d\'avance.');
  }
  if ([...signalIds].some(s => s.startsWith('url_'))) {
    advice.push('Ne cliquez pas sur le lien. Pour un service officiel, tapez vous-même l\'adresse ou utilisez l\'application officielle.');
  }
  if (signalIds.has('url_mixed_script') || signalIds.has('url_homograph_official') || signalIds.has('text_homograph') || signalIds.has('text_homoglyph')) {
    advice.push('Certains faux sites ont exactement l\'air du vrai : une lettre (le « a », le « o »…) vient d\'un autre alphabet et ne se voit pas à l\'œil. Ne suivez aucun lien reçu : tapez vous-même l\'adresse officielle, ou utilisez l\'application.');
  }
  if (signalIds.has('fake_breach') || signalIds.has('kyc_update')) {
    advice.push('Un vrai service ne vous demande jamais de « vérifier » ou « sécuriser » votre compte par un lien reçu par message. Ouvrez l\'application officielle vous-même.');
  }
  if (signalIds.has('remote_access') || signalIds.has('url_apk')) {
    advice.push('N\'installez aucune application reçue par message ou par appel, et ne laissez personne prendre le contrôle de votre téléphone.');
  }
  if (signalIds.has('qr_receive_money')) {
    advice.push('Pour RECEVOIR de l\'argent, vous n\'avez jamais à scanner un code QR, taper votre PIN ou valider un paiement.');
  }
  if (signalIds.has('fake_authority')) {
    advice.push('La police, la gendarmerie et la justice ne réclament jamais d\'amende par Mobile Money ou par un lien reçu par message.');
  }
  if (signalIds.has('impersonate_operator')) {
    advice.push('Raccrochez et rappelez le service client officiel de l\'opérateur, avec le numéro indiqué sur son site ou son application, depuis votre propre téléphone.');
  }
  if (level === 'DANGER') {
    advice.push('Ne répondez pas, bloquez l\'expéditeur et signalez-le ici pour protéger les autres.');
  } else if (level === 'SUSPECT') {
    advice.push('Prenez le temps : vérifiez auprès d\'un proche ou du service officiel avant d\'agir.');
  } else {
    advice.push('Aucun signal connu ne ressort, mais cela ne garantit pas que c\'est fiable. Restez prudent avec toute demande d\'argent ou de code.');
  }
  return advice;
}

export function summaryFor(level: ScamLevel, signals: ScamSignal[]): string {
  const top = [...signals].filter(s => s.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 3).map(s => s.label.charAt(0).toLowerCase() + s.label.slice(1));
  if (level === 'PEU_DE_SIGNAUX') {
    return top.length > 0
      ? `Peu de signaux d'arnaque, mais attention : ${top.join(' ; ')}. Cela ne prouve pas que c'est fiable.`
      : "Aucun signal d'arnaque connu. Cela ne prouve pas que c'est fiable : restez prudent avec toute demande d'argent ou de code.";
  }
  const lead = level === 'DANGER' ? 'Danger : ce message cumule plusieurs signes classiques d\'arnaque' : 'Suspect : certains signes ressemblent à une arnaque';
  return `${lead} (${top.join(' ; ')}).`;
}

export function levelFromScore(score: number): ScamLevel {
  if (score >= 60) return 'DANGER';
  if (score >= 30) return 'SUSPECT';
  return 'PEU_DE_SIGNAUX';
}

/** Analyse un texte libre (message, numéro, lien) et renvoie les signaux d'arnaque détectés. */
export function analyzeScamInput(input: string): ScamAnalysis {
  const original = String(input || '').slice(0, 4000);
  // Les règles lisent le texte « remis à plat » : un escroc qui écrit « Оrаnge » avec des lettres cyrilliques ne leur échappe plus.
  const text = foldLookalikes(original);
  const signals: ScamSignal[] = [];

  // Un message qui met EN GARDE (« ne donnez jamais votre code ») n'est pas une demande de code.
  const WARNING = /(ne\s+(?:donnez|donne|communiquez|communique|partagez|partage|divulguez|divulgue|transmettez|transmets)\s+(?:jamais|pas)|jamais\s+(?:donner|communiquer|partager|divulguer|transmettre)|n['’]installez\s+(?:jamais|pas)|ne\s+(?:cliquez|scannez|installez|le\s+faites)\s+(?:jamais|pas)|ne\s+(?:le|la|les)\s+(?:donnez|communiquez|partagez)\s+(?:jamais|pas))/i;
  const textWithoutWarnings = text.split(/(?<=[.!?\n])/).filter(part => !WARNING.test(part)).join(' ');

  const FEES_WAIVED = /(frais[^.\n]{0,30}(offerts?|gratuits?)|sans\s*frais|gratuit(ement)?[^.\n]{0,20}frais)/i;
  for (const rule of TEXT_RULES) {
    if ((rule.id === 'loan_fee' || rule.id === 'advance_fee') && FEES_WAIVED.test(text)) continue;
    const subject = ['ask_pin', 'fake_urgency', 'remote_access', 'qr_receive_money'].includes(rule.id) ? textWithoutWarnings : text;
    if (rule.test.test(subject)) {
      signals.push({ id: rule.id, label: rule.label, weight: rule.weight });
    }
  }

  // Mots écrits avec des alphabets mélangés, ou lettres invisibles glissées dans un mot
  const oddWords: string[] = [];
  for (const w of original.match(/[\p{L}\p{N}]{3,}/gu) || []) {
    const odd = mixedScriptChars(w);
    if (odd.length && !oddWords.includes(`« ${w} » : ${odd.slice(0, 2).join(', ')}`)) oddWords.push(`« ${w} » : ${odd.slice(0, 2).join(', ')}`);
  }
  if (oddWords.length) {
    signals.push({ id: 'text_homoglyph', label: `Mot écrit avec des lettres d'un autre alphabet mélangées aux nôtres (${oddWords.slice(0, 2).join(' ; ')}) : technique pour tromper l'œil`, weight: 30 });
  }
  if (/\p{L}[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad\u034f\u180e]+\p{L}/u.test(original)) {
    signals.push({ id: 'text_invisible', label: 'Caractères invisibles glissés dans les mots (technique pour échapper aux filtres)', weight: 20 });
  }

  const urls = extractUrls(original);
  for (const u of urls) {
    for (const s of analyzeUrl(u)) {
      if (!signals.some(x => x.id === s.id)) signals.push(s);
    }
  }

  const phones = extractPhones(original);
  const foreignPhone = phones.find(p => !p.startsWith('+225'));
  if (foreignPhone && /(orange|mtn|moov|wave|banque|service\s*client)/i.test(text)) {
    signals.push({
      id: 'foreign_number_claims_local',
      label: 'Numéro étranger qui prétend être un service local',
      weight: 25,
    });
  }

  // Combinaisons plus graves : le cumul de signaux vaut plus que leur somme simple.
  const ids = new Set(signals.map(s => s.id));
  let score = signals.reduce((sum, s) => sum + s.weight, 0);
  if (ids.has('ask_pin') && (ids.has('impersonate_operator') || ids.has('fake_urgency'))) score += 20;
  if (ids.has('url_brand_fake') && (ids.has('ask_pin') || ids.has('fake_urgency'))) score += 15;
  if (ids.has('family_in_distress') && ids.has('fake_urgency')) score += 15;
  if (ids.has('fake_authority') && ids.has('fake_urgency')) score += 15;
  if ((ids.has('fake_breach') || ids.has('kyc_update')) && [...ids].some(i => i.startsWith('url_'))) score += 15;
  if (ids.has('url_shortener') && [...ids].some(i => ['fake_prize', 'advance_fee', 'ask_pin', 'fake_sale', 'gift_fee', 'guaranteed_returns'].includes(i))) score += 15;
  if (ids.has('url_lookalike') && (ids.has('ask_pin') || ids.has('fake_urgency'))) score += 15;
  if ((ids.has('url_mixed_script') || ids.has('url_homograph_official')) && signals.some(x => x.id !== 'url_mixed_script' && x.id !== 'url_homograph_official' && x.weight >= 20)) score += 15;
  score = Math.max(0, Math.min(100, score));

  const level = levelFromScore(score);
  return { level, score, signals, urls, phones, advice: adviceFor(level, ids), summary: summaryFor(level, signals) };
}

export interface KnownScamScript {
  id: string;
  title: string;
  how: string;
  redFlags: string[];
  whatToDo: string;
}

/** Arnaques courantes en Côte d'Ivoire : base pédagogique affichée dans l'application (aucun numéro réel n'est inventé). */
export const KNOWN_SCAM_SCRIPTS: KnownScamScript[] = [
  {
    id: 'fake_agent_pin',
    title: 'Faux agent Mobile Money',
    how: 'Un « agent » vous appelle ou écrit : votre compte va être bloqué, il faut lui donner votre code PIN ou le code reçu par SMS pour le « sauver ».',
    redFlags: ['Appel ou SMS non demandé', 'Urgence', 'Demande de code PIN ou de code reçu'],
    whatToDo: 'Raccrochez. Aucun agent officiel ne demande votre code. Rappelez le service client officiel.',
  },
  {
    id: 'wrong_deposit',
    title: 'Dépôt « par erreur »',
    how: 'Vous recevez un faux SMS de dépôt, puis quelqu\'un vous appelle : « j\'ai envoyé par erreur, renvoyez-moi ». Le dépôt n\'a jamais eu lieu.',
    redFlags: ['SMS de dépôt jamais confirmé dans l\'application officielle', 'Pression pour renvoyer vite'],
    whatToDo: 'Vérifiez votre solde dans l\'application ou par le code USSD officiel avant tout renvoi.',
  },
  {
    id: 'fake_lottery',
    title: 'Faux tirage au sort',
    how: 'Un message annonce que vous avez gagné un téléphone ou de l\'argent, mais il faut payer des frais ou donner vos informations.',
    redFlags: ['Vous n\'avez participé à aucun tirage', 'Frais à payer pour recevoir le lot'],
    whatToDo: 'Ignorez et ne payez rien. Un vrai gain ne coûte rien.',
  },
  {
    id: 'fake_job',
    title: 'Faux emploi ou faux recrutement',
    how: 'Une offre très bien payée demande des frais de dossier, de formation ou d\'uniforme avant de commencer.',
    redFlags: ['Salaire trop beau', 'Frais à payer d\'avance', 'Contact seulement par WhatsApp'],
    whatToDo: 'Un vrai employeur ne fait jamais payer l\'embauche. Vérifiez l\'entreprise et rencontrez-la en personne.',
  },
  {
    id: 'fake_online_sale',
    title: 'Fausse vente en ligne',
    how: 'Un vendeur demande un acompte avant de montrer le produit ou de livrer, puis disparaît.',
    redFlags: ['Prix très bas', 'Acompte exigé avant livraison', 'Photos copiées'],
    whatToDo: 'Payez à la livraison, après avoir vu le produit, ou utilisez un point de rencontre sûr.',
  },
  {
    id: 'fake_link_sms',
    title: 'Faux lien dans un SMS',
    how: 'Un SMS avec un lien vers une fausse page (Wave, Orange Money, banque, impôts) pour voler vos identifiants.',
    redFlags: ['Lien raccourci ou au nom bizarre', 'Page qui demande PIN ou mot de passe'],
    whatToDo: 'Ne cliquez pas. Ouvrez l\'application officielle vous-même.',
  },
  {
    id: 'investment',
    title: 'Faux investissement miracle',
    how: 'On vous promet de doubler votre argent en quelques jours (crypto, trading, « groupes WhatsApp »).',
    redFlags: ['Gains garantis', 'Preuves de gains en capture d\'écran', 'Pression pour recruter d\'autres personnes'],
    whatToDo: 'Aucun placement sérieux ne garantit des gains. N\'envoyez rien.',
  },
  {
    id: 'family_emergency',
    title: 'Faux proche en détresse',
    how: 'Quelqu\'un se fait passer pour un parent ou un ami avec un « nouveau numéro » et demande de l\'argent tout de suite.',
    redFlags: ['Nouveau numéro inconnu', 'Demande d\'argent urgente', 'Refus d\'appel vocal'],
    whatToDo: 'Appelez l\'ancien numéro de la personne ou un autre proche pour confirmer avant d\'envoyer quoi que ce soit.',
  },
];
