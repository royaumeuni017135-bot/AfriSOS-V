import { useState, useEffect } from 'react';
import { onIdTokenChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from './firebase';
import { hashEmailForCompare } from './founderEmailHash';

/**
 * Source unique de vérité pour le Fondateur Suprême basée exclusivement sur le custom claim Firebase `supremeFounder`.
 * Aucune adresse e-mail n'est stockée ni comparée dans le code.
 */
// Aucune adresse e-mail en clair ici : le code est lisible dans le navigateur de n'importe qui.
// Les adresses sont remplacées par des empreintes (voir founderEmailHash.ts).
export const FOUNDER_EMAIL = '';
export const SUPER_FOUNDER_EMAIL = FOUNDER_EMAIL;
export const FOUNDER_UID = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';
export const SUPREME_FOUNDER_EMAILS: readonly string[] = [];
export const BLACKLISTED_FOUNDER_EMAILS: readonly string[] = [];

const FOUNDER_EMAIL_HASHES: readonly string[] = ['1o0jdsvy1k'];
const BLACKLISTED_EMAIL_HASHES: readonly string[] = ['1eifts9x7qo'];

/** Vrai si l'adresse est celle du Fondateur (comparaison par empreinte). */
export function isFounderEmailHash(email?: unknown): boolean {
  const h = hashEmailForCompare(email);
  return !!h && FOUNDER_EMAIL_HASHES.includes(h);
}

export function isBlacklistedFounderEmail(subject?: any): boolean {
  if (!subject) return false;
  const rawEmail = typeof subject === 'string'
    ? subject
    : (subject.email || subject.authorEmail || subject.userEmail || '');
  if (!rawEmail || typeof rawEmail !== 'string') return false;
  const h = hashEmailForCompare(rawEmail);
  return !!h && BLACKLISTED_EMAIL_HASHES.includes(h);
}

let cachedSupremeFounderClaim = false;
let cachedClaimUid: string | null = null;
const claimListeners = new Set<(isSupreme: boolean) => void>();

function notifyClaimListeners(val: boolean) {
  cachedSupremeFounderClaim = val;
  claimListeners.forEach((listener) => {
    try {
      listener(val);
    } catch {
      // ignore listener error
    }
  });
}

async function evaluateUserClaim(user: FirebaseUser | null, forceRefresh = false): Promise<boolean> {
  if (!user) {
    cachedClaimUid = null;
    notifyClaimListeners(false);
    return false;
  }

  if (isBlacklistedFounderEmail(user.email)) {
    cachedClaimUid = user.uid;
    notifyClaimListeners(false);
    return false;
  }

  try {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    const hasClaim = tokenResult?.claims?.supremeFounder === true;
    const isUidMatch = user.uid === FOUNDER_UID;
    
    // Règle demandée : UID kdeTDfUnE9PlbxzXAA4o5d4gcVw2 OU claim supremeFounder vrai.
    const isSupreme = isUidMatch || hasClaim;
    
    cachedClaimUid = user.uid;
    notifyClaimListeners(isSupreme);
    return isSupreme;
  } catch {
    const isUidMatch = user.uid === FOUNDER_UID;
    notifyClaimListeners(isUidMatch);
    return isUidMatch;
  }
}

if (typeof window !== 'undefined' && auth) {
  try {
    onIdTokenChanged(auth, (user) => {
      evaluateUserClaim(user, false);
    });
  } catch {
    // Ignore when auth is a lightweight test stub without Firebase Auth internals
  }
}

/**
 * Force le rafraîchissement du jeton Firebase ID afin de récupérer immédiatement le custom claim `supremeFounder`.
 */
export async function refreshSupremeFounderClaim(): Promise<boolean> {
  if (!auth?.currentUser) {
    notifyClaimListeners(false);
    return false;
  }
  return evaluateUserClaim(auth.currentUser, true);
}

/**
 * Vérifie synchrone/asynchrone si l'utilisateur courant est le Fondateur Suprême (identité vérifiée par le serveur).
 */
export function isSupremeFounder(subject?: any): boolean {
  const currentUser = auth?.currentUser;

  if (isBlacklistedFounderEmail(subject)) {
    return false;
  }

  // If a string is passed (e.g., an UID or accidentally an email/name),
  // ONLY match if the string is strictly FOUNDER_UID. Never match by email or name.
  if (typeof subject === 'string') {
    const clean = subject.trim();
    if (!clean) return false;
    return clean === FOUNDER_UID;
  }

  // 1. Check if the subject is a Firebase User or user object with UID / verified claims
  if (subject && typeof subject === 'object') {
    const uid = String(subject.uid || subject.id || subject.authorId || subject.userId || subject.createdBy || '').trim();
    if (uid === FOUNDER_UID) return true;

    // Check for the verified custom claim supremeFounder
    if (subject.claims?.supremeFounder === true) return true;

    // If it's the current authenticated user, also check the reactive token claim cache
    if (currentUser && uid && uid === currentUser.uid && cachedClaimUid === uid) {
      if (isBlacklistedFounderEmail(currentUser.email)) return false;
      return cachedSupremeFounderClaim === true;
    }

    return false;
  }

  // 2. Fallback when called with no arguments: check current authenticated session
  if (!currentUser) return false;
  if (isBlacklistedFounderEmail(currentUser.email)) return false;
  if (currentUser.uid === FOUNDER_UID) return true;
  if (cachedClaimUid === currentUser.uid) {
    return cachedSupremeFounderClaim === true;
  }

  return false;
}

export const isFounderEmail = isSupremeFounder;

/**
 * Vérifie avec rigueur si un authorId correspond au Fondateur Suprême.
 * Règle de sécurité : un citoyen ne peut pas se faire passer pour le fondateur en modifiant ses documents.
 */
export function isFounderAuthor(authorId?: string | null): boolean {
  if (!authorId || typeof authorId !== 'string') return false;
  const cleanId = authorId.trim();
  if (!cleanId) return false;
  if (cleanId === FOUNDER_UID) return true;
  if (isSupremeFounder({ uid: cleanId, id: cleanId })) return true;
  if (auth?.currentUser && auth.currentUser.uid === cleanId && isSupremeFounder(auth.currentUser)) {
    return true;
  }
  return false;
}

/**
 * Valide si une publication est une annonce officielle épinglée légitime.
 * SÉCURITÉ : authorId doit obligatoirement être celui du Fondateur, jamais sur le seul champ isPinned.
 */
export function isOfficialPinnedPublication(pub?: { isPinned?: boolean; authorId?: string } | null): boolean {
  if (!pub) return false;
  if (pub.isPinned !== true) return false;
  return isFounderAuthor(pub.authorId);
}

/**
 * Hook React réactif qui retourne `true` uniquement si l'utilisateur courant est le Fondateur.
 */
export function useSupremeFounderClaim(): boolean {
  const [hasClaim, setHasClaim] = useState<boolean>(() => isSupremeFounder());

  useEffect(() => {
    const listener = (val: boolean) => setHasClaim(val);
    claimListeners.add(listener);
    if (auth?.currentUser) {
      evaluateUserClaim(auth.currentUser, false);
    } else {
      setHasClaim(false);
    }
    return () => {
      claimListeners.delete(listener);
    };
  }, []);

  return hasClaim;
}
