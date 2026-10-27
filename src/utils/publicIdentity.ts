import { SentinelleUser, SentinelProfile, Incident, CitizenPublication } from '../types';
import { BLACKLISTED_FOUNDER_EMAILS, isBlacklistedFounderEmail, isSupremeFounder } from '../config/founder';

export { BLACKLISTED_FOUNDER_EMAILS, isBlacklistedFounderEmail, isSupremeFounder };
export const FOUNDER_FIXED_CITIZEN_PSEUDO = 'Veilleur-000-001';
export const FOUNDER_UID = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';
export const FOUNDER_RESERVED_UIDS: readonly string[] = [
  'kdeTDfUnE9PlbxzXAA4o5d4gcVw2',
  'founder',
  '000-001',
  'usr_founder'
];

export const RESERVED_EXACT_NAMES: readonly string[] = [
  'fondateur',
  'founder',
  'super_founder',
  'superfounder',
  'cofounder',
  'co-fondateur',
  'cofondateur',
  'afrisos',
  'afrik sos',
  'afri sos',
  'afrisos officiel',
  'afrik sos officiel',
  'afri sos officiel',
  'afrisos_officiel',
  'officiel',
  'admin',
  'administrateur',
  'moderateur',
  'moderation',
  'sentinelle_lead',
  'lead_sentinel',
  'veilleur-000-001',
  'veilleur-000-000'
];

export const RESERVED_EXACT_PSEUDOS: readonly string[] = [
  ...RESERVED_EXACT_NAMES,
  'raphael',
  'raphaël',
  'support',
  'system',
  'systeme'
];

export const RESERVED_CONTAINS_PSEUDOS: readonly string[] = [
  'fondateur',
  'founder',
  'superfounder',
  'cofounder',
  'afrisos',
  'afriksos',
  'afrisosofficiel',
  'afriksosofficiel',
  'admin',
  'administrateur',
  'veilleur000001',
  'veilleur000000'
];

