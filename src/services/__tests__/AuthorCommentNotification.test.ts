import { describe, it, expect, beforeEach } from 'vitest';
import {
  AuthorCommentNotificationService,
  buildAuthorCommentTexts
} from '../AuthorCommentNotificationService';
import { NotificationRepository } from '../../repositories/NotificationRepository';

describe('AuthorCommentNotificationService — Notification à l’auteur lors d’un commentaire', () => {
  beforeEach(() => {
    localStorage.clear();
    NotificationRepository.saveAll([]);
  });

  it('formate correctement les textes de commentaire pour publication et signalement', () => {
    const singlePub = buildAuthorCommentTexts('publication', 'Alerte météo Abidjan', 1);
    expect(singlePub.title).toBe('Nouveau commentaire');
    expect(singlePub.message).toBe("Quelqu'un a commenté votre publication : Alerte météo Abidjan");

    const multiPub = buildAuthorCommentTexts('publication', 'Alerte météo Abidjan', 3);
    expect(multiPub.title).toBe('3 nouveaux commentaires sur votre publication');
    expect(multiPub.message).toBe('3 personnes ont commenté votre publication : Alerte météo Abidjan');

    const singleInc = buildAuthorCommentTexts('incident', 'Accident à Cocody', 1);
    expect(singleInc.title).toBe('Nouveau commentaire');
    expect(singleInc.message).toBe("Quelqu'un a commenté votre signalement : Accident à Cocody");

    const multiInc = buildAuthorCommentTexts('incident', 'Accident à Cocody', 4);
    expect(multiInc.title).toBe('4 nouveaux commentaires sur votre signalement');
    expect(multiInc.message).toBe('4 personnes ont commenté votre signalement : Accident à Cocody');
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

  it('Règle 2 : notifie l’auteur si un autre citoyen commente, avec openComments: "1" et sans révéler l’identité', () => {
    const res = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_citoyen_42',
      targetKind: 'publication',
      authorId: 'author_uid_abc',
      commenterId: 'other_user_xyz',
      commentId: 'comm_100',
      title: 'Feu de signalisation en panne',
      skipServerSync: true
    });

    expect(res.notified).toBe(true);
    expect(res.commentCount).toBe(1);

    const allNotifs = NotificationRepository.getAll();
    expect(allNotifs).toHaveLength(1);
    const notif = allNotifs[0];
    expect(notif.type).toBe('comment');
    expect(notif.title).toBe('Nouveau commentaire');
    expect(notif.metadata?.openComments).toBe('1');
    expect(notif.metadata?.commentId).toBe('comm_100');
    expect(notif.metadata?.targetAuthorId).toBe('author_uid_abc');
    expect(notif.metadata?.commenterId).toBeUndefined();
    expect(notif.metadata?.authorPseudo).toBeUndefined();
  });

  it('Règle 3 : Regroupement sur 1 h et idempotence stricte par commentId', () => {
    const baseTime = 1700000000000;

    // Premier commentaire d'un utilisateur
    const res1 = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_group_test',
      targetKind: 'publication',
      authorId: 'author_1',
      commenterId: 'user_1',
      commentId: 'comm_A',
      title: 'Publication test',
      nowMs: baseTime,
      skipServerSync: true
    });
    expect(res1.notified).toBe(true);
    expect(res1.commentCount).toBe(1);

    // Même commentId envoyé une deuxième fois (idempotence)
    const resDuplicate = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_group_test',
      targetKind: 'publication',
      authorId: 'author_1',
      commenterId: 'user_1',
      commentId: 'comm_A',
      title: 'Publication test',
      nowMs: baseTime + 1000,
      skipServerSync: true
    });
    expect(resDuplicate.notified).toBe(false);
    expect(resDuplicate.reason).toBe('already_processed');
    expect(NotificationRepository.getAll()).toHaveLength(1);
    expect(NotificationRepository.getAll()[0].metadata?.commentCount).toBe(1);

    // Même utilisateur mais commentaire différent dans la même fenêtre d'1 h
    const res2 = AuthorCommentNotificationService.notifyAuthorOfComment({
      targetId: 'pub_group_test',
      targetKind: 'publication',
      authorId: 'author_1',
      commenterId: 'user_1',
      commentId: 'comm_B',
      title: 'Publication test',
      nowMs: baseTime + 10 * 60 * 1000, // 10 min plus tard
      skipServerSync: true
    });
    expect(res2.notified).toBe(true);
    expect(res2.commentCount).toBe(2);
    expect(NotificationRepository.getAll()).toHaveLength(1);
    expect(NotificationRepository.getAll()[0].metadata?.commentCount).toBe(2);
    expect(NotificationRepository.getAll()[0].title).toBe('2 nouveaux commentaires sur votre publication');
  });
});
