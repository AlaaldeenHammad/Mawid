/**
 * Mawid release check (R6), after publishing: the version on npm and on the CDNs is the one
 * built here from the same tag.
 *
 *   node scripts/verify-published.mjs [version]      default: package.json's version
 *   MAWID_VERIFY_FROM=<file.tgz> node scripts/verify-published.mjs
 *                                    the same checks on a packed file, without the CDNs: the
 *                                    release workflow runs this before it publishes
 *
 *   1. npm: in an empty folder, `npm install @alaaldeen.hammad/mawid@<version>`; every export
 *      path resolves and imports (ESM) or requires (UMD); the files equal this build's dist/.
 *   2. CDNs: jsDelivr and unpkg serve the same bytes for the main files.
 * It retries for up to 10 minutes while the registry and the CDNs catch up. Run `npm run build`
 * first (the release workflow does). Then tests/e2e/cdn.spec.js loads the page from the CDNs.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const NAME = '@alaaldeen.hammad/mawid';
const version = process.argv[2] || JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const FILES = ['dist/mawid.esm.js', 'dist/mawid.esm.min.js', 'dist/mawid.cjs', 'dist/mawid.umd.js', 'dist/mawid.umd.min.js', 'dist/mawid.css', 'dist/mawid.min.css', 'dist/themes/classic-card.min.css'];
const sha = (/** @type {Buffer|Uint8Array} */ b) => createHash('sha256').update(b).digest('hex');
const FROM = process.env.MAWID_VERIFY_FROM && resolve(process.env.MAWID_VERIFY_FROM);   // npm reads a bare a/b.tgz as a GitHub repository
const local = Object.fromEntries(FILES.map(f => [f, sha(readFileSync(join(root, f)))]));
const sleep = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

/** try fn until it returns without throwing, for up to 10 minutes */
async function retry(/** @type {string} */ what, /** @type {() => Promise<void>} */ fn) {
  const until = Date.now() + 10 * 60000;
  for (let n = 1; ; n++) {
    try { await fn(); console.log(`✓ ${what}`); return; }
    catch (e) {
      if (Date.now() > until) { console.error(`✗ ${what}: ${/** @type {Error} */ (e).message}`); process.exit(1); }
      console.log(`  ${what}: not yet (${/** @type {Error} */ (e).message.split('\n')[0]}); try ${n + 1} in 30 s`);
      await sleep(30000);
    }
  }
}

// ---------- 1. npm ----------
const dir = mkdtempSync(join(tmpdir(), 'mawid-verify-'));
writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'verify', private: true, type: 'module' }));
await retry(`npm install ${FROM || `${NAME}@${version}`}`, async () => {
  execFileSync('npm', ['install', '--no-audit', '--no-fund', FROM || `${NAME}@${version}`], { cwd: dir, stdio: 'pipe' });
});
const pkgDir = join(dir, 'node_modules', NAME);
const got = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
if (got.version !== version) { console.error(`✗ installed ${got.version}, expected ${version}`); process.exit(1); }
const differ = FILES.filter(f => sha(readFileSync(join(pkgDir, f))) !== local[f]);
if (differ.length) { console.error(`✗ the published files differ from this build: ${differ.join(', ')}`); process.exit(1); }
console.log(`✓ the published files equal this build (${FILES.length} files)`);
// every export path resolves from the installed package
const req = createRequire(join(dir, 'index.js'));
const esm = await import(pathToFileURL(join(pkgDir, 'dist/mawid.esm.js')).href);
const min = await import(pathToFileURL(join(pkgDir, 'dist/mawid.esm.min.js')).href);
const umd = req(NAME), umdMin = req(NAME + '/min');
for (const [label, m] of [['import', esm], ['import /min', min], ['require', umd], ['require /min', umdMin]]) {
  if (typeof m.create !== 'function' || m.version !== version) { console.error(`✗ ${label}: no create() or wrong version (${m.version})`); process.exit(1); }
}
for (const p of ['/css', '/mawid.css', '/themes/classic-card', '/dist/mawid.umd.min.js', '/package.json']) req.resolve(NAME + p);
console.log('✓ import and require, each also /min, load; /css, /mawid.css, /themes/*, /dist/* and /package.json resolve');

if (FROM) { console.log(`\nVerified ${FROM}: ready to publish as ${version}.`); process.exit(0); }

// ---------- 2. CDNs ----------
const cdns = { jsDelivr: `https://cdn.jsdelivr.net/npm/${NAME}@${version}/`, unpkg: `https://unpkg.com/${NAME}@${version}/` };
for (const [cdn, base] of Object.entries(cdns)) {
  await retry(`${cdn} serves the same files`, async () => {
    for (const f of ['dist/mawid.esm.min.js', 'dist/mawid.umd.min.js', 'dist/mawid.min.css']) {
      const r = await fetch(base + f, { redirect: 'follow' });
      if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
      if (sha(new Uint8Array(await r.arrayBuffer())) !== local[f]) throw new Error(`${f}: different bytes`);
    }
  });
}
console.log(`\nVerified ${NAME}@${version} on npm, jsDelivr and unpkg.`);
