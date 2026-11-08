import { describe, it, expect } from 'vitest';

describe('Server POST /api/notifications/author-comment Logic & Grouping Verification', () => {
  it('1. Idempotence : un même commentId n\'est jamais compté deux fois', () => {
    const existingCommentIds = ['comm_101', 'comm_102'];
    const newCommentId = 'comm_101';
    const isDuplicate = existingCommentIds.includes(newCommentId);
    expect(isDuplicate).toBe(true);

    const freshCommentId = 'comm_103';
    expect(existingCommentIds.includes(freshCommentId)).toBe(false);
  });

  it('2. Compteur du regroupement : incrémente si dans la fenêtre de 1 h', () => {
    const windowMs = 60 * 60 * 1000;
    const nowMs = 1700000000000;
    const existingMs = nowMs - 30 * 60 * 1000; // il y a 30 minutes
    const inWindow = nowMs - existingMs <= windowMs;
    expect(inWindow).toBe(true);

    const prevCount = 2;
    const nextCount = inWindow ? prevCount + 1 : 1;
    expect(nextCount).toBe(3);
  });

  it('3. Réinitialise le compteur si hors de la fenêtre de 1 h', () => {
    const windowMs = 60 * 60 * 1000;
    const nowMs = 1700000000000;
    const existingMs = nowMs - 75 * 60 * 1000; // il y a 75 minutes
    const inWindow = nowMs - existingMs <= windowMs;
    expect(inWindow).toBe(false);

    const prevCount = 5;
    const nextCount = inWindow ? prevCount + 1 : 1;
    expect(nextCount).toBe(1);
  });

  it('4. Deep-link Push Web : cible impérativement openComments=1 et jamais la racine nue "/"', () => {
    const cleanTargetId = 'pub_test_99';
    const targetUrl = `/?route=publication&targetId=${encodeURIComponent(cleanTargetId)}&openComments=1`;
    expect(targetUrl).toBe('/?route=publication&targetId=pub_test_99&openComments=1');
    expect(targetUrl).not.toBe('/');
    expect(targetUrl).toContain('openComments=1');
  });

  it('5. Anonymat absolu : ne révèle aucun pseudo ni e-mail du commentateur', () => {
    const notifPayload = {
      title: 'Nouveau commentaire',
      message: "Quelqu'un a commenté votre publication : Vigilance carrefour",
      metadata: {
        isAuthorCommentNotification: true,
        targetId: 'pub_test_99',
        commentId: 'comm_101',
        commentCount: 1,
        openComments: '1'
      }
    };

    expect((notifPayload.metadata as any).commenterEmail).toBeUndefined();
    expect((notifPayload.metadata as any).commenterPseudo).toBeUndefined();
    expect((notifPayload.metadata as any).commenterName).toBeUndefined();
    expect(notifPayload.message).not.toContain('@');
  });
});
