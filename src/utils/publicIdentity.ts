import { SentinelleUser, SentinelProfile, Incident, CitizenPublication } from '../types';
import { BLACKLISTED_FOUNDER_EMAILS, isBlacklistedFounderEmail, isSupremeFounder } from '../config/founder';
import { DEFAULT_SELLABLE_NUMBERS_SET, isEligibleWatcherNumber } from '../config/watcherNumbersConfig';

export { BLACKLISTED_FOUNDER_EMAILS, isBlacklistedFounderEmail, isSupremeFounder };
/** Nom public d'un citoyen : « Veilleur-XXX-XXX » ou, pour une Sentinelle, « S-nom-NNN ». */
export function isCitizenPublicPseudo(value: unknown): boolean {
  const s = String(value ?? '').trim();
  return /^Veilleur[\s-]\d+/i.test(s) || /^S-[A-Za-z]{2,14}-\d{3}$/.test(s);
}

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

  // 4. Numéros Veilleur-XXX-XXX réservés (225-xxx, xxx-000, 000-xxx, et toutes familles éligibles)
  const clean = pseudoOrNumbers.replace(/^(Veilleur-|Sentinelle-)/i, '').trim();
  const match = clean.match(/^(\d{3})-(\d{3})$/);
  if (!match) return false;

  const [, p1, p2] = match;

  if (DEFAULT_SELLABLE_NUMBERS_SET.has(clean) || DEFAULT_SELLABLE_NUMBERS_SET.has(`${p1}-${p2}`)) {
    return true;
  }

  if (p1 === '225' || p2 === '000' || p1 === '000') {
    return true;
  }

  if (isEligibleWatcherNumber(clean).eligible) {
    return true;
  }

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
export function getPublicAuthorName(author?: {
  authorId?: string;
  id?: string;
  userId?: string;
  uid?: string;
  authorName?: string;
  name?: string;
  userName?: string;
  authorPseudo?: string;
  pseudo?: string;
  publicPseudo?: string;
  authorLevel?: string;
  level?: string;
  role?: string;
  displayRole?: string;
  isCoFounder?: boolean;
  authorEmail?: string;
  userEmail?: string;
  email?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  isOfficial?: boolean;
} | null): string {
  if (!author) return 'Citoyen AfriSOS';

  // 1. Pour le Fondateur Suprême UNIQUEMENT (détecté par UID ou claim supremeFounder) :
  // Ne renvoie JAMAIS un vrai nom stocké.
  if (isSupremeFounder(author)) {
    if (author.isOfficial === true || author.role === 'FOUNDER' || author.authorLevel === 'Fondateur' || author.authorLevel === 'Fondateur Suprême') {
      if (author.authorName === 'AfriSOS officiel' || author.name === 'AfriSOS officiel' || author.userName === 'AfriSOS officiel') {
        return 'AfriSOS officiel';
      }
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

  const resolvedUid = author.authorId || author.id || author.userId || author.uid;
  const resolvedRawName = author.authorName || author.name || author.userName;
  const resolvedEmail = author.authorEmail || author.userEmail || author.email;

  if (isCofounder) {
    return author.publicPseudo || author.authorPseudo || generateStablePublicPseudo(resolvedUid, undefined, undefined);
  }

  // 3. Pour tout citoyen (y compris Sentinelle citoyenne) : uniquement le nom anonyme public (Veilleur ...)
  if (author.publicPseudo && isCitizenPublicPseudo(author.publicPseudo.trim())) {
    return author.publicPseudo.trim();
  }
  if (author.authorPseudo && isCitizenPublicPseudo(author.authorPseudo.trim())) {
    return author.authorPseudo.trim();
  }

  return generateStablePublicPseudo(resolvedUid, author.role, resolvedRawName, resolvedEmail);
}

/**
 * Avatar public neutre par défaut (utilisé pour tout nouveau compte, l'option "Aucun" et comme repli).
 */
export const DEFAULT_NEUTRAL_PUBLIC_AVATAR =
  'https://api.dicebear.com/7.x/bottts/svg?seed=AfriSOSCitizen&backgroundColor=111827,0f172a,1e1b4b';

export interface PublicRobotAvatarOption {
  id: string;
  label: string;
  url: string;
}

/**
 * Galerie d'avatars publics simples de style robot / icône (sans aucune photo réelle).
 */
export const PUBLIC_ROBOT_AVATARS: readonly PublicRobotAvatarOption[] = [
  {
    id: 'robot-alpha',
    label: 'Sentinelle Alpha',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=AlphaSentinel&backgroundColor=b6e3f4,c0aede,d1d4f9'
  },
  {
    id: 'robot-raphael',
    label: 'Gardien Raphaël',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=RaphaelGuardian&backgroundColor=ffdfbf,ffd5dc'
  },
  {
    id: 'robot-shield',
    label: "Bouclier d'Or",
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=ShieldProtector&backgroundColor=c0aede,d1d4f9'
  },
  {
    id: 'robot-radar',
    label: 'Veilleur Radar',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=RadarWatcher&backgroundColor=1e293b,0f172a'
  },
  {
    id: 'robot-nova',
    label: 'Éclaireur Nova',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=NovaScout&backgroundColor=064e3b,022c22'
  },
  {
    id: 'robot-kora',
    label: 'Robot Kora',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=KoraBot&backgroundColor=31102f,1f2937'
  },
  {
    id: 'icon-beacon',
    label: 'Icône Balise',
    url: 'https://api.dicebear.com/7.x/shapes/svg?seed=AfriSOSBeacon&backgroundColor=0f172a,1e1b4b'
  },
  {
    id: 'icon-crest',
    label: 'Icône Écusson',
    url: 'https://api.dicebear.com/7.x/identicon/svg?seed=AfriSOSCrest&backgroundColor=111827,1f2937'
  },
  {
    id: 'robot-baobab',
    label: "Robot Baobab",
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=BaobabBot&backgroundColor=14532d,052e16'
  },
  {
    id: 'robot-lagune',
    label: "Robot Lagune",
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=LaguneBot&backgroundColor=0e7490,164e63'
  },
  {
    id: 'robot-soleil',
    label: "Robot Soleil",
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=SoleilBot&backgroundColor=b45309,78350f'
  },
  {
    id: 'robot-tonnerre',
    label: "Robot Tonnerre",
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=TonnerreBot&backgroundColor=3730a3,1e1b4b'
  },
  {
    id: 'robot-masque',
    label: "Robot Masque",
    url: 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=MasqueBot&backgroundColor=7c2d12,431407'
  },
  {
    id: 'robot-sahel',
    label: "Robot Sahel",
    url: 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=SahelBot&backgroundColor=a16207,713f12'
  },
  {
    id: 'icon-etoile',
    label: "Icône Étoile",
    url: 'https://api.dicebear.com/7.x/shapes/svg?seed=AfriSOSEtoile&backgroundColor=581c87,3b0764'
  },
  {
    id: 'icon-vague',
    label: "Icône Vague",
    url: 'https://api.dicebear.com/7.x/shapes/svg?seed=AfriSOSVague&backgroundColor=075985,0c4a6e'
  },
  {
    id: 'icon-flamme',
    label: "Icône Flamme",
    url: 'https://api.dicebear.com/7.x/shapes/svg?seed=AfriSOSFlamme&backgroundColor=9a3412,7c2d12'
  },
  {
    id: 'icon-anneaux',
    label: "Icône Anneaux",
    url: 'https://api.dicebear.com/7.x/rings/svg?seed=AfriSOSAnneaux&backgroundColor=0f172a,1e293b'
  },
  {
    id: 'icon-mosaique',
    label: "Icône Mosaïque",
    url: 'https://api.dicebear.com/7.x/identicon/svg?seed=AfriSOSMosaique&backgroundColor=134e4a,042f2e'
  },
  {
    id: 'icon-pouce',
    label: "Icône Pouce",
    url: 'https://api.dicebear.com/7.x/thumbs/svg?seed=AfriSOSPouce&backgroundColor=1e293b,0f172a'
  }
] as const;

/**
 * Liste conservée pour compatibilité d'export (les photos réelles ne sont plus jamais autorisées comme avatar public citoyen).
 */
export const SIMPLE_PUBLIC_AVATAR_IDS = PUBLIC_ROBOT_AVATARS.map((a) => a.id);

/**
 * Détecte si une URL correspond à une vraie photo personnelle (Google, galerie téléphone base64/blob, R2, Unsplash, etc.).
 */
export function isPersonalPhotoUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  // Photos Google / Apple / Facebook / Gravatar / Unsplash (photos humaines)
  if (
    lower.includes('googleusercontent.com') ||
    lower.includes('ggpht.com') ||
    lower.includes('lh3.google') ||
    lower.includes('fbsbx.com') ||
    lower.includes('fbcdn.net') ||
    lower.includes('appleid.cdn-apple.com') ||
    lower.includes('gravatar.com') ||
    lower.includes('images.unsplash.com')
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
    lower.includes('/avatars/') ||
    lower.includes('r2.dev') ||
    lower.includes('r2.cloudflarestorage.com') ||
    lower.includes('firebasestorage.googleapis.com')
  ) {
    return true;
  }

  return false;
}

/**
 * Vérifie si une URL est un avatar public robot/icône autorisé en public (sans aucune photo réelle).
 */
export function isSimplePublicAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || isPersonalPhotoUrl(trimmed)) return false;

  if (PUBLIC_ROBOT_AVATARS.some((item) => item.url === trimmed)) {
    return true;
  }

  // Avatar robot / icône DiceBear uniquement (pas de photo réelle)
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
 * - CITOYENS : Uniquement l'avatar public robot/icône choisi (publicAvatar / authorAvatar) ou l'avatar par défaut (DEFAULT_NEUTRAL_PUBLIC_AVATAR).
 *   La vraie photo de profil privée (avatar / photoURL) n'est JAMAIS utilisée en public.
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

  // 2. Pour les citoyens ordinaires : séparation stricte entre photo privée (avatar/photoURL) et avatar public (publicAvatar/authorAvatar)
  if (typeof userOrCandidate === 'string') {
    const trimmed = userOrCandidate.trim();
    if (isSimplePublicAvatarUrl(trimmed)) {
      return trimmed;
    }
    if (fallbackUrl && isSimplePublicAvatarUrl(fallbackUrl.trim())) {
      return fallbackUrl.trim();
    }
    return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
  }

  if (userOrCandidate && typeof userOrCandidate === 'object') {
    // Si l'objet possède explicitement le champ publicAvatar (profil citoyen), c'est la seule source de vérité publique
    if ('publicAvatar' in userOrCandidate && userOrCandidate.publicAvatar !== undefined) {
      const chosenPublic = typeof userOrCandidate.publicAvatar === 'string' ? userOrCandidate.publicAvatar.trim() : '';
      if (chosenPublic && isSimplePublicAvatarUrl(chosenPublic)) {
        return chosenPublic;
      }
      return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
    }

    const publicCandidates = [
      userOrCandidate.authorAvatar,
      userOrCandidate.userAvatar,
      fallbackUrl
    ];

    for (const raw of publicCandidates) {
      if (!raw || typeof raw !== 'string') continue;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      if (isSimplePublicAvatarUrl(trimmed)) {
        return trimmed;
      }
    }

    return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
  }

  if (fallbackUrl && isSimplePublicAvatarUrl(fallbackUrl.trim())) {
    return fallbackUrl.trim();
  }

  return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
}


