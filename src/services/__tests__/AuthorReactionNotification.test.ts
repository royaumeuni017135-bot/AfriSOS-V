import { describe, it, expect, beforeEach } from 'vitest';
import {
  AuthorReactionNotificationService,
  formatSignalementTypeAtQuartier,
  buildAuthorReactionTexts
} from '../AuthorReactionNotificationService';
import { NotificationRepository } from '../../repositories/NotificationRepository';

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

  it('Règle 2 : garantit un anonymat total (aucun nom, pseudo ou identifiant du votant)', () => {
    const secretReactorUid = 'uid_secret_voter_999';
    const res = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'inc_anon_1',
      targetKind: 'incident',
      authorId: 'author_uid_001',
      reactorId: secretReactorUid,
      reactionType: 'like',
      type: 'incendie',
      location: { district: 'Marcory' },
      skipServerSync: true
    });

    expect(res.notified).toBe(true);
    expect(res.notification).toBeDefined();
    const serialized = JSON.stringify(res.notification);
    expect(serialized).not.toContain(secretReactorUid);
    expect(res.notification?.message).toBe("✅ Quelqu'un a confirmé votre signalement Incendie à Marcory");
  });

  it('Règle 3 : regroupe intelligemment les réactions répétées du même type sur le même contenu dans un court intervalle', () => {
    const baseTime = 1_700_000_000_000;

    for (let i = 1; i <= 5; i++) {
      const res = AuthorReactionNotificationService.notifyAuthorOfReaction({
        targetId: 'inc_group_1',
        targetKind: 'incident',
        authorId: 'author_uid_100',
        reactorId: `distinct_voter_${i}`,
        reactionType: 'like',
        type: 'accident',
        location: { district: 'Cocody' },
        nowMs: baseTime + i * 15_000, // à 15s d'intervalle
        skipServerSync: true
      });
      expect(res.notified).toBe(true);
      expect(res.reactionCount).toBe(i);
    }

    const allNotifs = NotificationRepository.getAll();
    // Une seule notification regroupée au lieu de 5 notifications séparées
    expect(allNotifs).toHaveLength(1);
    expect(allNotifs[0].message).toBe(
      '✅ 5 personnes ont confirmé votre signalement Accident à Cocody'
    );
    expect(allNotifs[0].metadata?.reactionCount).toBe(5);
    expect(JSON.stringify(allNotifs[0])).not.toContain('distinct_voter_');

    // Un même utilisateur qui reclique dans la fenêtre ne gonfle pas le compteur
    const duplicateTry = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'inc_group_1',
      targetKind: 'incident',
      authorId: 'author_uid_100',
      reactorId: 'distinct_voter_3',
      reactionType: 'like',
      type: 'accident',
      location: { district: 'Cocody' },
      nowMs: baseTime + 90_000,
      skipServerSync: true
    });
    expect(duplicateTry.notified).toBe(false);
    expect(duplicateTry.reason).toBe('duplicate_reactor_in_window');
    expect(NotificationRepository.getAll()).toHaveLength(1);
    expect(NotificationRepository.getAll()[0].metadata?.reactionCount).toBe(5);
  });

  it('Règles 4 & 5 : attache les métadonnées de navigation vers le signalement et utilise un ton informatif non alarmant pour un dislike (👎)', () => {
    const res1 = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'pub_contest_42',
      targetKind: 'publication',
      authorId: 'author_pub_42',
      reactorId: 'voter_a',
      reactionType: 'dislike',
      type: 'route_bloquee',
      location: { district: 'Plateau' },
      skipServerSync: true
    });

    expect(res1.notified).toBe(true);
    expect(res1.notification?.message).toBe(
      "⚠️ Quelqu'un a contesté votre signalement Route bloquée à Plateau — vérifiez les détails"
    );
    // Règle 5 : ton informatif (faible, community, Info) et jamais critique/security
    expect(res1.notification?.severity).toBe('faible');
    expect(res1.notification?.type).toBe('community');
    expect(res1.notification?.iconName).toBe('Info');
    expect(res1.notification?.title).toBe('Information sur votre signalement');

    // Règle 4 : métadonnées permettant d'ouvrir la publication/signalement au clic
    expect(res1.notification?.metadata?.isAuthorReactionNotification).toBe(true);
    expect(res1.notification?.metadata?.targetId).toBe('pub_contest_42');
    expect(res1.notification?.metadata?.publicationId).toBe('pub_contest_42');

    // Regroupement d'un 2e dislike sur le même contenu
    const res2 = AuthorReactionNotificationService.notifyAuthorOfReaction({
      targetId: 'pub_contest_42',
      targetKind: 'publication',
      authorId: 'author_pub_42',
      reactorId: 'voter_b',
      reactionType: 'dislike',
      type: 'route_bloquee',
      location: { district: 'Plateau' },
      skipServerSync: true
    });

    expect(res2.notified).toBe(true);
    expect(NotificationRepository.getAll()).toHaveLength(1);
    expect(res2.notification?.message).toBe(
      '⚠️ 2 personnes ont contesté votre signalement Route bloquée à Plateau — vérifiez les détails'
    );
  });
});