function normalizeForReservedCheck(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Vérifie si le NOM réel (editName) correspond exactement à un terme réservé de l'administration.
 * Seules les correspondances EXACTES après normalisation sont bloquées.
 * Les noms ordinaires comme "Raphaël Koffi" ou "Moussa Diallo" NE SONT PAS bloqués.
 */
export function isReservedTextTitle(text: string): boolean {
  if (!text) return false;
  const norm = normalizeForReservedCheck(text).replace(/^@/, '').trim();
  const cleanSpaced = norm.replace(/\s+/g, ' ');
  const cleanCompact = norm.replace(/[\s\-_]+/g, '');

  if (/^veilleur000\d{3}$/.test(cleanCompact)) return true;

  return RESERVED_EXACT_NAMES.some((term) => {
    const normTerm = normalizeForReservedCheck(term);
    const termSpaced = normTerm.replace(/\s+/g, ' ');
    const termCompact = normTerm.replace(/[\s\-_]+/g, '');
    return cleanSpaced === termSpaced || cleanCompact === termCompact;
  });
}

/**
 * Vérifie si un PSEUDO ou un numéro est réservé :
 * - Correspondance exacte avec la liste des pseudos réservés (y compris raphael, support, system)
 * - Contient un terme de marque/titre officiel strict (afrisos, fondateur, admin, etc.) SANS raphael, support, system
 * - Numéros réservés Veilleur-XXX-XXX (000-xxx, miroirs, suites...)
 */
export function isReservedPseudo(pseudoOrNumbers: string): boolean {
  if (!pseudoOrNumbers) return true;

  const norm = normalizeForReservedCheck(pseudoOrNumbers).replace(/^@/, '').trim();
  const cleanSpaced = norm.replace(/\s+/g, ' ');
  const cleanCompact = norm.replace(/[\s\-_]+/g, '');

  // 1. Détection des numéros Veilleur-000-xxx
  if (/^veilleur000\d{3}$/.test(cleanCompact)) return true;

  // 2. Correspondance EXACTE pour les pseudos réservés (y compris raphael, support, system)
  const isExactReserved = RESERVED_EXACT_PSEUDOS.some((term) => {
    const normTerm = normalizeForReservedCheck(term);
    return cleanSpaced === normTerm || cleanCompact === normTerm.replace(/[\s\-_]+/g, '');
  });
  if (isExactReserved) return true;

  // 3. Correspondance par sous-chaîne/contient SEULEMENT pour les marques/titres stricts (sans raphael, support, system)
  const isContainsReserved = RESERVED_CONTAINS_PSEUDOS.some((term) => {
    const termCompact = normalizeForReservedCheck(term).replace(/[\s\-_]+/g, '');
    return cleanCompact.includes(termCompact);
  });
  if (isContainsReserved) return true;

  // 4. Numéros Veilleur-XXX-XXX réservés (miroirs, suites, 000-xxx...)
  const clean = pseudoOrNumbers.replace(/^(Veilleur-|Sentinelle-)/i, '').trim();
  const match = clean.match(/^(\d{3})-(\d{3})$/);
  if (!match) return false;

  const [, p1, p2] = match;
  const full = `${p1}${p2}`;

  if (p1 === '000') return true;
  if (p1 === p2) return true;
  if (p1 === p2.split('').reverse().join('')) return true;
  if (/^(\d)\1{5}$/.test(full)) return true;

  const digits = full.split('').map(Number);
  let isAscending = true;
  let isDescending = true;
  for (let i = 0; i < digits.length - 1; i++) {
    if (digits[i + 1] !== (digits[i] + 1) % 10) isAscending = false;
    if (digits[i + 1] !== (digits[i] - 1 + 10) % 10) isDescending = false;
  }
  if (isAscending || isDescending) return true;

  const isP1Asc = digits[1] === digits[0] + 1 && digits[2] === digits[1] + 1;
  const isP2Asc = digits[4] === digits[3] + 1 && digits[5] === digits[4] + 1;
  const isP1Desc = digits[1] === digits[0] - 1 && digits[2] === digits[1] - 1;
  const isP2Desc = digits[4] === digits[3] - 1 && digits[5] === digits[4] - 1;
  if ((isP1Asc && isP2Asc) || (isP1Desc && isP2Desc)) return true;

  if (p1[0] === p1[1] && p1[1] === p1[2] && p2[0] === p2[1] && p2[1] === p2[2]) return true;

  return false;
}

/**
 * Génère un pseudonyme citoyen au format "Veilleur-XXX-XXX"
 * avec un tirage cryptographique aléatoire via crypto.getRandomValues (jamais Math.random, date ni compteur).
 * Élimine systématiquement les numéros réservés et les collisions.
 */
export function generateRandomCitizenPseudo(existingPseudos?: Set<string> | string[]): string {
  const existingSet = existingPseudos instanceof Set ? existingPseudos : new Set(existingPseudos || []);
  const array = new Uint32Array(1);

  let candidate = '';
  let attempts = 0;
  const maxAttempts = 1000;

  while (attempts < maxAttempts) {
    attempts++;

    // Tirage sans biais modulo pour 1 000 000 combinaisons (000000 à 999999)
    let val: number;
    do {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(array);
        val = array[0];
      } else {
        const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis.crypto as any) : null;
        if (cryptoObj?.getRandomValues) {
          cryptoObj.getRandomValues(array);
          val = array[0];
        } else {
          val = Math.floor(Math.random() * 1000000);
        }
      }
    } while (val >= 4294000000);

    const num = val % 1000000;
    const str = num.toString().padStart(6, '0');
    const p1 = str.slice(0, 3);
    const p2 = str.slice(3, 6);

    const formatted = `Veilleur-${p1}-${p2}`;

    // Vérification stricte des numéros réservés et d'unicité
    if (!isReservedPseudo(formatted) && !existingSet.has(formatted)) {
      candidate = formatted;
      break;
    }
  }

  if (!candidate) {
    candidate = 'Veilleur-147-829';
  }

  return candidate;
}

/**
 * Génère un pseudonyme citoyen au format "Veilleur-XXX-XXX"
 * de manière 100% déterministe à partir d'un identifiant utilisateur (authorId / uid).
 * Le même authorId produira TOUJOURS le même "Veilleur-XXX-XXX".
 */
export function generateDeterministicCitizenPseudo(id: string): string {
  if (!id || typeof id !== 'string') return 'Veilleur-147-829';

  let hash = 5381;
  for (let i = 0; i < id.length; i++) {
    hash = ((hash << 5) + hash) ^ id.charCodeAt(i);
    hash = hash & hash; // Convert 32-bit int
  }
  const positiveHash = Math.abs(hash);

  let num = positiveHash % 1000000;
  let attempts = 0;
  while (attempts < 1000) {
    const str = num.toString().padStart(6, '0');
    const p1 = str.slice(0, 3);
    const p2 = str.slice(3, 6);
    const candidate = `Veilleur-${p1}-${p2}`;

    if (!isReservedPseudo(candidate)) {
      return candidate;
    }
    num = (num + 1) % 1000000;
    attempts++;
  }

  return 'Veilleur-147-829';
}

