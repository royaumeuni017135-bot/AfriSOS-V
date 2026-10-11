import { db } from '../config/firebase';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';

export interface FounderNotificationState {
  seen: {
    [category: string]: {
      [docId: string]: string; // ISO date timestamp
    };
  };
  archived: {
    [docId: string]: string; // ISO date timestamp
  };
}

const DEFAULT_STATE: FounderNotificationState = {
  seen: {},
  archived: {}
};

function getLocalState(founderUid: string): FounderNotificationState {
  try {
    const raw = localStorage.getItem(`afrisos_founder_notif_state_${founderUid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        seen: parsed.seen || {},
        archived: parsed.archived || {}
      };
    }
  } catch (e) {
    console.warn('[FounderNotificationState] Erreur lecture locale:', e);
  }
  return { ...DEFAULT_STATE };
}

function saveLocalState(founderUid: string, state: FounderNotificationState): void {
  try {
    localStorage.setItem(`afrisos_founder_notif_state_${founderUid}`, JSON.stringify(state));
  } catch (e) {
    console.warn('[FounderNotificationState] Erreur écriture locale:', e);
  }
}

export class FounderNotificationStateService {
  /**
   * Écoute en temps réel l'état des notifications du Fondateur (vus et archivés).
   */
  static subscribe(founderUid: string, callback: (state: FounderNotificationState) => void): () => void {
    if (!founderUid) {
      callback({ ...DEFAULT_STATE });
      return () => {};
    }

    // Réponse immédiate depuis le cache local
    const local = getLocalState(founderUid);
    callback(local);

    if (!db) {
      return () => {};
    }

    try {
      const docRef = doc(db, 'founderNotificationState', founderUid);
      return onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const state: FounderNotificationState = {
              seen: data?.seen || {},
              archived: data?.archived || {}
            };
            saveLocalState(founderUid, state);
            callback(state);
          } else {
            // Document non créé encore
            callback(local);
          }
        },
        (err) => {
          console.warn('[FounderNotificationState] Notice écoute Firestore:', err.message);
          callback(getLocalState(founderUid));
        }
      );
    } catch (e) {
      console.warn('[FounderNotificationState] Erreur écoute:', e);
      return () => {};
    }
  }

  /**
   * Marque des documents comme "vus" pour une catégorie donnée.
   */
  static async markSeen(founderUid: string, category: string, docIds: string[]): Promise<void> {
    if (!founderUid || !category || docIds.length === 0) return;

    const now = new Date().toISOString();
    const current = getLocalState(founderUid);
    const updatedSeenCat = { ...(current.seen[category] || {}) };
    let hasChanges = false;

    docIds.forEach((id) => {
      if (!updatedSeenCat[id]) {
        updatedSeenCat[id] = now;
        hasChanges = true;
      }
    });

    if (!hasChanges) return;

    const updatedState: FounderNotificationState = {
      ...current,
      seen: {
        ...current.seen,
        [category]: updatedSeenCat
      }
    };

    saveLocalState(founderUid, updatedState);

    if (db) {
      try {
        const docRef = doc(db, 'founderNotificationState', founderUid);
        await setDoc(
          docRef,
          {
            seen: {
              [category]: updatedSeenCat
            }
          },
          { merge: true }
        );
      } catch (err: any) {
        console.warn('[FounderNotificationState] Échec synchro markSeen Firestore:', err.message);
      }
    }
  }

  /**
   * Archive un document (retiré du badge et de la liste active).
   */
  static async archiveDoc(founderUid: string, docId: string): Promise<void> {
    if (!founderUid || !docId) return;

    const now = new Date().toISOString();
    const current = getLocalState(founderUid);
    const updatedArchived = { ...current.archived, [docId]: now };

    const updatedState: FounderNotificationState = {
      ...current,
      archived: updatedArchived
    };

    saveLocalState(founderUid, updatedState);

    if (db) {
      try {
        const docRef = doc(db, 'founderNotificationState', founderUid);
        await setDoc(
          docRef,
          {
            archived: updatedArchived
          },
          { merge: true }
        );
      } catch (err: any) {
        console.warn('[FounderNotificationState] Échec synchro archiveDoc Firestore:', err.message);
      }
    }
  }

  /**
   * Désarchive un document (remis dans la liste active).
   */
  static async unarchiveDoc(founderUid: string, docId: string): Promise<void> {
    if (!founderUid || !docId) return;

    const current = getLocalState(founderUid);
    const updatedArchived = { ...current.archived };
    delete updatedArchived[docId];

    const updatedState: FounderNotificationState = {
      ...current,
      archived: updatedArchived
    };

    saveLocalState(founderUid, updatedState);

    if (db) {
      try {
        const docRef = doc(db, 'founderNotificationState', founderUid);
        await setDoc(
          docRef,
          {
            archived: updatedArchived
          },
          { merge: true }
        );
      } catch (err: any) {
        console.warn('[FounderNotificationState] Échec synchro unarchiveDoc Firestore:', err.message);
      }
    }
  }
}
