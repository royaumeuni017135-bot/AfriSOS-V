import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export type NavBarPosition = 'top' | 'bottom';

export const NAV_CONFIG_STORAGE_KEY = 'afrisos_appconfig_navigation_v1';
export const DEFAULT_NAV_BAR_POSITION: NavBarPosition = 'top';

export function normalizeNavBarPosition(raw: unknown): NavBarPosition {
  if (raw === 'bottom') return 'bottom';
  if (raw === 'top') return 'top';
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (obj.barPosition === 'bottom' || obj.value === 'bottom' || obj.position === 'bottom') {
      return 'bottom';
    }
    if (obj.barPosition === 'top' || obj.value === 'top' || obj.position === 'top') {
      return 'top';
    }
  }
  return DEFAULT_NAV_BAR_POSITION;
}

export function getInitialNavBarPosition(): NavBarPosition {
  if (typeof window === 'undefined') return DEFAULT_NAV_BAR_POSITION;
  try {
    const cached = localStorage.getItem(NAV_CONFIG_STORAGE_KEY);
    if (cached === 'bottom') return 'bottom';
    if (cached === 'top') return 'top';
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_NAV_BAR_POSITION;
}

export function setCachedNavBarPosition(position: NavBarPosition): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NAV_CONFIG_STORAGE_KEY, position);
  } catch {
    // Ignore storage write errors
  }
}

export const NavigationConfigService = {
  getInitialPosition: getInitialNavBarPosition,

  subscribeBarPosition(callback: (position: NavBarPosition) => void): () => void {
    const initial = getInitialNavBarPosition();
    callback(initial);

    const handleLocalEvent = (e: Event) => {
      const custom = e as CustomEvent<{ barPosition?: NavBarPosition }>;
      if (custom.detail?.barPosition) {
        callback(normalizeNavBarPosition(custom.detail.barPosition));
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('afrisos:nav-bar-position-changed', handleLocalEvent);
    }

    if (!db) {
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('afrisos:nav-bar-position-changed', handleLocalEvent);
        }
      };
    }

    let unsubFirestore: (() => void) | null = null;
    try {
      const navDocRef = doc(db, 'appConfig', 'navigation');
      unsubFirestore = onSnapshot(
        navDocRef,
        (snap) => {
          if (snap.exists()) {
            const pos = normalizeNavBarPosition(snap.data());
            setCachedNavBarPosition(pos);
            callback(pos);
          } else {
            setCachedNavBarPosition(DEFAULT_NAV_BAR_POSITION);
            callback(DEFAULT_NAV_BAR_POSITION);
          }
        },
        () => {
          // En cas d'absence de document ou avant publication des règles pour les invités,
          // conserver la valeur en cache ou "top" par défaut sans clignotement.
          callback(getInitialNavBarPosition());
        }
      );
    } catch {
      callback(getInitialNavBarPosition());
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('afrisos:nav-bar-position-changed', handleLocalEvent);
      }
      if (unsubFirestore) {
        unsubFirestore();
      }
    };
  },

  async saveBarPosition(barPosition: NavBarPosition, updatedBy: string = 'founder'): Promise<void> {
    const normalized = normalizeNavBarPosition(barPosition);
    setCachedNavBarPosition(normalized);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afrisos:nav-bar-position-changed', {
          detail: { barPosition: normalized }
        })
      );
    }

    if (!db) return;
    const navDocRef = doc(db, 'appConfig', 'navigation');
    await setDoc(
      navDocRef,
      {
        barPosition: normalized,
        value: normalized,
        updatedAt: new Date().toISOString(),
        updatedBy
      },
      { merge: true }
    );
  }
};