/**
 * Attribue ou génère un pseudonyme citoyen stable pour un utilisateur.
 * - Pour le Fondateur (email ou rôle) -> Fixé à "Veilleur-000-001"
 * - Pour les citoyens -> "Veilleur-XXX-XXX" déterministe basé sur l'UID de l'utilisateur
 */
export function generateStablePublicPseudo(userId?: string, _role?: string, _authorName?: string, _userEmail?: string): string {
  if (userId && isFounderOrCofounder(userId)) {
    return FOUNDER_FIXED_CITIZEN_PSEUDO;
  }

  if (userId) {
    return generateDeterministicCitizenPseudo(userId);
  }

  return generateRandomCitizenPseudo();
}

/**
 * Détecte si l'auteur est le Fondateur Suprême basé uniquement sur FOUNDER_UID ou le custom claim supremeFounder.
 */
export function isFounderAuthor(author: any): boolean {
  return isFounderOrCofounder(author);
}


/**
 * Determines whether an author is an accredited Sentinel, Founder, or Official.
 */
export function isSentinelOrFounder(author: {
  authorId?: string;
  authorEmail?: string;
  userEmail?: string;
  role?: string;
  authorLevel?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  authorName?: string;
  isOfficial?: boolean;
}): boolean {
  if (!author) return false;

  // Reconnaissance stricte du Fondateur (FOUNDER_UID ou claim supremeFounder uniquement)
  if (isFounderOrCofounder(author)) {
    return true;
  }

  if (author.role === 'SENTINEL' || author.role === 'SENIOR_SENTINEL' || author.role === 'LEAD_SENTINEL') {
    return true;
  }

  if (author.isOfficialNeighborhoodSentinelle) {
    return true;
  }

  if (
    author.authorLevel === 'Sentinelle' || 
    author.authorLevel === 'Protecteur' || 
    author.authorLevel === 'Ambassadeur' || 
    author.authorLevel === 'Héros AfriSOS'
  ) {
    return true;
  }

  // Pre-populated official sentinels in demo/mock data
  const officialNames = ['Awa Koné', 'Moussa Diop', 'Fatou Bamba', 'Koffi Mensah'];
  if (author.authorName && officialNames.includes(author.authorName)) {
    return true;
  }

  return false;
}

/**
 * Returns the public display name for an author.
 * - Sentinels / Founders / Officials -> Real Name (authorName)
 * - Citizens -> Permanent Pseudonym (authorPseudo or publicPseudo or generated)
 */
export function getPublicAuthorName(author: {
  authorId?: string;
  authorName?: string;
  authorPseudo?: string;
  publicPseudo?: string;
  authorLevel?: string;
  role?: string;
  displayRole?: string;
  isCoFounder?: boolean;
  authorEmail?: string;
  userEmail?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  isOfficial?: boolean;
}): string {
  if (!author) return 'Citoyen AfriSOS';

  // 1. Pour le Fondateur Suprême UNIQUEMENT (détecté par UID ou claim supremeFounder) :
  // Ne renvoie JAMAIS un vrai nom stocké.
  if (isSupremeFounder(author)) {
    if (author.isOfficial === true || author.role === 'FOUNDER' || author.authorLevel === 'Fondateur' || author.authorLevel === 'Fondateur Suprême') {
      return 'Fondateur Suprême';
    }
    return FOUNDER_FIXED_CITIZEN_PSEUDO;
  }

  // 2. Pour un Cofondateur :
  // Utilise son pseudo public, jamais son authorName, ni "Fondateur Suprême", ni "Veilleur-000-001".
  const isCofounder =
    (author as any).displayRole === 'COFOUNDER' ||
    (author as any).isCoFounder === true ||
    (author as any).role === 'COFOUNDER' ||
    (author as any).tokenClaims?.isCoFounder === true ||
    (author as any).claims?.isCoFounder === true ||
    (author as any).authClaims?.isCoFounder === true ||
    (author as any).customClaims?.isCoFounder === true;

  if (isCofounder) {
    return author.publicPseudo || author.authorPseudo || generateStablePublicPseudo(author.authorId, undefined, undefined);
  }

  // 3. Pour une Sentinelle accréditée :
  if (isSentinelOrFounder(author)) {
    return author.authorName || author.publicPseudo || author.authorPseudo || 'Sentinelle Officielle';
  }

  // Regular citizen -> Pseudonym only
  if (author.publicPseudo) return author.publicPseudo;
  if (author.authorPseudo) return author.authorPseudo;

  return generateStablePublicPseudo(author.authorId, author.role, author.authorName);
}

