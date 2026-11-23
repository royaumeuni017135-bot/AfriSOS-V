import { NotificationItem } from '../types';

export type NotifCategory =
  | 'confirmations'
  | 'comments'
  | 'reports'
  | 'bugs'
  | 'documents'
  | 'codes';

/** Étiquettes des catégories « légères » ajoutées au classement des notifications. */
export const EXTRA_NOTIF_CATEGORIES: Array<{ id: NotifCategory; label: string; icon: string; founderOnly?: boolean }> = [
  { id: 'confirmations', label: 'Confirmations', icon: '👍' },
  { id: 'comments', label: 'Commentaires', icon: '💬' },
  { id: 'reports', label: 'Signalements', icon: '📝' },
  { id: 'bugs', label: 'Bugs & idées', icon: '🐞' },
  { id: 'documents', label: 'Documents', icon: '📄' },
  { id: 'codes', label: 'Codes reçus', icon: '🔑', founderOnly: true }
];

const text = (n: NotificationItem) => `${n.title || ''} ${n.message || ''}`.toLowerCase();

/** Code d'entrée / code à usage unique (visible seulement par le Fondateur). */
export function isCodeNotification(n: NotificationItem): boolean {
  const t = text(n);
  return (
    Boolean(n.metadata?.isFounderCode || n.metadata?.isOtpCode) ||
    /(code d'entrée|code de vérification|code de connexion|code otp|\botp\b)/.test(t) ||
    (n.title || '').includes('🔑')
  );
}

export function matchesNotifCategory(n: NotificationItem, cat: NotifCategory): boolean {
  const type = String(n.type || '');
  const t = text(n);
  switch (cat) {
    case 'codes':
      return isCodeNotification(n);
    case 'confirmations':
      return (
        ['confirmation', 'contestation', 'author_reaction'].includes(type) ||
        Boolean(n.metadata?.isAuthorReactionNotification)
      );
    case 'comments':
      return type === 'comment' || Boolean(n.metadata?.isAuthorCommentNotification);
    case 'reports':
      return ['report_published', 'incident_published', 'resolved', 'community'].includes(type);
    case 'bugs':
      return type === 'BUG_REPORTED' || type === 'SUGGESTION_CREATED' || type === 'support' || /\bbug\b|suggestion/.test(t);
    case 'documents':
      return Boolean(n.metadata?.isLegal) || /conditions d'utilisation|confidentialit|document légal|politique de/.test(t);
    default:
      return false;
  }
}
