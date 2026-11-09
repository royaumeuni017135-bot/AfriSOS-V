import { auth } from '../config/firebase';

export interface AuthorCommentNotificationInput {
  targetId: string;
  targetKind?: 'incident' | 'publication';
  authorId?: string | null;
  commenterId?: string | null;
  altCommenterIds?: Array<string | null | undefined>;
  commentId: string;
  type?: string;
  title?: string;
  caption?: string;
  location?: {
    district?: string;
    city?: string;
    addressName?: string;
  };
  nowMs?: number;
  groupingWindowMs?: number;
  skipServerSync?: boolean;
}

export interface AuthorCommentNotificationResult {
  notified: boolean;
  reason?: 'self_comment' | 'missing_ids' | 'already_processed';
  notification?: any;
  commentCount?: number;
}

export const DEFAULT_COMMENT_GROUPING_WINDOW_MS = 60 * 60 * 1000;

export function buildAuthorCommentTexts(
  targetKind: 'incident' | 'publication',
  contentLabel: string,
  count: number
): { title: string; message: string } {
  const safeCount = Math.max(1, Math.floor(count || 1));
  const kindLabel = targetKind === 'incident' ? 'signalement' : 'publication';
  const cleanTarget = contentLabel.trim() || (targetKind === 'incident' ? 'votre signalement' : 'votre publication');

  if (safeCount === 1) {
    return {
      title: 'Nouveau commentaire',
      message: `Quelqu'un a commenté votre ${kindLabel} : ${cleanTarget}`
    };
  }

  return {
    title: `${safeCount} nouveaux commentaires sur votre ${kindLabel}`,
    message: `${safeCount} nouveaux commentaires sur votre ${kindLabel} : ${cleanTarget}`
  };
}

export class AuthorCommentNotificationService {
  /**
   * Notifie l'auteur d'un signalement ou d'une publication exclusivement via l'API serveur /api/notifications/author-comment.
   * Aucune notification n'est stockée localement sur l'appareil du commentateur.
   */
  static notifyAuthorOfComment(input: AuthorCommentNotificationInput): AuthorCommentNotificationResult {
    const cleanAuthorId = typeof input.authorId === 'string' ? input.authorId.trim() : '';
    const cleanCommenterId = typeof input.commenterId === 'string' ? input.commenterId.trim() : '';
    const cleanTargetId = typeof input.targetId === 'string' ? input.targetId.trim() : '';
    const cleanCommentId = typeof input.commentId === 'string' ? input.commentId.trim() : '';

    if (!cleanTargetId || !cleanCommentId) {
      return { notified: false, reason: 'missing_ids' };
    }

    // Règle : Ne jamais notifier l'auteur de son propre commentaire (auto-commentaire)
    const allCommenterIds = new Set<string>();
    if (cleanCommenterId) allCommenterIds.add(cleanCommenterId);
    if (Array.isArray(input.altCommenterIds)) {
      for (const alt of input.altCommenterIds) {
        if (typeof alt === 'string' && alt.trim()) {
          allCommenterIds.add(alt.trim());
        }
      }
    }

    if (cleanAuthorId && allCommenterIds.has(cleanAuthorId)) {
      return { notified: false, reason: 'self_comment' };
    }

    const targetKind: 'incident' | 'publication' =
      input.targetKind || (cleanTargetId.startsWith('inc_') ? 'incident' : 'publication');

    // Notification uniquement via le serveur (/api/notifications/author-comment) sur users/{authorId}/notifications
    if (!input.skipServerSync && typeof window !== 'undefined' && auth?.currentUser) {
      auth.currentUser
        .getIdToken()
        .then(token => {
          if (!token) return;
          fetch('/api/notifications/author-comment', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              targetId: cleanTargetId,
              targetKind,
              commentId: cleanCommentId
            })
          }).catch(() => {});
        })
        .catch(() => {});
    }

    return {
      notified: true
    };
  }
}
