import { documentsUrl, parsePost, sheetUrl } from '../posts.js';
import { fetchGoogle } from './auth.js';
import { atomFeed } from './atom.xml.js';
import { jsonFeed } from './feed.json.js';

const fresh = 'public, max-age=60';
const staleOnError = `${fresh}, stale-if-error=2592000`;

function cache(response, isIndex = false) {
  response.headers.set('Cache-Control', fresh);
  // A stale index can send a reader following a new link to the 404 page.
  response.headers.set('Cloudflare-CDN-Cache-Control', isIndex
    ? staleOnError
    : `${staleOnError}, stale-while-revalidate=2592000`);
  return response;
}

export function error(status, headers = {}) {
  return new Response(null, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

async function googleJson(query, env) {
  const upstream = await fetchGoogle(query, env);
  if (!upstream.ok) return error(upstream.status);

  if (query === sheetUrl) {
    const sheet = await upstream.json();
    if (!Array.isArray(sheet.values) || !sheet.values.every(Array.isArray)) return error(502);
    return cache(Response.json(sheet), true);
  }

  return cache(new Response(upstream.body, { headers: { 'Content-Type': 'application/json' } }));
}

export async function api(url, env, ctx) {
  let documentId;
  if (url.pathname === '/api') {
    let query;
    try {
      query = decodeURIComponent(url.search.slice(1));
    } catch {
      return error(400);
    }

    if (query === sheetUrl) return googleJson(sheetUrl, env);
    if (!query.startsWith(documentsUrl)) return error(400);
    documentId = query.slice(documentsUrl.length);
    if (!/^[\w-]+$/.test(documentId)) return error(400);
  }

  // Both feeds and the document allowlist reuse the cached homepage index.
  const index = await ctx.exports.default.fetch(new URL(`/api?${sheetUrl}`, url));
  if (!index.ok) return error(index.status);

  const { values } = await index.json();
  if (documentId) {
    if (!values.some(row => row[2] === documentId)) return error(404);
    return googleJson(documentsUrl + documentId, env);
  }

  const posts = values.map(row => {
    const post = parsePost(row);
    const url = `https://ardislu.dev${post.path}`;
    const summary = `<p>${post.description}</p><a href="${url}">${post.linkText}</a>`;
    return { ...post, url, summary };
  });
  return cache(url.pathname === '/atom.xml' ? atomFeed(posts) : jsonFeed(posts));
}
