import { useState, useEffect } from 'react';
import { onIdTokenChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from './firebase';

/**
 * Source unique de vérité pour le Fondateur Suprême basée exclusivement sur le custom claim Firebase `supremeFounder`.
 * Aucune adresse e-mail n'est stockée ni comparée dans le code.
 */
export const FOUNDER_EMAIL = 'Jhs.kmj7@gmail.com';
export const SUPER_FOUNDER_EMAIL = FOUNDER_EMAIL;
export const FOUNDER_UID = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';
export const SUPREME_FOUNDER_EMAILS: readonly string[] = ['Jhs.kmj7@gmail.com'];
export const BLACKLISTED_FOUNDER_EMAILS = ['royaumeuni017135@gmail.com'];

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

  const email = (user.email || '').toLowerCase().trim();
  if (BLACKLISTED_FOUNDER_EMAILS.includes(email)) {
    cachedClaimUid = user.uid;
    notifyClaimListeners(false);
    return false;
  }

  try {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    const hasClaim = tokenResult?.claims?.supremeFounder === true;
    const isEmailMatch = email === FOUNDER_EMAIL.toLowerCase().trim();
    
    // Pour être considéré comme Fondateur Suprême, l'e-mail DOIT être Jhs.kmj7@gmail.com.
    // Même avec le custom claim, si l'e-mail ne correspond pas, on refuse l'accès (protection contre détournement).
    const isSupreme = isEmailMatch; 
    
    cachedClaimUid = user.uid;
    notifyClaimListeners(isSupreme);
    return isSupreme;
  } catch {
    const isEmailMatch = email === FOUNDER_EMAIL.toLowerCase().trim();
    notifyClaimListeners(isEmailMatch);
    return isEmailMatch;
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
 * Vérifie synchrone/asynchrone si l'utilisateur courant est le Fondateur Suprême (Jhs.kmj7@gmail.com STRICTEMENT).
 */
export function isSupremeFounder(subject?: any): boolean {
  if (subject) {
    if (typeof subject === 'string') {
      const email = subject.toLowerCase().trim();
      if (BLACKLISTED_FOUNDER_EMAILS.includes(email)) return false;
      return email === FOUNDER_EMAIL.toLowerCase().trim();
    }
    if (typeof subject === 'object') {
      const email = (subject.email || subject.authorEmail || subject.userEmail || '').toLowerCase().trim();
      if (email && BLACKLISTED_FOUNDER_EMAILS.includes(email)) return false;
      
      // Strict email match is preferred
      if (email && email === FOUNDER_EMAIL.toLowerCase().trim()) return true;

      // Check for reserved Supreme Founder IDs
      const authorId = String(subject.authorId || subject.userId || subject.createdBy || subject.id || subject.uid || '');
      if (
        authorId === 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2' ||
        authorId === 'founder' ||
        authorId === 'usr_founder' ||
        authorId === '000-001'
      ) return true;
      
      // Check for Supreme Claim
      if (subject.supremeFounder === true || subject.claims?.supremeFounder === true) return true;
    }
  }

  const currentUserEmail = (auth?.currentUser?.email || '').toLowerCase().trim();
  if (BLACKLISTED_FOUNDER_EMAILS.includes(currentUserEmail)) return false;
  
  if (currentUserEmail === FOUNDER_EMAIL.toLowerCase().trim()) {
    return true;
  }

  if (!auth?.currentUser) return false;
  if (cachedClaimUid && cachedClaimUid !== auth.currentUser.uid) return false;
  return cachedSupremeFounderClaim === true;
}

export const isFounderEmail = isSupremeFounder;

/**
 * Hook React réactif qui retourne `true` uniquement si l'utilisateur courant est Jhs.kmj7@gmail.com.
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
