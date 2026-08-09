/// <reference types="vite/client" />

export interface VersionData {
  version: string;
  buildTime: string;
  message: string;
}

export function registerServiceWorker(): void {
  if ('serviceWorker' in navigator) {
    const doRegister = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
        console.log('[PWA] Service Worker registered with scope:', reg.scope);

        // Listen for updates
        reg.onupdatefound = () => {
          const installingWorker = reg.installing;
          if (installingWorker) {
            installingWorker.onstatechange = () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New content available; please refresh.');
              }
            };
          }
        };
      }).catch((err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      });
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister);
    }
  }
}

export async function checkAppVersion(currentVersion: string = '1.0.0'): Promise<{ hasUpdate: boolean; latestVersion?: VersionData }> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`);
    if (!res.ok) return { hasUpdate: false };
    const data: VersionData = await res.json();
    if (data.version && data.version !== currentVersion) {
      return { hasUpdate: true, latestVersion: data };
    }
  } catch (err) {
    console.log('[PWA] Version check failed (offline mode):', err);
  }
  return { hasUpdate: false };
}

export async function applyVersionUpdate(): Promise<void> {
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
  }
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const reg of regs) {
      await reg.unregister();
    }
  }
  window.location.reload();
}
