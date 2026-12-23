import { fetchGoogle } from './auth.js';

export async function api(url, env, ctx) {
  let queryUrl;
  try {
    queryUrl = new URL(decodeURIComponent(url.search.slice(1)));
  } catch {
    return new Response('Invalid query URL.', { status: 400 });
  }

  if (queryUrl.protocol !== 'https:' || !['sheets.googleapis.com', 'docs.googleapis.com'].includes(queryUrl.host)) {
    return new Response('Expected an HTTPS URL for sheets.googleapis.com or docs.googleapis.com.', { status: 400 });
  }

  const responsePromise = fetchGoogle(queryUrl, env)
    .then(r => r.blob())
    .then(b => new Response(b, { // Remove extra response headers which may interfere with cache
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'max-age=2592000' // = 60*60*24*30 (i.e., 30 days in seconds)
      }
    }));
  const cachedResponse = await caches.default.match(queryUrl);
  if (cachedResponse) {
    ctx.waitUntil(responsePromise.then(response => caches.default.put(queryUrl, response)));
    return cachedResponse;
  }
  else {
    const response = await responsePromise;
    ctx.waitUntil(caches.default.put(queryUrl, response.clone()));
    return response;
  }
}
