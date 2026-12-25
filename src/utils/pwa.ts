/// <reference types="vite/client" />
import { APP_COMMIT } from '../config/appVersion';

export interface VersionData {
  version: string;
  buildTime: string;
  commit?: string;
  message?: string;
}

let waitingWorker: ServiceWorker | null = null;
let isRefreshing = false;
let isRegistered = false;
let hasControllerChangeListener = false;

export const PWA_DISMISSED_STORAGE_KEY = 'afrisos_pwa_install_dismissed_permanently_v1';
export const PWA_LEGACY_BANNER_DISMISSED_KEY = 'afrisos_pwa_banner_dismissed';
export const PWA_INSTALLED_STORAGE_KEY = 'afrisos_pwa_installed_v2';
export const PWA_LEGACY_DISMISS_DATA_KEY = 'afrisos_pwa_dismiss_data_v2';
export const PWA_DISMISS_SYNC_EVENT = 'afrisos:pwa-install-dismissed';
export const AFRISOS_NOTIFIED_COMMIT_KEY = 'afrisos_notified_commit';

export function isStandaloneModeSync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const isStandaloneMedia = window.matchMedia('(display-mode: standalone)').matches;
    const isFullscreenMedia = window.matchMedia('(display-mode: fullscreen)').matches;
    const isMinimalUiMedia = window.matchMedia('(display-mode: minimal-ui)').matches;
    const isIosStandalone = (window.navigator as any).standalone === true;
    return Boolean(isStandaloneMedia || isFullscreenMedia || isMinimalUiMedia || isIosStandalone);
  } catch {
    return false;
  }
}

export function isPwaInstallDismissedSync(): boolean {
  if (typeof window === 'undefined') return true;
  if (isStandaloneModeSync()) return true;
  try {
    if (localStorage.getItem(PWA_DISMISSED_STORAGE_KEY) === 'true') return true;
    if (localStorage.getItem(PWA_LEGACY_BANNER_DISMISSED_KEY) === 'true') return true;
    if (localStorage.getItem(PWA_INSTALLED_STORAGE_KEY) === 'true') return true;
    const legacyRaw = localStorage.getItem(PWA_LEGACY_DISMISS_DATA_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (parsed && (parsed.count >= 1 || parsed.lastDismissed > 0)) {
        return true;
      }
    }
  } catch {
    return true;
  }
  return false;
}

export function dismissPwaInstallPermanently(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PWA_DISMISSED_STORAGE_KEY, 'true');
    localStorage.setItem(PWA_LEGACY_BANNER_DISMISSED_KEY, 'true');
  } catch {
    // Ignore storage quota / privacy errors
  }
  try {
    window.dispatchEvent(new CustomEvent(PWA_DISMISS_SYNC_EVENT));
  } catch {
    // Ignore
  }
}

export function markPwaInstalledPermanently(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, 'true');
    localStorage.setItem(PWA_DISMISSED_STORAGE_KEY, 'true');
    localStorage.setItem(PWA_LEGACY_BANNER_DISMISSED_KEY, 'true');
  } catch {
    // Ignore storage quota / privacy errors
  }
  try {
    window.dispatchEvent(new CustomEvent(PWA_DISMISS_SYNC_EVENT));
  } catch {
    // Ignore
  }
}

function attachControllerChangeListener(requirePriorController: boolean, hadControllerBeforeRegister: boolean): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || hasControllerChangeListener) {
    return;
  }
  hasControllerChangeListener = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (requirePriorController && !hadControllerBeforeRegister && !waitingWorker) {
      return;
    }
    if (!isRefreshing) {
      isRefreshing = true;
      window.location.reload();
    }
  });
}

