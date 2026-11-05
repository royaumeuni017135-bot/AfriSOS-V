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

describe('Suggestion Notify Founder — POST /api/suggestions/notify-founder', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('1. UserFeedbackRepository.createSuggestion crée la suggestion et déclenche un appel POST vers /api/suggestions/notify-founder avec le token Bearer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, notificationId: 'notif_sug_123', founderPushed: true })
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
        body: JSON.stringify({ suggestionId: created.id })
      })
    );
  });
});
