import { auth } from '../config/firebase';
import { isSupremeFounder, FOUNDER_UID, SUPER_FOUNDER_EMAIL } from '../config/founder';

export const UNVERIFIED_EMAIL_ACTION_MESSAGE =
  'Confirme ton adresse e-mail pour utiliser cette fonction. Ouvre ta boîte Gmail (regarde aussi les spams), puis clique sur « Valider mon adresse ».';

export const UNVERIFIED_EMAIL_BANNER_MESSAGE =
  'Confirme ton adresse e-mail pour utiliser toutes les fonctions. Ouvre ta boîte Gmail (regarde aussi les spams) et clique sur « Valider mon adresse ».';

export const UNVERIFIED_EMAIL_BLOCKED_EVENT = 'afrisos:unverified-email-blocked';
export const EMAIL_VERIFIED_EVENT = 'afrisos:email-verified';

export interface EmailVerificationCandidate {
  uid?: string | null;
  id?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  isAnonymous?: boolean | null;
  isGuest?: boolean | null;
  role?: string | null;
  isFounder?: boolean | null;
  isSupremeFounder?: boolean | null;
  supremeFounder?: boolean | null;
  providerData?: Array<{ providerId?: string | null }> | null;
}

function getLocalUserSafe(): EmailVerificationCandidate | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem('afrisos_user_v1');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function cloneFirebaseUserReference<T extends Record<string, any> | null>(fbUser: T): T {
  if (!fbUser) return null as T;
  return Object.assign(Object.create(Object.getPrototypeOf(fbUser)), fbUser, {
    uid: fbUser.uid,
    email: fbUser.email,
    emailVerified: fbUser.emailVerified,
    displayName: fbUser.displayName,
    photoURL: fbUser.photoURL,
    phoneNumber: fbUser.phoneNumber,
    isAnonymous: fbUser.isAnonymous,
    providerData: Array.isArray(fbUser.providerData) ? [...fbUser.providerData] : [],
    metadata: fbUser.metadata ? { ...fbUser.metadata } : undefined,
    getIdToken: typeof fbUser.getIdToken === 'function' ? fbUser.getIdToken.bind(fbUser) : undefined,
    getIdTokenResult: typeof fbUser.getIdTokenResult === 'function' ? fbUser.getIdTokenResult.bind(fbUser) : undefined,
    reload: typeof fbUser.reload === 'function' ? fbUser.reload.bind(fbUser) : undefined
  });
}

function isFounderCandidate(candidate?: EmailVerificationCandidate | null): boolean {
  if (!candidate) return false;
  if (
    candidate.isSupremeFounder === true ||
    candidate.isFounder === true ||
    candidate.supremeFounder === true ||
    candidate.role === 'SUPER_FOUNDER' ||
    candidate.role === 'FOUNDER' ||
    candidate.uid === FOUNDER_UID ||
    candidate.id === FOUNDER_UID
  ) {
    return true;
  }
  const email = typeof candidate.email === 'string' ? candidate.email.trim().toLowerCase() : '';
  if (email && email === SUPER_FOUNDER_EMAIL.toLowerCase()) {
    return true;
  }
  return isSupremeFounder(candidate as any);
}

/**
 * Retourne true UNIQUEMENT si le compte possède une adresse e-mail non vide,
 * que emailVerified vaut explicitement false, qu'il ne s'agit pas d'un compte
 * Google/Apple déjà vérifié ni d'un invité/anonyme/téléphone sans e-mail,
 * et qu'il ne s'agit pas du fondateur.
 */
export function isUserEmailUnverified(candidate?: EmailVerificationCandidate | null): boolean {
  const fbUser = auth?.currentUser as EmailVerificationCandidate | null | undefined;
  const localUser = getLocalUserSafe();

  if (isFounderCandidate(candidate) || isFounderCandidate(fbUser) || isFounderCandidate(localUser)) {
    return false;
  }

  const target = candidate ?? fbUser;
  if (!target) {
    return false;
  }

  if (target.isAnonymous === true || target.isGuest === true) {
    return false;
  }

  const email = typeof target.email === 'string' ? target.email.trim() : '';
  if (!email) {
    return false;
  }

  // Si le candidat fourni n'a pas la propriété emailVerified définie (ex: User applicatif),
  // on consulte auth.currentUser s'il correspond au même compte.
  let emailVerified = target.emailVerified;
  if (typeof emailVerified !== 'boolean' && fbUser) {
    const fbEmail = typeof fbUser.email === 'string' ? fbUser.email.trim() : '';
    if (!fbEmail || fbEmail.toLowerCase() === email.toLowerCase()) {
      emailVerified = fbUser.emailVerified;
    }
  }

  if (emailVerified !== false) {
    return false;
  }

  const providers = target.providerData ?? fbUser?.providerData ?? [];
  if (Array.isArray(providers) && providers.length > 0) {
    const hasOnlyOAuthVerifiedProvider = providers.every(
      (p) => p?.providerId === 'google.com' || p?.providerId === 'apple.com'
    );
    if (hasOnlyOAuthVerifiedProvider && emailVerified !== false) {
      return false;
    }
  }

  return true;
}

export interface AssertEmailVerifiedOptions {
  user?: EmailVerificationCandidate | null;
  silent?: boolean;
  onBlockedMessage?: (message: string) => void;
}

function isAssertOptionsObject(val: any): val is AssertEmailVerifiedOptions {
  if (!val || typeof val !== 'object') return false;
  return 'silent' in val || 'onBlockedMessage' in val || ('user' in val && !('uid' in val) && !('email' in val));
}

/**
 * Contrôle central réutilisable avant chaque action d'écriture bloquée.
 * Retourne true si l'action est autorisée, false si elle est bloquée (e-mail non vérifié).
 */
export function assertEmailVerifiedForAction(
  optionsOrUser?: AssertEmailVerifiedOptions | EmailVerificationCandidate | null
): boolean {
  const options: AssertEmailVerifiedOptions = isAssertOptionsObject(optionsOrUser)
    ? optionsOrUser
    : { user: optionsOrUser as EmailVerificationCandidate | null | undefined };

  if (!isUserEmailUnverified(options.user)) {
    return true;
  }

  if (options.onBlockedMessage) {
    options.onBlockedMessage(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }

  if (!options.silent && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(UNVERIFIED_EMAIL_BLOCKED_EVENT, {
        detail: { message: UNVERIFIED_EMAIL_ACTION_MESSAGE },
      })
    );
  }

  return false;
}

