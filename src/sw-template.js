// Loomings service worker. Emitted by the loomingsServiceWorker() plugin in
// vite.config.js, which fills in the version, the base path and the list of
// built assets at build time. Not registered in dev.
//
// Strategy: navigations are network-first (a deploy shows up on the next
// online load) with the cached shell as the offline fallback; everything
// else under the app is cache-first, since build assets are content-hashed.
const VERSION = '__VERSION__';
const CACHE = 'loomings-' + VERSION;
const BASE = '__BASE__';
const PRECACHE = __ASSETS__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('loomings-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const writeCache = async (request, response) => {
  try {
    const cache = await caches.open(CACHE);
    await cache.put(request, response);
  } catch {
    // A cache write must not prevent a successful network response.
  }
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isApp = url.pathname === '/app' || url.pathname.startsWith(BASE);
  if (url.origin !== self.location.origin || !isApp) return;

  if (req.mode === 'navigate') {
    // A licence file under the app is a navigation too. Only the shell goes
    // into the shell's place.
    const isShell = url.pathname === BASE || url.pathname === BASE + 'index.html';
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && isShell) event.waitUntil(writeCache(BASE, res.clone()));
          return res;
        })
        .catch(() => caches.match(BASE))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) event.waitUntil(writeCache(req, res.clone()));
      return res;
    }))
  );
});