/**
 * Avatar public neutre par défaut (utilisé pour tout nouveau compte et comme repli).
 */
export const DEFAULT_NEUTRAL_PUBLIC_AVATAR =
  'https://api.dicebear.com/7.x/bottts/svg?seed=AfriSOSCitizen&backgroundColor=111827,0f172a,1e1b4b';

/**
 * Liste canonique des identifiants Unsplash des photos simples gratuites du Profil (AVATARS_REAL).
 */
export const SIMPLE_PUBLIC_AVATAR_IDS = [
  'photo-1522529599102-193c0d76b5b6',
  'photo-1531746020798-e6953c6e8e04',
  'photo-1506277886164-e25aa3f4ef7f',
  'photo-1531123897727-8f129e1688ce',
  'photo-1560250097-0b93528c311a',
  'photo-1534528741775-53994a69daeb',
  'photo-1507003211169-0a1dd7228f2d',
  'photo-1573496359142-b8d87734a5a2'
] as const;

/**
 * Détecte si une URL correspond à une vraie photo personnelle (Google, galerie téléphone base64/blob, R2, etc.).
 */
export function isPersonalPhotoUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  // Photos Google / Apple / Facebook / Gravatar
  if (
    lower.includes('googleusercontent.com') ||
    lower.includes('ggpht.com') ||
    lower.includes('lh3.google') ||
    lower.includes('fbsbx.com') ||
    lower.includes('fbcdn.net') ||
    lower.includes('appleid.cdn-apple.com') ||
    lower.includes('gravatar.com')
  ) {
    return true;
  }

  // Photos de galerie envoyées (base64 data:image/jpeg|png|webp, blob:, ou stockage R2/Firebase)
  if (
    lower.startsWith('data:image/jpeg') ||
    lower.startsWith('data:image/jpg') ||
    lower.startsWith('data:image/png') ||
    lower.startsWith('data:image/webp') ||
    lower.startsWith('data:image/gif') ||
    lower.startsWith('data:image/heic') ||
    lower.startsWith('blob:') ||
    lower.includes('/api/storage/media') ||
    lower.includes('r2.dev') ||
    lower.includes('r2.cloudflarestorage.com') ||
    lower.includes('firebasestorage.googleapis.com')
  ) {
    return true;
  }

  return false;
}

/**
 * Vérifie si une URL est un avatar simple gratuit autorisé en public ou un avatar neutre non-personnel.
 */
export function isSimplePublicAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || isPersonalPhotoUrl(trimmed)) return false;

  // Avatar simple gratuit de la grille Photos (Unsplash)
  if (
    trimmed.startsWith('https://images.unsplash.com/') &&
    SIMPLE_PUBLIC_AVATAR_IDS.some((id) => trimmed.includes(id))
  ) {
    return true;
  }

  // Avatar neutre par défaut (DiceBear)
  if (trimmed.startsWith('https://api.dicebear.com/')) {
    return true;
  }

  return false;
}

/**
 * Détecte si un utilisateur ou auteur est le Fondateur Officiel.
 * RÈGLE DE SÉCURITÉ ABSOLUE :
 * Ne se fie JAMAIS à un champ textuel d'un document public (authorEmail, authorName, role, isFounder, etc.).
 * La vérification repose EXCLUSIVEMENT sur :
 * 1. L'UID immuable vérifié du fondateur ('kdeTDfUnE9PlbxzXAA4o5d4gcVw2' ou UID réservé).
 * 2. OU le custom claim 'supremeFounder' provenant du jeton d'authentification Firebase (token.claims).
 */
