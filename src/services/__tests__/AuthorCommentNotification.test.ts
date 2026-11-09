import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AuthorCommentNotificationService,
  buildAuthorCommentTexts
} from '../AuthorCommentNotificationService';
import { NotificationRepository } from '../../repositories/NotificationRepository';
import { auth } from '../../config/firebase';

describe('AuthorCommentNotificationService — Notification à l’auteur lors d’un commentaire', () => {
  beforeEach(() => {
    localStorage.clear();
    NotificationRepository.saveAll([]);
    vi.clearAllMocks();
  });

  it('formate correctement les textes de commentaire pour publication et signalement', () => {
    const singlePub = buildAuthorCommentTexts('publication', 'Alerte météo Abidjan', 1);
    expect(singlePub.title).toBe('Nouveau commentaire');
    expect(singlePub.message).toBe("Quelqu'un a commenté votre publication : Alerte météo Abidjan");

    const multiPub = buildAuthorCommentTexts('publication', 'Alerte météo Abidjan', 3);
    expect(multiPub.title).toBe('3 nouveaux commentaires sur votre publication');
    expect(multiPub.message).toBe('3 nouveaux commentaires sur votre publication : Alerte météo Abidjan');

    const singleInc = buildAuthorCommentTexts('incident', 'Accident à Cocody', 1);
    expect(singleInc.title).toBe('Nouveau commentaire');
    expect(singleInc.message).toBe("Quelqu'un a commenté votre signalement : Accident à Cocody");

    const multiInc = buildAuthorCommentTexts('incident', 'Accident à Cocody', 4);
    expect(multiInc.title).toBe('4 nouveaux commentaires sur votre signalement');
    expect(multiInc.message).toBe('4 nouveaux commentaires sur votre signalement : Accident à Cocody');
  });

  it('Règle 1 : ne notifie jamais l’auteur de son propre commentaire (auto-commentaire)', () => {
    const selfComment = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_self_1',
      targetKind: 'publication',
      authorId: 'user_author_123',
      commenterId: 'user_author_123',
      commentId: 'comm_1',
      title: 'Ma propre publication',
      skipServerSync: true
    });

    expect(selfComment.notified).toBe(false);
    expect(selfComment.reason).toBe('self_comment');
    expect(NotificationRepository.getAll()).toHaveLength(0);
  });

  it('Règle 2 : le commentateur n’a AUCUNE notification locale et l’appel serveur est fait avec targetId, targetKind et commentId', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true })));
    (auth as any).currentUser = {
      getIdToken: vi.fn().mockResolvedValue('mock_token_123')
    };

    const res = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_citoyen_42',
      targetKind: 'publication',
      authorId: 'author_uid_abc',
      commenterId: 'other_user_xyz',
      commentId: 'comm_100',
      title: 'Feu de signalisation en panne',
      skipServerSync: false
    });

    expect(res.notified).toBe(true);

    // Vérifier que le commentateur n'a AUCUNE notification locale stockée dans son NotificationRepository
    const allNotifs = NotificationRepository.getAll();
    expect(allNotifs).toHaveLength(0);

    // Vérifier l'appel à l'API serveur /api/notifications/author-comment
    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/api/notifications/author-comment', expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer mock_token_123'
        }),
        body: JSON.stringify({
          targetId: 'pub_citoyen_42',
          targetKind: 'publication',
          commentId: 'comm_100'
        })
      }));
    });
  });
});

