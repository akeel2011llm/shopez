// ShopEz service worker.
//
// Scope: the app shell and static assets only. It must never hold anything
// account-specific. Supabase auth, REST, storage, realtime and function
// responses carry tokens and private data, so they are never intercepted or
// cached, and neither is any cross-origin request except public font files.

const CACHE_NAME = 'shopez-v2';
const SHELL = ['/', '/index.html', '/manifest.json', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
const NEVER_CACHE_PATHS = ['/auth/v1/', '/rest/v1/', '/storage/v1/', '/realtime/', '/functions/v1/', '/graphql/v1/'];
const IMMUTABLE_PREFIXES = ['/assets/', '/icons/', '/illustrations/'];

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    SHELL.map(async (path) => {
      try {
        const response = await fetch(path, { cache: 'reload' });
        if (response.ok) await cache.put(path, response);
      } catch {
        // A missing shell entry must not block installation.
      }
    }),
  );
}

async function clearAllCaches() {
  const names = await caches.keys();
  await Promise.all(names.map((name) => caches.delete(name)));
}

function isCacheable(response) {
  if (!response || !response.ok || response.type === 'opaque') return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  return !cacheControl.includes('no-store') && !cacheControl.includes('private');
}

async function store(request, response) {
  if (!isCacheable(response)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'CLEAR_CACHES') {
    event.waitUntil(clearAllCaches());
  } else if (type === 'PRECACHE_SHELL') {
    event.waitUntil(precacheShell());
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers.has('authorization')) return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (NEVER_CACHE_PATHS.some((path) => url.pathname.includes(path))) return;
  if (!sameOrigin && !FONT_HOSTS.has(url.hostname)) return;

  const isNavigation = request.mode === 'navigate';

  // Page loads: network first, the cached shell when offline. Only the shell is
  // stored, so a deep link never puts a user-specific URL in the cache.
  if (isNavigation) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname === '/') event.waitUntil(store('/', response.clone()));
          return response;
        })
        .catch(async () => (await caches.match('/index.html')) || (await caches.match('/')) || Response.error()),
    );
    return;
  }

  // Fingerprinted bundles, icons and artwork: cache first.
  const isStatic =
    !sameOrigin ||
    IMMUTABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    url.pathname === '/manifest.json';
  if (isStatic) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            event.waitUntil(store(request, response.clone()));
            return response;
          }),
      ),
    );
  }
  // Anything else same-origin is left to the network.
});
