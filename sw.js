/* Santa Fe Hoy - offline shell only; actual content always from the network. */
const CACHE = 'sfh-offline-v1';
const PREFIX = 'sfh-offline-';
const OFFLINE = '/pwa/sin-conexion.html';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // In Cloudflare static routing, HTML URLs may redirect to their canonical extensionless path.
    // Request fresh bytes and store a new non-redirect response for safe offline navigation.
    const page = await fetch(OFFLINE, { cache: 'no-store' });
    if (!page.ok) throw new Error('Offline page unavailable');
    await cache.put(OFFLINE, new Response(await page.text(), {
      status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  // No caching of event feeds, climate APIs, ads, articles, images, or HTML. Leave those
  // requests to the browser; only a failed same-origin navigation gets the offline notice.
  if (req.method !== 'GET' || req.mode !== 'navigate' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      return await fetch(req, { cache: 'no-store' });
    } catch {
      const page = await caches.match(OFFLINE, { cacheName: CACHE });
      return page || new Response('No hay conexión. Volvé a intentarlo cuando recuperes internet.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
