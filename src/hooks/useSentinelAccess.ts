import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { SentinelInviteService } from '../services/communityService';
import { useFounderModeActive, useIsRealFounder } from './useFounderMode';

export const SENTINEL_INVITE_EVENT = 'afrisos_sentinel_invite_changed';
const key = (uid: string) => `afrisos_sentinel_invite_v1_${uid}`;

/** Lit la réponse à l'invitation (mémorisée sur l'appareil, confirmée par le serveur). */
export function readSentinelInviteStatus(uid?: string): string {
  if (!uid) return 'none';
  try { return localStorage.getItem(key(uid)) || 'none'; } catch { return 'none'; }
}
export function writeSentinelInviteStatus(uid: string, status: string): void {
  try { localStorage.setItem(key(uid), status); } catch { /* ignore */ }
  try { window.dispatchEvent(new Event(SENTINEL_INVITE_EVENT)); } catch { /* ignore */ }
}

/**
 * La page Sentinelles n'existe (barre du bas, menu, choix des Paramètres, accueil) que pour :
 * le Fondateur en mode Fondateur (il voit tout), les Sentinelles (ou candidatures en cours) et les personnes ayant accepté l'invitation.
 * Pour tous les autres — Fondateur en mode utilisateur compris — elle est invisible.
 */
export function useSentinelAccess(): boolean {
  const { user, firebaseUser, isGuest } = useAuth() as any;
  const { isSuperFounder } = useModuleRegistry() as any; // vrai seulement en mode Fondateur
  const founderModeActive = useFounderModeActive();
  const realFounder = useIsRealFounder();
  const uid: string | undefined = firebaseUser?.uid;
  const [status, setStatus] = useState<string>(() => readSentinelInviteStatus(uid));

  useEffect(() => {
    setStatus(readSentinelInviteStatus(uid));
    const h = () => setStatus(readSentinelInviteStatus(uid));
    window.addEventListener(SENTINEL_INVITE_EVENT, h);
    return () => window.removeEventListener(SENTINEL_INVITE_EVENT, h);
  }, [uid]);

  // Sur un autre appareil : on demande une seule fois au serveur où en est l'invitation
  useEffect(() => {
    if (!uid || isGuest || readSentinelInviteStatus(uid) === 'accepted') return;
    let alive = true;
    SentinelInviteService.status()
      .then((r) => { if (alive && r?.status && r.status !== 'none') writeSentinelInviteStatus(uid, r.status); })
      .catch(() => {});
    return () => { alive = false; };
  }, [uid, isGuest]);

  // Mode Fondateur : il voit tout, l'application complète.
  if (isSuperFounder) return true;
  // Fondateur en « mode utilisateur » : citoyen ordinaire, la page n'existe pas pour lui.
  if (realFounder && !founderModeActive) return false;
  if (!user) return false;
  const role = String(user.role || '');
  const st = String(user.sentinelStatus || '');
  return role === 'SENTINEL' || role === 'SENIOR_SENTINEL' || Boolean(user.isOfficialNeighborhoodSentinelle)
    || st === 'APPROVED' || st === 'ACTIVE' || st === 'PENDING' || status === 'accepted';
}
