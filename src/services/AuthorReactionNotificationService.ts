import { NotificationItem } from '../types';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { auth } from '../config/firebase';
import { parseTimestampToMs } from '../utils/timeAgo';

export type AuthorReactionType = 'like' | 'dislike';

export interface AuthorReactionNotificationInput {
  targetId: string;
  targetKind?: 'incident' | 'publication';
  authorId?: string | null;
  reactorId?: string | null;
  altReactorIds?: Array<string | null | undefined>;
  reactionType: AuthorReactionType | 'confirm' | 'contest';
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

export interface AuthorReactionNotificationResult {
  notified: boolean;
  reason?: 'self_reaction' | 'missing_ids' | 'duplicate_reactor_in_window';
  notification?: NotificationItem;
  reactionCount?: number;
}

const SIGNALEMENT_TYPE_LABELS: Record<string, string> = {
  accident: 'Accident',
  incendie: 'Incendie',
  inondation: 'Inondation',
  route_bloquee: 'Route bloquée',
  trafic: 'Embouteillage',
  embouteillage: 'Embouteillage',
  coupure: 'Coupure',
  danger: 'Danger',
  agression: 'Agression',
  vol: 'Vol / Braquage',
  enlevement: 'Enlèvement',
  sos_vital: 'Urgence SOS',
  manifestation: 'Manifestation',
  panne: 'Panne',
  infrastructure: 'Infrastructure',
  sante: 'Urgence médicale',
  autre: 'Signalement'
};

/**
 * Intervalle court par défaut pour regrouper les réactions répétées du même type sur le même contenu (60 minutes).
 */
export const DEFAULT_REACTION_GROUPING_WINDOW_MS = 60 * 60 * 1000;

/**
 * Suivi en mémoire des réactions par fenêtre temporelle (uniquement pour dédupliquer un même votant
 * et compter les personnes distinctes sans JAMAIS stocker ni exposer l'identité des votants dans la notification).
 */
interface ReactionWindowEntry {
  windowStartMs: number;
  lastReactionMs: number;
  count: number;
  distinctReactorKeys: Set<string>;
}

const reactionGroupingMemory = new Map<string, ReactionWindowEntry>();

/**
 * Clés strictement interdites dans les métadonnées d'une notification de réaction afin de garantir l'anonymat absolu.
 */
const FORBIDDEN_IDENTITY_KEYS = new Set([
  'reactorId',
  'reactorUid',
  'reactorName',
  'reactorPseudo',
  'reactorEmail',
  'reactorAvatar',
  'voterId',
  'voterUid',
  'voterName',
  'voterPseudo',
  'userId',
  'userName',
  'userPseudo',
  'confirmerIds',
  'contesterIds',
  'likedBy',
  'dislikedBy'
]);

export function normalizeReactionType(raw: AuthorReactionType | 'confirm' | 'contest'): AuthorReactionType {
  if (raw === 'like' || raw === 'confirm') return 'like';
  return 'dislike';
}

/**
 * Formate proprement "[type à quartier]" (ex: "Accident à Cocody").
 */
export function formatSignalementTypeAtQuartier(input: {
  type?: string;
  title?: string;
  caption?: string;
  location?: {
    district?: string;
    city?: string;
    addressName?: string;
  };
}): string {
  const rawTypeKey = (input.type || '').trim().toLowerCase();
  let typeLabel = SIGNALEMENT_TYPE_LABELS[rawTypeKey] || '';

  if (!typeLabel) {
    const rawTitle = (input.title || input.caption || '').trim();
    if (rawTitle) {
      // Nettoyer et raccourcir si c'est une légende longue
      const cleanFirstPart = rawTitle.split(/[-–—•:\n]/)[0].trim();
      typeLabel = cleanFirstPart.length > 36 ? `${cleanFirstPart.slice(0, 36).trim()}…` : (cleanFirstPart || 'Signalement');
    } else {
      typeLabel = 'Signalement';
    }
  }

  const rawQuartier = (
    input.location?.district ||
    input.location?.addressName ||
    input.location?.city ||
    ''
  ).trim();

  if (rawQuartier) {
    // Éviter la répétition si le quartier est déjà dans typeLabel
    if (typeLabel.toLowerCase().includes(rawQuartier.toLowerCase())) {
      return typeLabel;
    }
    return `${typeLabel} à ${rawQuartier}`;
  }

  return typeLabel;
}

/**
 * Construit le texte de notification anonyme selon le type de réaction (like / dislike) et le nombre de personnes regroupées.
 */
export function buildAuthorReactionTexts(
  reactionType: AuthorReactionType,
  typeAtQuartier: string,
  count: number
): { title: string; message: string } {
  const safeCount = Math.max(1, Math.floor(count || 1));
  const cleanTarget = typeAtQuartier.trim() || 'Signalement';

  if (reactionType === 'like') {
    if (safeCount === 1) {
      return {
        title: '✅ Signalement confirmé',
        message: `✅ Quelqu'un a confirmé votre signalement ${cleanTarget}`
      };
    }
    return {
      title: `✅ ${safeCount} confirmations sur votre signalement`,
      message: `✅ ${safeCount} personnes ont confirmé votre signalement ${cleanTarget}`
    };
  }

  // Dislike / Contestation : ton informatif et utile (non alarmant)
  if (safeCount === 1) {
    return {
      title: 'Information sur votre signalement',
      message: `⚠️ Quelqu'un a contesté votre signalement ${cleanTarget} — vérifiez les détails`
    };
  }
  return {
    title: `Information : ${safeCount} retours sur votre signalement`,
    message: `⚠️ ${safeCount} personnes ont contesté votre signalement ${cleanTarget} — vérifiez les détails`
  };
}

export class AuthorReactionNotificationService {
  /**
   * Réinitialise la mémoire de regroupement (utile pour les tests unitaires).
   */
  static resetGroupingMemory(): void {
    reactionGroupingMemory.clear();
  }

