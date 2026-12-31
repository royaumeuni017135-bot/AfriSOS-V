// Service worker de l'Espace Pro (portée limitée à /espace-pro). Même principe que founder-sw.js.
// Il ne met en cache AUCUNE donnée privée : seulement la coquille de la page.
const CACHE_NAME = 'afrisos-pro-v2';
const SHELL = ['/espace-pro', '/index.html', '/pro-manifest.json', '/icons/pro-icon-192.png', '/icons/pro-icon-512.png'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL).catch(() => undefined)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((n) => (n !== CACHE_NAME && n.startsWith('afrisos-pro-') ? caches.delete(n) : undefined))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.protocol.startsWith('http')) return;
  // Jamais d'interception des appels de données, de la base ou des fichiers de développement.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/src/') || url.hostname.includes('firebase') || url.hostname.includes('googleapis')) return;
  // Pages : toujours le réseau d'abord ; hors ligne, on rend la coquille de la page.
  if (event.request.mode === 'navigate' && url.pathname.startsWith('/espace-pro')) {
    event.respondWith(fetch(event.request).catch(() => caches.match('/index.html')));
  }
});

self.addEventListener('message', (event) => {
  if (event.data && (event.data.action === 'skipWaiting' || event.data.type === 'SKIP_WAITING')) self.skipWaiting();
});
