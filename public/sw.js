const SHELL_CACHE = 'endirim-shell-v3';
const ASSET_CACHE = 'endirim-assets-v2';
const IMAGE_CACHE = 'endirim-images-v1';
const PUSH_META_CACHE = 'endirim-push-meta-v1';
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
  const validCaches = new Set([SHELL_CACHE, ASSET_CACHE, IMAGE_CACHE, PUSH_META_CACHE]);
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
  const isExternalProductOrLogoImage =
    request.destination === 'image' ||
    url.hostname.endsWith('.bing.net') ||
    isSupabasePublicAsset;

  if (isExternalProductOrLogoImage && !isLocalStatic) {
    event.respondWith(cacheFirst(IMAGE_CACHE, request));
    return;
  }

  if (isLocalStatic || isTrustedCdn) {
    event.respondWith(staleWhileRevalidate(event, ASSET_CACHE, request));
  }
});

self.addEventListener('push', (event) => {
  const uniqueFallbackTag = `endirim-push-${Date.now()}`;
  let payload = {
    title: 'endirim.net',
    body: 'Yeni endirimlər əlavə olundu!',
    url: '/',
    tag: uniqueFallbackTag,
    icon: '/favicon-192x192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        const parsedTag =
          typeof parsed.tag === 'string' && parsed.tag.trim() && parsed.tag.trim() !== 'endirim-push'
            ? parsed.tag.trim()
            : uniqueFallbackTag;
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.trim() : payload.body,
          url: typeof parsed.url === 'string' && parsed.url.trim() ? parsed.url.trim() : payload.url,
          tag: parsedTag,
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
    self.registration
      .showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon,
        badge: '/badge-96x96.png',
        tag: payload.tag,
        renotify: true,
        silent: false,
        vibrate: [200, 100, 200],
        timestamp: Date.now(),
        data: { url: payload.url },
      })
      .catch(() =>
        self.registration.showNotification(payload.title, {
          body: payload.body,
          data: { url: payload.url },
        })
      )
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const metaCache = await caches.open(PUSH_META_CACHE);
        const metaRes = await metaCache.match('/__push_meta');
        const meta = metaRes ? await metaRes.json().catch(() => null) : null;

        let newSub = event.newSubscription || null;
        if (!newSub) {
          const appKey = event.oldSubscription?.options?.applicationServerKey;
          if (appKey) {
            newSub = await self.registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: appKey,
            });
          } else if (meta?.publicKey) {
            const padding = '='.repeat((4 - (meta.publicKey.length % 4)) % 4);
            const base64 = (meta.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(base64);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
            newSub = await self.registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: bytes.buffer,
            });
          }
        }

        if (!newSub || !meta?.supabaseUrl || !meta?.supabaseKey) return;
        const json = newSub.toJSON();
        const p256dh = json?.keys?.p256dh;
        const auth = json?.keys?.auth;
        if (!newSub.endpoint || !p256dh || !auth) return;

        await fetch(`${meta.supabaseUrl}/rest/v1/rpc/upsert_push_subscription`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: meta.supabaseKey,
            Authorization: `Bearer ${meta.supabaseKey}`,
          },
          body: JSON.stringify({
            p_endpoint: newSub.endpoint,
            p_p256dh: p256dh,
            p_auth: auth,
            p_user_agent: meta.userAgent || null,
            p_market_ids: meta.marketIds === undefined ? null : meta.marketIds,
            p_tomorrow_alerts: meta.tomorrowAlerts ?? true,
            p_is_standalone: Boolean(meta.isStandalone),
          }),
        });
      } catch {
        // Ignore background subscription rotation errors; client re-syncs on next open
      }
    })()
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
