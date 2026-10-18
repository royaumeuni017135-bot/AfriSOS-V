import { useState, useEffect } from 'react';
import { onIdTokenChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from './firebase';

/**
 * Source unique de vérité pour le Fondateur Suprême basée exclusivement sur le custom claim Firebase `supremeFounder`.
 * Aucune adresse e-mail n'est stockée ni comparée dans le code.
 */
export const FOUNDER_EMAIL = 'SUPREME_FOUNDER';
export const SUPER_FOUNDER_EMAIL = FOUNDER_EMAIL;
export const SUPREME_FOUNDER_EMAILS: readonly string[] = [];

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
  try {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    const hasClaim = tokenResult?.claims?.supremeFounder === true;
    cachedClaimUid = user.uid;
    notifyClaimListeners(hasClaim);
    return hasClaim;
  } catch {
    notifyClaimListeners(false);
    return false;
  }
}

if (typeof window !== 'undefined' && auth) {
  onIdTokenChanged(auth, (user) => {
    evaluateUserClaim(user, false);
  });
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
 * Vérifie synchrone/asynchrone si l'utilisateur courant possède le custom claim `supremeFounder === true`.
 * Ne vérifie jamais l'adresse e-mail.
 */
export function isSupremeFounder(subject?: any): boolean {
  if (subject && typeof subject === 'object') {
    if (subject.supremeFounder === true || subject.claims?.supremeFounder === true) {
      return true;
    }
  }
  if (!auth?.currentUser) return false;
  if (cachedClaimUid && cachedClaimUid !== auth.currentUser.uid) return false;
  return cachedSupremeFounderClaim === true;
}

export const isFounderEmail = isSupremeFounder;

/**
 * Hook React réactif qui retourne `true` uniquement si le jeton décodé de l'utilisateur courant
 * possède le custom claim `supremeFounder === true`.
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
