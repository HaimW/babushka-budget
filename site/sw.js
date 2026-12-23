// Keeps one complete set of the app's files, so it opens without internet and never mixes versions.
// VERSION is a fingerprint of those files. After changing any of them run `npm run stamp` (tested).
const VERSION = 'a0b28bc3f385';
const FILES = [
  'index.html', 'style.css', 'main.js', 'backup.js', 'budget.js', 'money.js', 'offline.js',
  'report.js', 'sound.js', 'store.js', 'text.js', 'xlsx.js',
];

// Other sites share this address and its caches: touch only names that start like this.
const PREFIX = 'babushka-budget-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // The version in the address gets past any older copy kept along the way.
    await Promise.all(FILES.map(async (file) => {
      const response = await fetch(`${file}?v=${VERSION}`, { cache: 'reload' });
      if (!response.ok) throw new Error(`${file}: ${response.status}`);
      await cache.put(file, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true });
    return kept ?? fetch(request);
  })());
});
