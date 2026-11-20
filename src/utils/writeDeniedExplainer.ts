import { auth, db } from '../config/firebase';
import { doc, getDoc } from 'firebase/firestore';
import {
  isUserEmailUnverified,
  UNVERIFIED_EMAIL_ACTION_MESSAGE,
  UNVERIFIED_EMAIL_BLOCKED_EVENT,
} from './emailVerificationGuard';

export type WriteDeniedKind = 'EMAIL' | 'PSEUDO' | 'SESSION' | 'OTHER';

export const MESSAGES: Record<WriteDeniedKind, string> = {
  EMAIL: UNVERIFIED_EMAIL_ACTION_MESSAGE,
  PSEUDO: "Ton profil public est en cours de préparation. Patiente quelques secondes puis réessaie. Si ça continue, ferme et rouvre l'application.",
  SESSION: 'Ta session a expiré. Reconnecte-toi puis réessaie.',
  OTHER: "Action refusée. Vérifie ta connexion, puis réessaie. Si ça continue, contacte le support depuis les Paramètres.",
};

export function isPermissionDenied(err: any): boolean {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return code.includes('permission-denied') || code.includes('unauthenticated') ||
    msg.includes('permission') || msg.includes('insufficient');
}

/**
 * Explique en français POURQUOI une écriture a été refusée, et déclenche l'action utile :
 * - e-mail non vérifié → bannière avec bouton « Renvoyer le lien » ;
 * - pseudo public manquant → demande d'attribution au serveur, puis invite à réessayer.
 */
export async function explainWriteDenied(err: any): Promise<{ kind: WriteDeniedKind; message: string }> {
  const fUser: any = auth?.currentUser;
  if (!fUser) return { kind: 'SESSION', message: MESSAGES.SESSION };
  if (isUserEmailUnverified(fUser)) {
    try {
      window.dispatchEvent(new CustomEvent(UNVERIFIED_EMAIL_BLOCKED_EVENT, { detail: { message: MESSAGES.EMAIL } }));
    } catch { /* ignore */ }
    return { kind: 'EMAIL', message: MESSAGES.EMAIL };
  }
  try {
    const snap = await getDoc(doc(db as any, 'users', fUser.uid));
    const pseudo = snap.exists() ? (snap.data() as any)?.publicPseudo : null;
    if (!pseudo) {
      try {
        const token = await fUser.getIdToken();
        await fetch('/api/identity/ensure-public-pseudo', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      } catch { /* le message invite à réessayer */ }
      return { kind: 'PSEUDO', message: MESSAGES.PSEUDO };
    }
  } catch { /* on retombe sur le message général */ }
  return { kind: 'OTHER', message: MESSAGES.OTHER };
}
