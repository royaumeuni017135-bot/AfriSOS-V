import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { PublicationService } from '../services/PublicationService';
import { useSupremeFounderClaim, isSupremeFounder } from '../config/founder';
import { founderModeExpiresAt, isFounderModeActive, subscribeFounderMode } from '../utils/founderMode';

/** true tant que le mode Fondateur est activé (12 h max) ; revient seul à false à l'échéance. */
export function useFounderModeActive(): boolean {
  const [active, setActive] = useState<boolean>(() => isFounderModeActive());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sync = () => {
      setActive(isFounderModeActive());
      if (timer) clearTimeout(timer);
      const until = founderModeExpiresAt();
      if (until > 0) timer = setTimeout(sync, Math.min(until - Date.now() + 50, 2_000_000_000));
    };
    sync();
    const off = subscribeFounderMode(sync);
    return () => { off(); if (timer) clearTimeout(timer); };
  }, []);
  return active;
}

/** Le compte connecté est-il le Fondateur (ou un cofondateur) ? Indépendant du mode d'affichage. */
export function useIsRealFounder(): boolean {
  const { user, firebaseUser, isGuest } = useAuth();
  const claim = useSupremeFounderClaim();
  return useMemo(() => {
    if (isGuest) return false;
    if (claim || isSupremeFounder(firebaseUser || user)) return true;
    return PublicationService.isFounder(firebaseUser?.email || user?.email, firebaseUser || user);
  }, [claim, firebaseUser, user, isGuest]);
}
