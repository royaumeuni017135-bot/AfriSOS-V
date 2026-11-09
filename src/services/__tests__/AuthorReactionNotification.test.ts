import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AuthorReactionNotificationService,
  formatSignalementTypeAtQuartier,
  buildAuthorReactionTexts
} from '../AuthorReactionNotificationService';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { auth } from '../../config/firebase';

describe('AuthorReactionNotificationService — TYPE 2 : Notification à l’auteur (like & dislike)', () => {
  beforeEach(() => {
    localStorage.clear();
    NotificationRepository.saveAll([]);
    AuthorReactionNotificationService.resetGroupingMemory();
  });

  it('formate correctement [type à quartier] et les textes 👍 / 👎', () => {
    const label = formatSignalementTypeAtQuartier({
      type: 'accident',
      title: 'Collision au carrefour',
      location: { district: 'Cocody', city: 'Abidjan' }
    });
    expect(label).toBe('Accident à Cocody');

    const likeSingle = buildAuthorReactionTexts('like', label, 1);
    expect(likeSingle.message).toBe("✅ Quelqu'un a confirmé votre signalement Accident à Cocody");

    const dislikeSingle = buildAuthorReactionTexts('dislike', label, 1);
    expect(dislikeSingle.message).toBe(
      "⚠️ Quelqu'un a contesté votre signalement Accident à Cocody — vérifiez les détails"
    );
  });

  it('Règle 1 : ne notifie jamais l’auteur de sa propre action (like ou dislike)', () => {
    const selfLike = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'inc_self_1',
      targetKind: 'incident',
      authorId: 'user_author_123',
      reactorId: 'user_author_123',
      reactionType: 'like',
      type: 'accident',
      location: { district: 'Cocody' },
      skipServerSync: true
    });

    expect(selfLike.notified).toBe(false);
    expect(selfLike.reason).toBe('self_reaction');
    expect(NotificationRepository.getAll()).toHaveLength(0);

    const selfViaAltId = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'inc_self_1',
      targetKind: 'incident',
      authorId: 'firebase_uid_author',
      reactorId: 'local_id_author',
      altReactorIds: ['firebase_uid_author'],
      reactionType: 'dislike',
      type: 'inondation',
      location: { district: 'Yopougon' },
      skipServerSync: true
    });

    expect(selfViaAltId.notified).toBe(false);
    expect(selfViaAltId.reason).toBe('self_reaction');
    expect(NotificationRepository.getAll()).toHaveLength(0);
  });

  it('Règle 2 : le votant n’a AUCUNE notification locale et l’appel serveur ne contient jamais son identifiant', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true })));
    (auth as any).currentUser = { getIdToken: vi.fn().mockResolvedValue('mock_token_123') };
    const secretReactorUid = 'uid_secret_voter_999';

    const res = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'inc_anon_1',
      targetKind: 'incident',
      authorId: 'author_uid_001',
      reactorId: secretReactorUid,
      reactionType: 'like',
      type: 'incendie',
      location: { district: 'Marcory' }
    });

    expect(res.notified).toBe(true);
    // Chacun ne voit que ses notifications : rien n'est créé chez celui qui réagit
    expect(NotificationRepository.getAll()).toHaveLength(0);
    expect(res.notification).toBeUndefined();

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/api/notifications/author-reaction', expect.objectContaining({ method: 'POST' }));
    });
    const body = String((fetchSpy.mock.calls[0][1] as any).body);
    expect(body).not.toContain(secretReactorUid);
    expect(JSON.parse(body)).toMatchObject({ targetId: 'inc_anon_1', targetKind: 'incident', authorId: 'author_uid_001', reactionType: 'like' });

    fetchSpy.mockRestore();
    (auth as any).currentUser = null;
  });

  it('Règle 3 : un dislike (contestation) ne crée aucune notification locale non plus et part au serveur', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true })));
    (auth as any).currentUser = { getIdToken: vi.fn().mockResolvedValue('mock_token_123') };

    const res = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'pub_contest_42',
      targetKind: 'publication',
      authorId: 'author_pub_42',
      reactorId: 'voter_a',
      reactionType: 'dislike',
      type: 'route_bloquee',
      location: { district: 'Plateau' }
    });

    expect(res.notified).toBe(true);
    expect(NotificationRepository.getAll()).toHaveLength(0);
    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/api/notifications/author-reaction', expect.objectContaining({ method: 'POST' }));
    });
    expect(JSON.parse(String((fetchSpy.mock.calls[0][1] as any).body)).reactionType).toBe('dislike');

    fetchSpy.mockRestore();
    (auth as any).currentUser = null;
  });
});
