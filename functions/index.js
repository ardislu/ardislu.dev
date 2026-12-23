import { api, error } from './api.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (['/api', '/atom.xml', '/feed.json'].includes(url.pathname)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return error(405, { Allow: 'GET, HEAD' });
      }
      try {
        return await api(url, env, ctx);
      } catch (cause) {
        console.error('Failed to load blog content.', cause);
        return error(502);
      }
    }
    if (url.pathname === '/errors/NotFound') {
      const page = await env.ASSETS.fetch(new URL('/errors/404', url));
      const response = new Response(page.body, { status: 404, headers: page.headers });
      response.headers.set('Cache-Control', 'no-store');
      return response;
    }

    return env.ASSETS.fetch(request);
  }
};
