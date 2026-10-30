import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export type NavBarPosition = 'top' | 'bottom';
export type NavBarStyle = 'fixed' | 'floating';

export const NAV_CONFIG_STORAGE_KEY = 'afrisos_appconfig_navigation_v2';
export const NAV_STYLE_STORAGE_KEY = 'afrisos_appconfig_navigation_style_v1';
export const DEFAULT_NAV_BAR_POSITION: NavBarPosition = 'bottom';
export const DEFAULT_NAV_BAR_STYLE: NavBarStyle = 'fixed';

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

export function normalizeNavBarStyle(raw: unknown): NavBarStyle {
  if (raw === 'floating') return 'floating';
  if (raw === 'fixed') return 'fixed';
  return DEFAULT_NAV_BAR_STYLE;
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

export function getStoredUserBarStyle(): NavBarStyle | null {
  if (typeof window === 'undefined') return null;
  try {
    const cached = localStorage.getItem(NAV_STYLE_STORAGE_KEY);
    if (cached === 'floating') return 'floating';
    if (cached === 'fixed') return 'fixed';
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function getInitialNavBarStyle(): NavBarStyle {
  return getStoredUserBarStyle() || DEFAULT_NAV_BAR_STYLE;
}

export function setCachedNavBarPosition(position: NavBarPosition): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NAV_CONFIG_STORAGE_KEY, position);
  } catch {
    // Ignore storage write errors
  }
}

export function setCachedNavBarStyle(style: NavBarStyle): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NAV_STYLE_STORAGE_KEY, style);
  } catch {
    // Ignore storage write errors
  }
}

export const NavigationConfigService = {
  getInitialPosition: getInitialNavBarPosition,
  getInitialStyle: getInitialNavBarStyle,
  getStoredUserBarStyle,

  setUserBarPosition(barPosition: NavBarPosition): void {
    const normalized = normalizeNavBarPosition(barPosition);
    setCachedNavBarPosition(normalized);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afrisos:nav-bar-position-changed', {
          detail: { barPosition: normalized }
        })
      );
    }
  },

  setUserBarStyle(barStyle: NavBarStyle): void {
    const normalized = normalizeNavBarStyle(barStyle);
    setCachedNavBarStyle(normalized);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afrisos:nav-bar-style-changed', {
          detail: { barStyle: normalized }
        })
      );
    }
  },

  subscribeBarStyle(callback: (style: NavBarStyle) => void): () => void {
    const initial = getStoredUserBarStyle();
    if (initial) {
      callback(initial);
    }

    const handleLocalStyleEvent = (e: Event) => {
      const custom = e as CustomEvent<{ barStyle?: NavBarStyle }>;
      if (custom.detail?.barStyle) {
        callback(normalizeNavBarStyle(custom.detail.barStyle));
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('afrisos:nav-bar-style-changed', handleLocalStyleEvent);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('afrisos:nav-bar-style-changed', handleLocalStyleEvent);
      }
    };
  },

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
          // Si l'utilisateur a déjà défini son choix localement, le conserver en priorité
          try {
            const localChoice = localStorage.getItem(NAV_CONFIG_STORAGE_KEY);
            if (localChoice === 'bottom' || localChoice === 'top') {
              callback(localChoice);
              return;
            }
          } catch {
            // Ignore storage read errors
          }

          if (snap.exists()) {
            const data = snap.data() as Record<string, unknown>;
            if (data?.userDefaultOverride === true) {
              const pos = normalizeNavBarPosition(data);
              setCachedNavBarPosition(pos);
              callback(pos);
              return;
            }
          }
          callback(getInitialNavBarPosition());
        },
        () => {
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
    try {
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
    } catch {
      // Le citoyen standard conserve son choix local même sans écriture Firestore
    }
  }
};