export function registerServiceWorker(): void {
  if (isRegistered) return;
  isRegistered = true;

  // In development mode, ensure no service worker intercepts dev server requests or serves stale bundles
  if (import.meta.env.DEV) {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          registration.unregister();
        }
      });
    }
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          caches.delete(key);
        }
      });
    }
    return;
  }

  if ('serviceWorker' in navigator) {
    const hadControllerBeforeRegister = Boolean(navigator.serviceWorker.controller);

    const doRegister = async () => {
      try {
        const isFounderRoute = window.location.pathname === '/The_Throne_Of_Sylvester_Founder';
        const swUrl = isFounderRoute ? '/founder-sw.js' : '/sw.js';
        const scope = isFounderRoute ? '/The_Throne_Of_Sylvester_Founder' : '/';

        console.log(`[PWA] Attempting to register ${isFounderRoute ? 'FOUNDER' : 'CITIZEN'} Service Worker`);
        const reg = await navigator.serviceWorker.register(swUrl, { scope, updateViaCache: 'none' });
        console.log('[PWA] Service Worker registered successfully with scope:', reg.scope);

        if (navigator.serviceWorker.controller) {
          console.log('[PWA] Page is actively controlled by Service Worker.');
        } else {
          console.log('[PWA] Service Worker registered, waiting for controller take-over.');
        }

        if (reg.waiting) {
          waitingWorker = reg.waiting;
          window.dispatchEvent(new CustomEvent('pwa-update-available'));
        }

        reg.addEventListener('updatefound', () => {
          const installingWorker = reg.installing;
          if (installingWorker) {
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  console.log('[PWA] New content available; please refresh.');
                  waitingWorker = installingWorker;
                  window.dispatchEvent(new CustomEvent('pwa-update-available'));
                } else {
                  console.log('[PWA] Content is cached for offline use.');
                }
              }
            });
          }
        });
      } catch (err) {
        console.error('[PWA] Service Worker registration failed with error:', err);
      }
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister);
    }

    attachControllerChangeListener(true, hadControllerBeforeRegister);
  } else {
    console.warn('[PWA] Service Workers are not supported in this browser environment.');
  }
}

export async function fetchLatestVersionData(): Promise<VersionData | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.log('[PWA] Version check failed (offline mode):', err);
  }
  return null;
}

export function dismissCommitUpdate(commit?: string): void {
  if (!commit) return;
  try {
    sessionStorage.setItem(AFRISOS_NOTIFIED_COMMIT_KEY, commit);
  } catch {
    // Ignore sessionStorage errors
  }
}

/**
 * Vérifie si un nouveau commit a réellement été déployé sur le serveur via /version.json.
 * Le bandeau reste proposé tant que la personne ne l'a pas fermé (la fermeture est mémorisée en sessionStorage).
 */
export async function checkForNewDeploy(currentCommit: string = APP_COMMIT): Promise<VersionData | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  if (!currentCommit || currentCommit === 'dev') {
    return null;
  }

  try {
    const res = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.commit !== 'string' || !data.commit.trim() || data.commit === 'dev') {
      return null;
    }

    const remoteCommit = data.commit.trim();
    if (remoteCommit === currentCommit) {
      return null;
    }

    try {
      const alreadyNotifiedCommit = sessionStorage.getItem(AFRISOS_NOTIFIED_COMMIT_KEY);
      // Mémorisé uniquement quand la personne ferme le bandeau (dismissCommitUpdate) :
      // sinon le bandeau, perdu lors d'un rechargement d'écran, ne revenait plus de la session.
      if (alreadyNotifiedCommit === remoteCommit) {
        return null;
      }
    } catch {
      // Ignore sessionStorage errors
    }

    return {
      version: data.version || '1.0.0',
      buildTime: data.buildTime || new Date().toISOString(),
      commit: remoteCommit,
      message: "Une nouvelle version d'AfriSOS est disponible"
    };
  } catch {
    return null;
  }
}

export async function applyVersionUpdate(): Promise<void> {
  if (isRefreshing) return;

  if (waitingWorker) {
    attachControllerChangeListener(false, true);
    waitingWorker.postMessage({ action: 'skipWaiting' });
    return;
  }

  isRefreshing = true;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    } catch {
      // Ignore cache deletion errors
    }
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function setWaitingWorkerForTests(worker: ServiceWorker | null): void {
  waitingWorker = worker;
}

export function resetPwaRefreshStateForTests(): void {
  waitingWorker = null;
  isRefreshing = false;
  hasControllerChangeListener = false;
}

