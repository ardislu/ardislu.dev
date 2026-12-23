import { api } from './api.js';
import { atomFeed } from './atom.xml.js';
import { jsonFeed } from './feed.json.js';
import { fetchGoogle } from './auth.js';

const sheetUrl = 'https://sheets.googleapis.com/v4/spreadsheets/1pfGF8yBu3D0GPTezygLuzu3Cif8SkjhtG98nL-czlhc/values/B3:I';

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET') return env.ASSETS.fetch(request);

    const url = new URL(request.url);
    if (url.pathname === '/api') return api(url, env, ctx);
    if (url.pathname === '/atom.xml' || url.pathname === '/feed.json') {
      const { values } = await fetchGoogle(sheetUrl, env).then(r => r.json());
      return url.pathname === '/atom.xml' ? atomFeed(values) : jsonFeed(values);
    }
    if (url.pathname === '/errors/NotFound') {
      const page = await env.ASSETS.fetch(new URL('/errors/404', url));
      return new Response(page.body, { status: 404, headers: page.headers });
    }

    return env.ASSETS.fetch(request);
  }
};
