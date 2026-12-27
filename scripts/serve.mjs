// @ts-check
/**
 * Mawid scheduler: a small static file server for the browser tests, the bench and the demos.
 * Serves the repository root as it is (no transforms), so pages load exactly what ships.
 * No dependencies: node:http only. Not part of the package.
 *
 *   node scripts/serve.mjs [--port 4173] [--root .]      (npm run serve)
 *   then open http://localhost:4173/examples/index.html
 *
 * Playwright (playwright.config.js) and the bench (bench/run.mjs) start it by themselves.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { resolve, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.ts': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};

/**
 * **CREATE THE STATIC SERVER**
 * @description A server for the files under `root`. A path outside `root` is refused (403),
 *   a missing file is 404, a folder serves its index.html. Only GET and HEAD.
 * @param {string} root  the folder to serve
 * @return {import('node:http').Server}
 * @author Alaaldeen Hammad
 */
export function createStaticServer(root) {
  const base = resolve(root);
  return createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
    let path;
    try { path = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    let file = resolve(join(base, path));
    if (file !== base && !file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
    try {
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const st = statSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size, 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(file).pipe(res);
    } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found'); }
  });
}

// run as a script
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (/** @type {string} */ name, /** @type {string} */ def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
  const port = Number(arg('--port', process.env.PORT || '4173'));
  const root = arg('--root', resolve(fileURLToPath(import.meta.url), '../..'));
  createStaticServer(root).listen(port, '127.0.0.1', () => console.log(`Mawid static server: http://localhost:${port}/ (root ${resolve(root)})`));
}