  /**
   * Crée ou regroupe une notification anonyme pour l'auteur d'un signalement/publication
   * lorsqu'un AUTRE utilisateur réagit avec 👍 (Like/Confirmation) ou 👎 (Dislike/Contestation).
   */
  static notifyAuthorOfReaction(input: AuthorReactionNotificationInput): AuthorReactionNotificationResult {
    const cleanAuthorId = typeof input.authorId === 'string' ? input.authorId.trim() : '';
    const cleanReactorId = typeof input.reactorId === 'string' ? input.reactorId.trim() : '';
    const cleanTargetId = typeof input.targetId === 'string' ? input.targetId.trim() : '';

    if (!cleanAuthorId || !cleanReactorId || !cleanTargetId) {
      return { notified: false, reason: 'missing_ids' };
    }

    // RÈGLE 1 : Ne jamais notifier l'auteur de sa propre action
    const allReactorIds = new Set<string>([cleanReactorId]);
    if (Array.isArray(input.altReactorIds)) {
      for (const alt of input.altReactorIds) {
        if (typeof alt === 'string' && alt.trim()) {
          allReactorIds.add(alt.trim());
        }
      }
    }

    if (allReactorIds.has(cleanAuthorId)) {
      return { notified: false, reason: 'self_reaction' };
    }

    const reactionType = normalizeReactionType(input.reactionType);
    const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
    const groupingWindowMs =
      typeof input.groupingWindowMs === 'number' && input.groupingWindowMs > 0
        ? input.groupingWindowMs
        : DEFAULT_REACTION_GROUPING_WINDOW_MS;

    const safeTargetId = cleanTargetId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const deterministicNotifId = `notif_reaction_${reactionType}_${safeTargetId}`;
    const groupingKey = `${reactionType}:${cleanTargetId}`;

    // RÈGLE 3 : Regroupement intelligent des réactions répétées du même type sur le même contenu dans un court intervalle
    const existingNotif = NotificationRepository.getAll().find(n => n.id === deterministicNotifId);
    const existingNotifMs = existingNotif ? (parseTimestampToMs(existingNotif.createdAt) ?? 0) : 0;
    const isExistingWithinWindow = Boolean(
      existingNotif && existingNotifMs > 0 && nowMs - existingNotifMs <= groupingWindowMs
    );

    let memEntry = reactionGroupingMemory.get(groupingKey);
    if (!memEntry || nowMs - memEntry.lastReactionMs > groupingWindowMs || !isExistingWithinWindow) {
      const initialCount = isExistingWithinWindow && typeof existingNotif?.metadata?.reactionCount === 'number'
        ? Math.max(1, existingNotif.metadata.reactionCount)
        : 0;
      memEntry = {
        windowStartMs: nowMs,
        lastReactionMs: nowMs,
        count: initialCount,
        distinctReactorKeys: new Set<string>()
      };
      reactionGroupingMemory.set(groupingKey, memEntry);
    }

    // Éviter qu'un même utilisateur qui clique plusieurs fois de suite ne gonfle artificiellement le compteur
    for (const rId of allReactorIds) {
      if (memEntry.distinctReactorKeys.has(rId)) {
        return {
          notified: false,
          reason: 'duplicate_reactor_in_window',
          notification: existingNotif,
          reactionCount: memEntry.count
        };
      }
    }

    allReactorIds.forEach(rId => memEntry!.distinctReactorKeys.add(rId));
    memEntry.count += 1;
    memEntry.lastReactionMs = nowMs;

    const reactionCount = memEntry.count;
    const typeAtQuartier = formatSignalementTypeAtQuartier({
      type: input.type,
      title: input.title,
      caption: input.caption,
      location: input.location
    });

    const { title, message } = buildAuthorReactionTexts(reactionType, typeAtQuartier, reactionCount);
    const targetKind: 'incident' | 'publication' =
      input.targetKind || (cleanTargetId.startsWith('inc_') ? 'incident' : 'publication');

    // RÈGLE 2 : Anonymat strict (aucune identité de la personne qui a réagi dans la notification ni dans metadata)
    // RÈGLE 4 : Métadonnées cibles pour ouvrir le signalement/publication au clic
    // RÈGLE 5 : Pour un dislike (👎), ton informatif plutôt qu'alarmant (type: 'community', severity: 'faible', iconName: 'Info')
    const safeMetadata: Record<string, any> = {
      isAuthorReactionNotification: true,
      reactionType,
      reactionCount,
      targetId: cleanTargetId,
      targetKind,
      publicationId: cleanTargetId,
      ...(targetKind === 'incident' ? { incidentId: cleanTargetId } : {}),
      targetAuthorId: cleanAuthorId,
      typeAtQuartier
    };

    for (const forbiddenKey of FORBIDDEN_IDENTITY_KEYS) {
      delete safeMetadata[forbiddenKey];
    }

    const createdAtIso = new Date(nowMs).toISOString();

    const updatedList = NotificationRepository.upsert({
      id: deterministicNotifId,
      title,
      message,
      type: 'community',
      severity: 'faible',
      iconName: reactionType === 'like' ? 'ThumbsUp' : 'Info',
      ...(targetKind === 'incident' ? { incidentId: cleanTargetId } : {}),
      createdAt: createdAtIso,
      read: false,
      metadata: safeMetadata
    });

    const savedNotif = updatedList.find(n => n.id === deterministicNotifId);

    // Synchronisation serveur asynchrone (Firestore users/{authorId}/notifications + Web Push VAPID)
    if (!input.skipServerSync && typeof window !== 'undefined' && auth?.currentUser) {
      auth.currentUser
        .getIdToken()
        .then(token => {
          if (!token) return;
          fetch('/api/notifications/author-reaction', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              targetId: cleanTargetId,
              targetKind,
              authorId: cleanAuthorId,
              reactionType,
              type: input.type,
              title: input.title || input.caption,
              location: input.location
            })
          }).catch(() => {});
        })
        .catch(() => {});
    }

    return {
      notified: true,
      notification: savedNotif,
      reactionCount
    };
  }
}
