import { db, auth } from '../config/firebase';
import { doc, getDoc, setDoc, deleteDoc, onSnapshot, Unsubscribe, collection } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';

export interface PublicBadge {
  userId: string;
  badge: 'PRO_VERIFIED' | string;
  verified: boolean;
  expiresAt?: string;
  companyName?: string;
  updatedAt: string;
}

export class PublicBadgeService {
  static async setBadge(userId: string, data: { companyName?: string; expiresAt?: string }): Promise<void> {
    if (!db || !userId) return;
    const badgeRef = doc(db, 'publicBadges', userId);
    const payload: PublicBadge = {
      userId,
      badge: 'PRO_VERIFIED',
      verified: true,
      companyName: data.companyName || '',
      expiresAt: data.expiresAt || '',
      updatedAt: new Date().toISOString()
    };
    await setDoc(badgeRef, payload, { merge: true }).catch(() => {});
  }

  static async syncPublicBadge(userId: string, data: { companyName?: string; expiresAt?: string; verified?: boolean }): Promise<void> {
    if (!db || !userId) return;
    if (data.verified === false) {
      await this.removeBadge(userId);
      return;
    }
    await this.setBadge(userId, data);
  }

  static async removeBadge(userId: string): Promise<void> {
    if (!db || !userId) return;
    const badgeRef = doc(db, 'publicBadges', userId);
    await deleteDoc(badgeRef).catch(() => {});
  }

  static async getBadge(userId: string): Promise<PublicBadge | null> {
    if (!db || !userId || !auth?.currentUser || auth.currentUser.isAnonymous) return null;
    try {
      const badgeRef = doc(db, 'publicBadges', userId);
      const snap = await getDoc(badgeRef);
      if (snap.exists()) {
        return snap.data() as PublicBadge;
      }
      return null;
    } catch {
      return null;
    }
  }

  static subscribeBadge(userId: string, callback: (badge: PublicBadge | null) => void): Unsubscribe {
    if (!db || !userId || !auth) {
      callback(null);
      return () => {};
    }
    let currentUnsub: Unsubscribe | null = null;
    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (currentUnsub) {
        currentUnsub();
        currentUnsub = null;
      }
      if (user && !user.isAnonymous) {
        try {
          const badgeRef = doc(db, 'publicBadges', userId);
          currentUnsub = onSnapshot(badgeRef, (snap) => {
            if (snap.exists()) {
              callback(snap.data() as PublicBadge);
            } else {
              callback(null);
            }
          }, () => callback(null));
        } catch {
          callback(null);
        }
      } else {
        callback(null);
      }
    });

    return () => {
      if (currentUnsub) currentUnsub();
      authUnsub();
    };
  }

  static subscribeAllBadges(callback: (badges: Record<string, PublicBadge>) => void): Unsubscribe {
    if (!db || !auth) {
      callback({});
      return () => {};
    }
    let currentUnsub: Unsubscribe | null = null;
    const authUnsub = onAuthStateChanged(auth, (user) => {
      if (currentUnsub) {
        currentUnsub();
        currentUnsub = null;
      }
      if (user && !user.isAnonymous) {
        try {
          const colRef = collection(db, 'publicBadges');
          currentUnsub = onSnapshot(colRef, (snap) => {
            const result: Record<string, PublicBadge> = {};
            snap.forEach(d => {
              result[d.id] = d.data() as PublicBadge;
            });
            callback(result);
          }, () => callback({}));
        } catch {
          callback({});
        }
      } else {
        callback({});
      }
    });

    return () => {
      if (currentUnsub) currentUnsub();
      authUnsub();
    };
  }
}
