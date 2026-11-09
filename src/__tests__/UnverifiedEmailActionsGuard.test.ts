import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

vi.mock('../config/firebase', () => ({ auth: { currentUser: null } }));

import {
  assertEmailVerifiedForAction,
  isUserEmailUnverified,
  UNVERIFIED_EMAIL_ACTION_MESSAGE,
  UNVERIFIED_EMAIL_BLOCKED_EVENT
} from '../utils/emailVerificationGuard';
import { auth } from '../config/firebase';

const setUser = (u: any) => {
  (auth as any).currentUser = u;
};

describe('Garde « e-mail non vérifié » : comportement', () => {
  beforeEach(() => {
    setUser(null);
    try { localStorage.removeItem('afrisos_user_v1'); } catch {}
  });

  it('bloque un compte e-mail/mot de passe non vérifié et affiche le message (bandeau)', () => {
    setUser({ uid: 'u1', email: 'citoyen@exemple.ci', emailVerified: false, providerData: [{ providerId: 'password' }] });
    const events: string[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail.message);
    window.addEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, listener);
    const onBlockedMessage = vi.fn();

    expect(assertEmailVerifiedForAction({ onBlockedMessage })).toBe(false);

    window.removeEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, listener);
    expect(onBlockedMessage).toHaveBeenCalledWith(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    expect(events).toEqual([UNVERIFIED_EMAIL_ACTION_MESSAGE]);
  });

  it('mode silencieux : bloque sans afficher le bandeau', () => {
    setUser({ uid: 'u1', email: 'citoyen@exemple.ci', emailVerified: false });
    const listener = vi.fn();
    window.addEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, listener);
    expect(assertEmailVerifiedForAction({ silent: true })).toBe(false);
    window.removeEventListener(UNVERIFIED_EMAIL_BLOCKED_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });

  it('autorise : e-mail vérifié, invité/anonyme, téléphone sans e-mail, personne connectée absente', () => {
    setUser({ uid: 'u2', email: 'ok@exemple.ci', emailVerified: true });
    expect(isUserEmailUnverified()).toBe(false);
    setUser({ uid: 'g', isAnonymous: true });
    expect(assertEmailVerifiedForAction()).toBe(true);
    setUser({ uid: 'p', email: '', emailVerified: false });
    expect(assertEmailVerifiedForAction()).toBe(true);
    setUser(null);
    expect(assertEmailVerifiedForAction()).toBe(true);
  });

  it('autorise le Fondateur même si son e-mail n’est pas marqué vérifié', () => {
    setUser({ uid: 'f', email: 'x@exemple.ci', emailVerified: false });
    expect(assertEmailVerifiedForAction({ user: { uid: 'f', email: 'x@exemple.ci', emailVerified: false, isFounder: true } })).toBe(true);
  });
});

/**
 * Contrat : chaque fichier qui écrit des données (publier, signaler, liker, commenter, alerter, payer…)
 * doit appeler la garde. Si quelqu'un retire une garde par erreur, ce test échoue.
 */
describe('Garde « e-mail non vérifié » : présence dans les fichiers d’écriture', () => {
  const expectations: Array<[string, number]> = [
    ['src/repositories/PublicationRepository.ts', 7],
    ['src/repositories/IncidentRepository.ts', 3],
    ['src/services/PublicationService.ts', 6],
    ['src/repositories/AlertRepository.ts', 1],
    ['src/repositories/FamilyRepository.ts', 1],
    ['src/repositories/SituationRepository.ts', 1],
    ['src/repositories/UserFeedbackRepository.ts', 1],
    ['src/repositories/EmergencyContactRepository.ts', 1],
    ['src/services/ServiceRequestService.ts', 1],
    ['src/services/SubscriptionService.ts', 1],
    ['src/services/walletService.ts', 1],
    ['src/services/MediaUploadService.ts', 1],
    ['src/components/publications/CommentsBottomSheet.tsx', 1],
    ['src/components/Views/ReportView.tsx', 1],
    ['src/components/Views/ScamReportView.tsx', 1]
  ];

  it.each(expectations)('%s appelle la garde au moins %i fois', (file, min) => {
    const source = readFileSync(resolve(process.cwd(), file), 'utf8');
    const calls = source.split('assertEmailVerifiedForAction(').length - 1;
    expect(calls).toBeGreaterThanOrEqual(min);
  });
});
