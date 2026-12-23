addEventListener('install', event => event.waitUntil(skipWaiting()));
addEventListener('activate', event => {
  event.waitUntil(Promise.all([caches.delete('v6'), clients.claim()]));
});

addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) {
    return;
  }

  // Only use stale browser cache entries when the network is unavailable.
  event.respondWith(fetch(request).catch(() =>
    fetch(request, { mode: 'same-origin', cache: 'only-if-cached' })
  ));
});
