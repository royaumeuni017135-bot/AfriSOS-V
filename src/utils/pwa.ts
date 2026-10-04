/// <reference types="vite/client" />

export interface VersionData {
  version: string;
  buildTime: string;
  message: string;
}

let waitingWorker: ServiceWorker | null = null;
let isRefreshing = false;
let isRegistered = false;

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
    
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!isRefreshing) {
        isRefreshing = true;
        window.location.reload();
      }
    });
  } else {
    console.warn('[PWA] Service Workers are not supported in this browser environment.');
  }
}

export async function fetchLatestVersionData(): Promise<VersionData | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.log('[PWA] Version check failed (offline mode):', err);
  }
  return null;
}

export function applyVersionUpdate(): void {
  if (waitingWorker) {
    waitingWorker.postMessage({ action: 'skipWaiting' });
  } else {
    window.location.reload();
  }
}
