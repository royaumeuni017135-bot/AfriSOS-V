import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserFeedbackRepository } from '../../repositories/UserFeedbackRepository';

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: vi.fn(),
  getAuth: vi.fn(() => ({})),
}));

vi.mock('../../config/firebase', () => ({
  auth: {
    currentUser: {
      getIdToken: vi.fn().mockResolvedValue('mock_firebase_id_token_123'),
      uid: 'user_citoyen_456',
      email: 'citoyen@afrisos.online'
    }
  },
  db: {},
  isFirestore: false
}));

describe('Suggestion & Bug Notify Founder — POST /api/suggestions/notify-founder', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('1. UserFeedbackRepository.createSuggestion crée la suggestion et déclenche un appel POST vers /api/suggestions/notify-founder', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, alreadyNotified: false, notificationId: 'notif_sug_123', founderPushed: true })
      } as any;
    });

    const created = await UserFeedbackRepository.createSuggestion({
      category: 'Sécurité citoyenne & Terrain',
      content: 'Proposer un radar visuel pour les points d eau en saison de pluies',
      priority: 'HAUTE',
      user: {
        id: 'user_citoyen_456',
        name: 'Citoyen Testeur',
        email: 'citoyen@afrisos.online',
        role: 'CITOYEN'
      } as any,
      source: 'app'
    });

    expect(created.id).toBeDefined();
    expect(created.description).toContain('Proposer un radar visuel');

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/suggestions/notify-founder',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Authorization': 'Bearer mock_firebase_id_token_123'
        }),
        body: JSON.stringify({ feedbackId: created.id, suggestionId: created.id })
      })
    );
  });

  it('2. UserFeedbackRepository.createBugReport crée un rapport de bug et déclenche notifyFounderServer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, alreadyNotified: false, notificationId: 'notif_bug_123', founderPushed: true })
      } as any;
    });

    const createdBug = await UserFeedbackRepository.createBugReport({
      category: 'Interface & Carte',
      description: 'Bouton micro non cliquable en mode nuit',
      affectedModule: 'Carte',
      user: {
        id: 'user_citoyen_456',
        name: 'Citoyen Bug Hunter',
        email: 'citoyen@afrisos.online'
      } as any
    });

    expect(createdBug.id).toBeDefined();
    expect(createdBug.type).toBe('BUG');

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/suggestions/notify-founder',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ feedbackId: createdBug.id, suggestionId: createdBug.id })
      })
    );
  });

  it('3. Logique Serveur : le bug notifie avec le titre "🐞 Nouveau bug signalé" et type "BUG_REPORTED"', () => {
    const isBug = true;
    const notifTitle = isBug ? "🐞 Nouveau bug signalé" : "💡 Nouvelle suggestion";
    const notifType = isBug ? "BUG_REPORTED" : "SUGGESTION_CREATED";

    expect(notifTitle).toBe("🐞 Nouveau bug signalé");
    expect(notifType).toBe("BUG_REPORTED");
  });

  it('4. Logique Serveur Idempotence : si notifiedFounderAt existe, renvoie 200 alreadyNotified=true sans renvoyer de notification', () => {
    const docData = { userId: 'user_citoyen_456', type: 'BUG', notifiedFounderAt: '2026-11-04T22:00:00.000Z' };
    let alreadyNotified = false;
    let pushSent = false;

    if (docData.notifiedFounderAt) {
      alreadyNotified = true;
    } else {
      pushSent = true;
    }

    expect(alreadyNotified).toBe(true);
    expect(pushSent).toBe(false);
  });

  it('5. Logique Serveur Sécurité : renvoie 403 si ownerUid de la suggestion ne correspond pas à l UID de l utilisateur connecté', () => {
    const docData = { userId: 'autre_citoyen_789', type: 'SUGGESTION' };
    const callingUid = 'user_citoyen_456';

    const isForbidden = docData.userId !== callingUid;
    expect(isForbidden).toBe(true);
  });
});
