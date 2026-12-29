// @ts-check
/**
 * Mawid site: copies the BUILT package into the site before VitePress runs.
 *
 *   public/               ← static/         (the logo, the icons and the social preview image)
 *   public/mawid/        ← ../dist          (the demos and the playground load it)
 *   public/showcase/     ← the showcase page, its synthetic data, its icon, and ../dist next to it,
 *                          with the same relative paths as in the repository
 *
 * Run `npm run build` in the repository first (`npm run site:build` there does both).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { cpSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (/** @type {string} */ p) => fileURLToPath(new URL(p, import.meta.url));
const dist = at('../dist/');
if (!existsSync(dist + 'mawid.esm.min.js')) {
  console.error('No ../dist: run `npm run build` in the repository first (or `npm run site:build` there).');
  process.exit(1);
}
const pub = at('./public/');
rmSync(pub, { recursive: true, force: true });
mkdirSync(pub, { recursive: true });
cpSync(at('./static/'), pub, { recursive: true });
cpSync(dist, pub + 'mawid', { recursive: true });
cpSync(dist, pub + 'showcase/dist', { recursive: true });
for (const f of ['mockups/index.html', 'mockups/showcase-data.js', 'fixtures/synthetic.js', 'fixtures/fake-provider.js', 'site/static/icon.svg']) cpSync(at('../' + f), pub + 'showcase/' + f);
console.log('prepare: dist/ and the showcase copied into public/');
