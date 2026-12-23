import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createServer } from 'vite';
import worker from '../functions/index.js';
import { sheetUrl } from '../posts.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const preload = /<link\b[^>]*\bas="fetch"[^>]*\bhref="([^"]+)"/;
const indexPath = html.match(preload)[1];
const docPath = '/api?https://docs.googleapis.com/v1/documents/';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const env = { EMAIL: 'test@example.org', PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }) };

function request(path, method = 'GET') {
  const req = new Request(new URL(path, 'https://example.org'), { method });
  return worker.fetch(req, env, { exports: { default: { fetch: request } } });
}

function mockGoogle(t) {
  return t.mock.method(globalThis, 'fetch', async url => {
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'token' });
    if (url === sheetUrl) {
      return Response.json({ values: [['A & B', 'Summary', 'abc', 'Read', '/post', '2026-01-01', '2026-02-01', 'a, "b"']] });
    }
    assert.equal(url, 'https://docs.googleapis.com/v1/documents/abc');
    return Response.json({ documentId: 'abc' });
  });
}

test('Vite preserves the nested Sheets URL in the preload', async t => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null, preTransformRequests: false },
    optimizeDeps: { noDiscovery: true }
  });
  t.after(() => vite.close());
  const served = await vite.transformIndexHtml('/index.html', html);
  assert.equal(indexPath, `/api?${sheetUrl}`);
  assert.equal(served.match(preload)?.[1], indexPath);
});

test('only the edge can serve stale posts and feeds during refresh', async t => {
  mockGoogle(t);
  for (const path of [indexPath, docPath + 'abc', '/atom.xml', '/feed.json']) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=60');
    const edge = response.headers.get('Cloudflare-CDN-Cache-Control');
    assert.match(edge, /max-age=60\b/);
    assert.match(edge, /stale-if-error=2592000/);
    assert.equal(edge.includes('stale-while-revalidate=2592000'), path !== indexPath);
  }
});

test('the Worker never fetches unpublished documents', async t => {
  const google = mockGoogle(t);
  const unpublished = await request(docPath + 'private');
  assert.equal(unpublished.status, 404);
  assert.equal(unpublished.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(google.mock.calls.map(call => call.arguments[0]), ['https://oauth2.googleapis.com/token', sheetUrl]);
});

test('both feeds preserve titles, tags and links from the shared index', async t => {
  mockGoogle(t);
  const atom = await (await request('/atom.xml')).text();
  assert.ok(atom.includes('<title>A &amp; B</title>'));
  assert.ok(atom.includes('<category term="&quot;b&quot;"/>'));
  assert.ok(atom.includes('<link href="https://ardislu.dev/post"/>'));
  const { items } = await (await request('/feed.json')).json();
  assert.equal(items[0].title, 'A & B');
  assert.equal(items[0].url, 'https://ardislu.dev/post');
  assert.deepEqual(items[0].tags, ['a', '"b"']);
});

test('invalid requests and Google failures stay out of both caches', async t => {
  const google = t.mock.method(globalThis, 'fetch', async url =>
    url === 'https://oauth2.googleapis.com/token'
      ? Response.json({ access_token: 'token' })
      : new Response('Upstream error', { status: 503 })
  );

  async function check(path, status, method) {
    const response = await request(path, method);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.has('Cloudflare-CDN-Cache-Control'), false);
    assert.equal(await response.text(), '');
  }

  await check('/api?%xx', 400);
  await check('/api?https://example.org', 400);
  await check(docPath + 'abc?fields=body', 400);
  await check(indexPath, 405, 'POST');
  assert.equal(google.mock.callCount(), 0);
  await check(indexPath, 503);
  await check('/feed.json', 503);
  google.mock.mockImplementation(async url => url === sheetUrl ? Response.json({}) : Response.json({ access_token: 'token' }));
  await check(indexPath, 502);
  t.mock.method(console, 'error', () => {});
  google.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await check(indexPath, 502);
});
