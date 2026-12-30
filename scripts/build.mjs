/**
 * Mawid build (Phase 6): the distributable files, in dist/ and types/ (both git-ignored).
 *
 *   dist/mawid.esm.js / .min.js   ES module (src/index.js), readable and minified, with source maps
 *   dist/mawid.umd.js / .min.js   for a plain <script>: window.Mawid, readable and minified, with maps
 *   dist/mawid.cjs / .min.cjs     the same UMD for require(): .cjs, because .js is an ES module in this package
 *   dist/mawid.css / .min.css     core + capsule shell + default theme (ticket-stub) + clinic panel
 *   dist/themes/<name>.css / .min.css  the other capsule themes, one file each (optional)
 *   types/index.d.ts (+ tree)     declarations generated from the JSDoc by tsc (decision D12)
 *
 * Usage: npm run build
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { transform } from 'lightningcss';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const types = join(root, 'types');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const banner = `/*! Mawid ${pkg.version} | (c) 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad | Apache-2.0 */`;

rmSync(dist, { recursive: true, force: true });
rmSync(types, { recursive: true, force: true });
mkdirSync(join(dist, 'themes'), { recursive: true });

// ---------- JS: ESM and UMD, each readable and minified ----------
for (const minify of [false, true]) {
  const ext = minify ? '.min.js' : '.js';
  await build({
    configFile: false, logLevel: 'warn', root,
    build: {
      // the supported browsers (docs/guide/browser-support.md), written out so a Vite upgrade can't move them;
      // the CSS needs the same versions (color-mix(), container queries, inert)
      target: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
      outDir: dist, emptyOutDir: false, minify, sourcemap: true,
      lib: { entry: join(root, 'src/index.js'), name: 'Mawid', formats: ['es', 'umd'], fileName: f => `mawid.${f === 'es' ? 'esm' : 'umd'}${ext}` },
      // minify: true asks for full minification in both formats: by default Vite keeps the whitespace of an
      // ES library build (codegen off), which left mawid.esm.min.js about 5 KB gzip larger than the UMD
      // (postBanner: the licence banner goes on after minification, which drops comments)
      rollupOptions: { output: minify ? { postBanner: banner, minify: true } : { banner } }
    }
  });
}

// ---------- CommonJS: the UMD under a .cjs name ----------
// The package is "type": "module", so Node reads every .js file in it as an ES module, the UMD too:
// require() then got an empty object. A .cjs file is always CommonJS (R6).
copyFileSync(join(dist, 'mawid.umd.js'), join(dist, 'mawid.cjs'));
copyFileSync(join(dist, 'mawid.umd.min.js'), join(dist, 'mawid.min.cjs'));

// ---------- CSS: concatenated with Lightning CSS, readable and minified ----------
const css = (/** @type {string[]} */ files, /** @type {string} */ out) => {
  const src = files.map(f => readFileSync(join(root, 'src/styles', f), 'utf8')).join('\n');
  for (const minify of [false, true]) {
    const { code } = transform({ filename: out + '.css', code: Buffer.from(src), minify });
    writeFileSync(join(dist, out + (minify ? '.min.css' : '.css')), banner + '\n' + code.toString());
  }
};
css(['mawid.css', 'capsules/base.css', 'capsules/ticket-stub.css', 'resource-picker.css'], 'mawid');
for (const t of ['classic-card', 'transit-line', 'patient-coin']) css([`capsules/${t}.css`], `themes/${t}`);

// ---------- types: declarations from the JSDoc ----------
execFileSync(join(root, 'node_modules/.bin/tsc'), ['-p', join(root, 'tsconfig.types.json')], { stdio: 'inherit' });

console.log(`Mawid ${pkg.version} built: dist/mawid.{esm,umd}{,.min}.js (+ maps), dist/mawid{,.min}.css, dist/themes/*, types/index.d.ts`);
