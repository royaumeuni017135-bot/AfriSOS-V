import { NotificationItem } from '../types';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { auth } from '../config/firebase';
import { parseTimestampToMs } from '../utils/timeAgo';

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
  notification?: NotificationItem;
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
    message: `${safeCount} personnes ont commenté votre ${kindLabel} : ${cleanTarget}`
  };
}

export class AuthorCommentNotificationService {
  /**
   * Crée ou regroupe une notification anonyme pour l'auteur d'un signalement ou d'une publication
   * lorsqu'un utilisateur commente son contenu.
   */
  static notifyAuthorOfComment(input: AuthorCommentNotificationInput): AuthorCommentNotificationResult {
    const cleanAuthorId = typeof input.authorId === 'string' ? input.authorId.trim() : '';
    const cleanCommenterId = typeof input.commenterId === 'string' ? input.commenterId.trim() : '';
    const cleanTargetId = typeof input.targetId === 'string' ? input.targetId.trim() : '';
    const cleanCommentId = typeof input.commentId === 'string' ? input.commentId.trim() : '';

    if (!cleanTargetId || !cleanCommentId) {
      return { notified: false, reason: 'missing_ids' };
    }

    // Règle : Ne jamais notifier l'auteur de son propre commentaire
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
    const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
    const groupingWindowMs =
      typeof input.groupingWindowMs === 'number' && input.groupingWindowMs > 0
        ? input.groupingWindowMs
        : DEFAULT_COMMENT_GROUPING_WINDOW_MS;

    const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const deterministicNotifId = `notif_comment_${safeTargetId}`;

    // Regroupement sur 1 heure basé sur l'état existant dans le dépôt
    const existingNotif = NotificationRepository.getAll().find(n => n.id === deterministicNotifId);
    const existingNotifMs = existingNotif ? (parseTimestampToMs(existingNotif.createdAt) ?? 0) : 0;
    const isExistingWithinWindow = Boolean(
      existingNotif && existingNotifMs > 0 && nowMs - existingNotifMs <= groupingWindowMs
    );

    const existingCommentIds: string[] = Array.isArray(existingNotif?.metadata?.commentIds)
      ? existingNotif!.metadata.commentIds
      : (existingNotif?.metadata?.commentId ? [existingNotif!.metadata.commentId] : []);

    // Idempotence par commentId
    if (existingCommentIds.includes(cleanCommentId)) {
      return {
        notified: false,
        reason: 'already_processed',
        notification: existingNotif,
        commentCount: existingNotif?.metadata?.commentCount || 1
      };
    }

    let commentCount = 1;
    let nextCommentIds = [cleanCommentId];

    if (isExistingWithinWindow && typeof existingNotif?.metadata?.commentCount === 'number') {
      commentCount = Math.max(1, existingNotif.metadata.commentCount) + 1;
      nextCommentIds = [...existingCommentIds, cleanCommentId];
    }

    const rawTitle = (input.title || input.caption || '').trim();
    const firstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
    const contentLabel = firstPart
      ? (firstPart.length > 36 ? `${firstPart.slice(0, 36).trim()}…` : firstPart)
      : (targetKind === 'incident' ? 'Signalement' : 'Publication');

    const { title, message } = buildAuthorCommentTexts(targetKind, contentLabel, commentCount);

    const safeMetadata: Record<string, any> = {
      isAuthorCommentNotification: true,
      targetId: cleanTargetId,
      targetKind,
      publicationId: cleanTargetId,
      ...(targetKind === 'incident' ? { incidentId: cleanTargetId } : {}),
      commentId: cleanCommentId,
      commentIds: nextCommentIds,
      commentCount,
      openComments: '1',
      targetAuthorId: cleanAuthorId
    };

    const createdAtIso = isExistingWithinWindow && existingNotif?.createdAt
      ? existingNotif.createdAt
      : new Date(nowMs).toISOString();

    const updatedList = NotificationRepository.upsert({
      id: deterministicNotifId,
      title,
      message,
      type: 'comment',
      severity: 'faible',
      iconName: 'MessageCircle',
      ...(targetKind === 'incident' ? { incidentId: cleanTargetId } : {}),
      createdAt: createdAtIso,
      read: false,
      metadata: safeMetadata
    });

    const savedNotif = updatedList.find(n => n.id === deterministicNotifId);

    // Synchronisation serveur asynchrone non-bloquante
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
      notified: true,
      notification: savedNotif,
      commentCount
    };
  }
}