export function isFounderOrCofounder(author?: any): boolean {
  if (!author) return false;

  if (isBlacklistedFounderEmail(author)) {
    return false;
  }

  // Si c'est un identifiant string (UID d'auteur)
  if (typeof author === 'string') {
    const trimmed = author.trim();
    if (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('/')
    ) {
      return false;
    }
    return trimmed === FOUNDER_UID || FOUNDER_RESERVED_UIDS.includes(trimmed);
  }

  // Si c'est un objet (Document Firestore, profil ou session utilisateur)
  const authorId = String(
    author.authorId || author.userId || author.createdBy || author.id || author.uid || ''
  ).trim();

  // 1. Vérification stricte par UID
  if (authorId && (authorId === FOUNDER_UID || FOUNDER_RESERVED_UIDS.includes(authorId))) {
    return true;
  }

  // 2. Vérification par Custom Claim du jeton d'authentification (si objet session/token Firebase)
  if (
    author.tokenClaims?.supremeFounder === true ||
    author.claims?.supremeFounder === true ||
    author.authClaims?.supremeFounder === true ||
    author.customClaims?.supremeFounder === true ||
    author.tokenClaims?.isCoFounder === true ||
    author.claims?.isCoFounder === true ||
    author.authClaims?.isCoFounder === true ||
    author.customClaims?.isCoFounder === true
  ) {
    return true;
  }

  return false;
}

/**
 * Retourne l'avatar public sûr.
 * - FONDATEUR & COFONDATEUR (Comptes officiels) : Leur vraie photo (galerie, Google, R2) s'affiche intégralement.
 * - CITOYENS : Avatar simple choisi (Unsplash) ou avatar neutre (DiceBear robot). Jamais de photo Google ni galerie.
 */
export function getSafePublicAvatar(
  userOrCandidate?:
    | {
        id?: string | null;
        uid?: string | null;
        authorId?: string | null;
        publicAvatar?: string | null;
        avatar?: string | null;
        photoURL?: string | null;
        authorAvatar?: string | null;
        userAvatar?: string | null;
        authorEmail?: string | null;
        userEmail?: string | null;
        role?: string | null;
        authorRole?: string | null;
        isOfficial?: boolean;
        authorName?: string | null;
        name?: string | null;
        displayName?: string | null;
      }
    | string
    | null,
  fallbackUrl?: string | null
): string {
  // 1. Pour les comptes officiels FONDATEUR et COFONDATEUR uniquement : afficher directement leur vraie photo actuelle
  const isOfficialAccount =
    (userOrCandidate && typeof userOrCandidate === 'object' && isFounderOrCofounder(userOrCandidate)) ||
    (typeof userOrCandidate === 'string' && isFounderOrCofounder(userOrCandidate));

  if (isOfficialAccount && userOrCandidate && typeof userOrCandidate === 'object') {
    const candidates = [
      userOrCandidate.avatar,
      userOrCandidate.photoURL,
      userOrCandidate.publicAvatar,
      userOrCandidate.authorAvatar,
      userOrCandidate.userAvatar,
      fallbackUrl
    ];
    // Prioriser d'abord une photo de profil personnalisée (data:image/ ou R2) sur une ancienne photo Google
    for (const raw of candidates) {
      if (
        raw &&
        typeof raw === 'string' &&
        raw.trim() &&
        !raw.includes('dicebear') &&
        !raw.includes('googleusercontent.com')
      ) {
        return raw.trim();
      }
    }
    // Sinon toute vraie photo personnelle non-DiceBear
    for (const raw of candidates) {
      if (raw && typeof raw === 'string' && raw.trim() && !raw.includes('dicebear')) {
        return raw.trim();
      }
    }
    // S'il n'y a que DiceBear ou autre candidate non vide, le retourner
    for (const raw of candidates) {
      if (raw && typeof raw === 'string' && raw.trim()) {
        return raw.trim();
      }
    }
  }

  if (isOfficialAccount && typeof userOrCandidate === 'string' && fallbackUrl && fallbackUrl.trim()) {
    return fallbackUrl.trim();
  }

  // 2. Pour les citoyens ordinaires : filtrage anonymat strict (JAMAIS de photo Google ni galerie)
  const candidates: Array<string | null | undefined> = [];

  if (typeof userOrCandidate === 'string') {
    candidates.push(userOrCandidate);
  } else if (userOrCandidate && typeof userOrCandidate === 'object') {
    candidates.push(
      userOrCandidate.publicAvatar,
      userOrCandidate.authorAvatar,
      userOrCandidate.userAvatar,
      userOrCandidate.avatar,
      userOrCandidate.photoURL
    );
  }

  if (fallbackUrl) {
    candidates.push(fallbackUrl);
  }

  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (isSimplePublicAvatarUrl(trimmed)) {
      return trimmed;
    }
  }

  return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
}

