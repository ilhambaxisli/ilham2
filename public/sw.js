const SHELL_CACHE = 'endirim-shell-v2';
const ASSET_CACHE = 'endirim-assets-v2';
const PRECACHE_URLS = [
  '/',
  '/site.webmanifest',
  '/favicon-48x48.png',
  '/favicon-96x96.png',
  '/favicon-192x192.png',
  '/favicon-512x512.png',
  '/apple-touch-icon.png',
  '/badge-96x96.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, ASSET_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (validCaches.has(key) ? Promise.resolve(true) : caches.delete(key)))
        )
      )
      .then(() => self.clients.claim())
  );
});

const staleWhileRevalidate = async (event, cacheName, request, fallbackKey) => {
  const cache = await caches.open(cacheName);
  const cached = (await cache.match(request)) || (fallbackKey ? await cache.match(fallbackKey) : undefined);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === 'opaque')) {
        const keyToStore = fallbackKey || request;
        cache.put(keyToStore, response.clone()).catch(() => undefined);
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(networkPromise);
    return cached;
  }

  const networkResponse = await networkPromise;
  if (networkResponse) return networkResponse;
  return new Response('', { status: 504, statusText: 'Offline' });
};

const cacheFirst = async (cacheName, request) => {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && (response.ok || response.type === 'opaque')) {
    cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept Vite dev internals or backend/Supabase API & realtime calls
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/api/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  const isSupabaseHost = url.hostname.endsWith('supabase.co');
  const isSupabasePublicAsset = isSupabaseHost && url.pathname.includes('/storage/v1/object/public/');
  if (isSupabaseHost && !isSupabasePublicAsset) {
    return;
  }

  // App navigation shell
  if (request.mode === 'navigate') {
    const isDevHost =
      self.location.hostname === 'localhost' || self.location.hostname.endsWith('.run.app');
    if (isDevHost) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const clone = response.clone();
              caches.open(SHELL_CACHE).then((cache) => cache.put('/', clone)).catch(() => undefined);
            }
            return response;
          })
          .catch(async () => {
            const cache = await caches.open(SHELL_CACHE);
            return (await cache.match('/')) || new Response('', { status: 504, statusText: 'Offline' });
          })
      );
      return;
    }

    event.respondWith(staleWhileRevalidate(event, SHELL_CACHE, request, '/'));
    return;
  }

  // Immutable hashed Vite bundles in production
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(ASSET_CACHE, request));
    return;
  }

  const isLocalStatic =
    url.origin === self.location.origin &&
    /\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|css|webmanifest)$/i.test(url.pathname);
  const isTrustedCdn =
    url.hostname === 'cdn.tailwindcss.com' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'cdnjs.cloudflare.com';

  if (isLocalStatic || isTrustedCdn || isSupabasePublicAsset) {
    event.respondWith(staleWhileRevalidate(event, ASSET_CACHE, request));
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'endirim.net',
    body: 'Yeni endirimlər əlavə olundu!',
    url: '/',
    tag: 'endirim-push',
    icon: '/favicon-192x192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.trim() : payload.body,
          url: typeof parsed.url === 'string' && parsed.url.trim() ? parsed.url.trim() : payload.url,
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag.trim() : payload.tag,
          icon: typeof parsed.icon === 'string' && parsed.icon.trim() ? parsed.icon.trim() : payload.icon,
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text && text.trim()) {
          payload.body = text.trim();
        }
      } catch {
        // Fallback to default payload
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: '/badge-96x96.png',
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (typeof client.postMessage === 'function') {
            client.postMessage({ type: 'ENDIRIM_NOTIFICATION_NAVIGATE', url: rawUrl });
            return client.focus();
          }
          if (client.url !== targetUrl && 'navigate' in client) {
            return client.navigate(targetUrl).then((navigated) => (navigated ? navigated.focus() : client.focus()));
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
