// Cache-first service worker. The cache name IS the release version:
// bump it together with js/version.js. test/precache.test.mjs fails the
// build if this list ever drifts from the real file tree.
const CACHE = 'lk-v1.0.0';

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/theme.css',
  'css/main.css',
  'css/components.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/main.js',
  'js/version.js',
  'js/core/constants.js',
  'js/core/envelopes.js',
  'js/core/keyer.js',
  'js/core/learning.js',
  'js/core/morse.js',
  'js/core/replyJudge.js',
  'js/core/rng.js',
  'js/core/save.js',
  'js/core/session.js',
  'js/core/timing.js',
  'js/data/messages.js',
  'js/browser/audio.js',
  'js/browser/clock.js',
  'js/browser/dom.js',
  'js/browser/flags.js',
  'js/browser/haptics.js',
  'js/browser/scene.js',
  'js/browser/selftest.js',
  'js/browser/storage.js',
  'js/browser/toast.js',
  'js/browser/transmit.js',
  'js/browser/viewport.js',
  'js/browser/canvas/beam.js',
  'js/browser/canvas/particles.js',
  'js/browser/canvas/renderer.js',
  'js/browser/canvas/sea.js',
  'js/browser/canvas/ship.js',
  'js/browser/canvas/trail.js',
  'js/browser/canvas/whale.js',
  'js/browser/scenes/author.js',
  'js/browser/scenes/dawn.js',
  'js/browser/scenes/drawer.js',
  'js/browser/scenes/journal.js',
  'js/browser/scenes/play.js',
  'js/browser/scenes/reply.js',
  'js/browser/scenes/settings.js',
  'js/browser/scenes/title.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== CACHE && key.startsWith('lk-')) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

// Updates apply only when the page asks (the "new tide" toast); an
// automatic reload would tear down a live watch.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cached = await caches.match(event.request, { ignoreSearch: true });
      if (cached) return cached;
      try {
        return await fetch(event.request);
      } catch (err) {
        if (event.request.mode === 'navigate') {
          const index = await caches.match('index.html');
          if (index) return index;
        }
        return Response.error();
      }
    })()
  );
});
