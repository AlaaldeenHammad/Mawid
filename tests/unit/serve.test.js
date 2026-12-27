/**
 * Mawid scheduler: the static test server (scripts/serve.mjs) serves files with their types,
 * folders by index.html, and refuses anything outside its root.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createStaticServer } from '../../scripts/serve.mjs';

/** @type {string} */ let dir;
/** @type {import('node:http').Server} */ let server;
/** @type {number} */ let port;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'mawid-serve-'));
  mkdirSync(join(dir, 'site', 'sub'), { recursive: true });
  writeFileSync(join(dir, 'secret.txt'), 'outside');
  writeFileSync(join(dir, 'site', 'a.js'), 'export const a = 1;');
  writeFileSync(join(dir, 'site', 'sub', 'index.html'), '<p>hi</p>');
  server = createStaticServer(join(dir, 'site'));
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  port = /** @type {any} */ (server.address()).port;
});
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

/**
 * a raw request (no URL normalisation, so ../ reaches the server as sent)
 * @param {string} path
 * @param {string} [method]
 * @return {Promise<{ status: number, type: string, body: string }>}
 */
const get = (path, method = 'GET') => new Promise((ok, fail) => {
  const req = request({ host: '127.0.0.1', port, path, method }, res => {
    let body = ''; res.on('data', c => { body += c; });
    res.on('end', () => ok({ status: res.statusCode || 0, type: String(res.headers['content-type'] || ''), body }));
  });
  req.on('error', fail); req.end();
});

describe('static server', () => {
  it('serves a module with a JavaScript type', async () => {
    const r = await get('/a.js');
    expect(r.status).toBe(200);
    expect(r.type).toMatch(/^text\/javascript/);
    expect(r.body).toBe('export const a = 1;');
  });
  it('serves a folder by its index.html', async () => {
    const r = await get('/sub/');
    expect(r.status).toBe(200);
    expect(r.type).toMatch(/^text\/html/);
  });
  it('answers 404 for a missing file and 405 for other methods', async () => {
    expect((await get('/nope.js')).status).toBe(404);
    expect((await get('/a.js', 'POST')).status).toBe(405);
  });
  it('never serves a file outside its root', async () => {
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/sub/../../secret.txt', '/%2e%2e%2fsecret.txt']) {
      const r = await get(p);
      expect([403, 404], p).toContain(r.status);
      expect(r.body).not.toContain('outside');
    }
  });
});
