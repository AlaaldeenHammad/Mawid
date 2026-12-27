/**
 * Mawid scheduler: size report and budget gate (JS ≤ 60 KB, CSS ≤ 15 KB, min+gzip).
 *   npm run build && npm run size
 *
 * Phase 6: measures the files that ship (dist/), each alone, gzip -9, and exits 1 when a budget
 * is exceeded. Each module of src/ is listed minified alone, to see where the bytes are.
 * @module mawid/scripts/size
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const BUDGET = { js: 60 * 1024, css: 15 * 1024 };
const kb = (/** @type {number} */ n) => (n / 1024).toFixed(1) + ' KB';
const gz = (/** @type {Buffer|string} */ b) => gzipSync(b, { level: 9 }).length;
const walk = (/** @type {string} */ d, /** @type {string} */ ext) => existsSync(d)
  ? readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : []; }) : [];

if (!existsSync(join(dist, 'mawid.esm.min.js'))) { console.error('dist/ is missing: run npm run build first.'); process.exit(2); }

// ---------- the shipped files, each alone ----------
/** file and budget kind; null = an optional theme, not budgeted alone */
const SHIPPED = [
  ['mawid.esm.min.js', 'js'], ['mawid.umd.min.js', 'js'], ['mawid.min.css', 'css'],
  ...['classic-card', 'transit-line', 'patient-coin'].map(t => [`themes/${t}.min.css`, null])
];
let over = 0;
console.log('Mawid, shipped files (min, min+gzip):');
for (const [f, kind] of SHIPPED) {
  const b = readFileSync(join(dist, f)); const g = gz(b);
  const bad = kind && g > BUDGET[kind];
  if (bad) over++;
  console.log(`  ${f.padEnd(30)} ${kb(b.length).padStart(9)} ${kb(g).padStart(9)}${kind ? `  (budget ${kb(BUDGET[kind])})${bad ? '  OVER BUDGET' : ''}` : '  (optional theme)'}`);
}

// ---------- where the bytes are: each module minified alone ----------
const { minifySync } = await import('vite');            // Oxc minifier, bundled with Vite
console.log('\nsrc modules, each minified alone (informational; the bundle shares code):');
for (const p of walk(join(root, 'src'), '.js').sort()) {
  const m = minifySync(p, readFileSync(p, 'utf8'));
  console.log(`  ${p.slice(root.length).padEnd(40)} ${kb(m.code.length).padStart(9)} min ${kb(gz(Buffer.from(m.code))).padStart(9)} gzip`);
}

if (over) { console.error(`\n${over} file(s) over budget.`); process.exit(1); }
console.log('\nAll shipped files are within budget.');
