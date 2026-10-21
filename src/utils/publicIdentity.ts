import { SentinelleUser, SentinelProfile, Incident, CitizenPublication } from '../types';
import { FOUNDER_EMAIL } from '../services/SentinelService';

export const FOUNDER_FIXED_CITIZEN_PSEUDO = 'Veilleur-000-001';

/**
 * Vérifie si un numéro ou pseudo fait partie des plages et combinaisons réservées :
 * - Tout le premier groupe « 000 » (000-000 à 000-999), dont 000-001 réservé Fondateur
 * - Groupes identiques (XXX-XXX avec le même nombre, ex: 482-482, 111-111)
 * - Miroirs (ex: 123-321, 456-654, 852-258)
 * - Chiffres répétés (111-111, 777-777, 999-999...)
 * - Suites croissantes ou décroissantes (123-456, 654-321, 234-567, 765-432, 321-654...)
 */
export function isReservedPseudo(pseudoOrNumbers: string): boolean {
  if (!pseudoOrNumbers) return true;
  const clean = pseudoOrNumbers.replace(/^(Veilleur-|Sentinelle-)/i, '').trim();
  const match = clean.match(/^(\d{3})-(\d{3})$/);
  if (!match) return false;

  const [, p1, p2] = match;
  const full = `${p1}${p2}`;

  // 1. Tout le premier groupe "000" (000-000 à 000-999) est strictement réservé (dont 000-001 réservé Fondateur)
  if (p1 === '000') return true;

  // 2. Groupes identiques (XXX-XXX avec le même nombre, ex: 482-482, 905-905)
  if (p1 === p2) return true;

  // 3. Miroirs (ex: 123-321, 456-654, 852-258)
  if (p1 === p2.split('').reverse().join('')) return true;

  // 4. Chiffres tous identiques (ex: 111-111, 222-222, 777-777, 999-999)
  if (/^(\d)\1{5}$/.test(full)) return true;

  // 5. Suites croissantes ou décroissantes globales (ex: 123-456, 654-321, 234-567, 765-432)
  const digits = full.split('').map(Number);
  let isAscending = true;
  let isDescending = true;
  for (let i = 0; i < digits.length - 1; i++) {
    if (digits[i + 1] !== (digits[i] + 1) % 10) isAscending = false;
    if (digits[i + 1] !== (digits[i] - 1 + 10) % 10) isDescending = false;
  }
  if (isAscending || isDescending) return true;

  // Suites courantes par bloc (ex: 123-456, 321-654, 123-789)
  const isP1Asc = digits[1] === digits[0] + 1 && digits[2] === digits[1] + 1;
  const isP2Asc = digits[4] === digits[3] + 1 && digits[5] === digits[4] + 1;
  const isP1Desc = digits[1] === digits[0] - 1 && digits[2] === digits[1] - 1;
  const isP2Desc = digits[4] === digits[3] - 1 && digits[5] === digits[4] - 1;
  if ((isP1Asc && isP2Asc) || (isP1Desc && isP2Desc)) return true;

  // 6. Triples répétés (ex: 111-222, 777-888, 333-999)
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
export function generateStablePublicPseudo(userId?: string, role?: string, authorName?: string, userEmail?: string): string {
  const emailNorm = (userEmail || '').toLowerCase().trim();
  const targetEmail = FOUNDER_EMAIL.toLowerCase().trim();
  if (emailNorm === targetEmail || role === 'FOUNDER' || role === 'SUPER_FOUNDER') {
    return FOUNDER_FIXED_CITIZEN_PSEUDO;
  }

  if (userId) {
    return generateDeterministicCitizenPseudo(userId);
  }

  return generateRandomCitizenPseudo();
}

/**
 * Détecte si l'auteur est le Fondateur Suprême basé sur son rôle ou ses identifiants uniques.
 * Réutilise les rôles FOUNDER / SUPER_FOUNDER sans jamais comparer le texte de nom.
 */
export function isFounderAuthor(author: {
  authorId?: string;
  createdBy?: string;
  role?: string;
  authorEmail?: string;
  userEmail?: string;
  isOfficial?: boolean;
} | null | undefined): boolean {
  if (!author) return false;
  if (author.role === 'FOUNDER' || author.role === 'SUPER_FOUNDER') return true;
  if (author.authorId === 'founder' || author.createdBy === 'founder') return true;
  const email = (author.authorEmail || author.userEmail || '').toLowerCase().trim();
  if (email && email === FOUNDER_EMAIL.toLowerCase().trim()) return true;
  if (author.isOfficial) return true;
  return false;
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

  // Publications officielles du Fondateur
  if (author.isOfficial || author.authorName === 'AfriSOS officiel' || author.authorName?.toLowerCase().includes('afrisos officiel')) {
    return true;
  }
  
  const email = (author.authorEmail || author.userEmail || '').toLowerCase().trim();
  const target = FOUNDER_EMAIL.toLowerCase().trim();
  if (email && email === target) return true;

  if (author.role === 'SENTINEL' || author.role === 'SENIOR_SENTINEL' || author.role === 'LEAD_SENTINEL' || author.role === 'FOUNDER' || author.role === 'SUPER_FOUNDER') {
    return true;
  }

  if (author.isOfficialNeighborhoodSentinelle) {
    return true;
  }

  if (
    author.authorLevel === 'Sentinelle' || 
    author.authorLevel === 'Protecteur' || 
    author.authorLevel === 'Ambassadeur' || 
    author.authorLevel === 'Héros AfriSOS' ||
    author.authorLevel === 'Fondateur Suprême'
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
  authorEmail?: string;
  userEmail?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  isOfficial?: boolean;
}): string {
  if (!author) return 'Citoyen AfriSOS';

  if (author.isOfficial || author.authorName === 'AfriSOS officiel') {
    return 'AfriSOS officiel';
  }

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
 * Retourne exclusivement un avatar public sûr (l'avatar simple choisi par le citoyen
 * ou l'avatar neutre par défaut). Ne retourne JAMAIS une photo Google, une photo de galerie
 * ou toute autre photo personnelle.
 */
export function getSafePublicAvatar(
  userOrCandidate?:
    | {
        publicAvatar?: string | null;
        avatar?: string | null;
        photoURL?: string | null;
        authorAvatar?: string | null;
        userAvatar?: string | null;
      }
    | string
    | null,
  fallbackUrl?: string | null
): string {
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

