/**
 * Mawid site: runs a gallery demo, exactly as written, against the BUILT package.
 *
 * A demo is the code a host writes (docs/gallery/demos/*.js). The page shows that file and runs
 * it here: its `import … from '@alaaldeen.hammad/mawid'` line is taken out and the package's
 * exports, `container` (the demo's element) and `sample` (synthetic data) are put in scope.
 * The package is loaded from /mawid/ (a copy of dist/, see ../../prepare.mjs), never from src/.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { withBase } from 'vitepress';
import { sample } from '../../../docs/gallery/demos/_sample.js';
import { rememberView } from '../../../examples/plugins/remember-view.js';

/** every demo's source, by name ('views' → the text of demos/views.js) */
const files = import.meta.glob('../../../docs/gallery/demos/*.js', { query: '?raw', import: 'default', eager: true });
/** a demo as a reader sees it: without its file header and region markers */
const readable = (/** @type {string} */ name, /** @type {string} */ text) => (name.startsWith('_') ? text : text.replace(/^\/\*\*[\s\S]*?\*\/\n/, '').replace(/^\/\/ #(?:end)?region demo\n/gm, ''));
export const sources = Object.fromEntries(Object.entries(files).map(([path, text]) => { const name = path.split('/').pop().replace(/\.js$/, ''); return [name, readable(name, /** @type {string} */ (text))]; }));
/** the demos a reader can pick (the helper file starts with _) */
export const demoNames = Object.keys(sources).filter(n => !n.startsWith('_')).sort();

/** the import lines a demo may have: the package, and the example plugin */
export const IMPORTS = /^import\s[^;]*?from\s+'(?:@alaaldeen\.hammad\/mawid(?:\/min)?|\.\/plugins\/remember-view\.js)';\s*$/gm;

/** @type {Promise<any>|null} */
let mawid = null;
/** the built package (one copy for the whole site) */
export function loadMawid() {
  mawid ||= import(/* @vite-ignore */ new URL(withBase('/mawid/mawid.esm.min.js'), location.href).href);
  return mawid;
}

/**
 * **RUN A DEMO**
 * @param {string} code      the demo's source
 * @param {HTMLElement} container
 * @param {{ dark: boolean }} o
 * @return {Promise<{ setDark(d: boolean): void, destroy(): void }>}
 * @author Alaaldeen Hammad
 */
export async function runDemo(code, container, { dark }) {
  const M = await loadMawid();
  /** @type {any[]} */
  const calendars = [];
  const scope = {
    ...M, container, sample, rememberView,
    // the site's light/dark switch reaches every calendar the demo makes (a demo can still set its own)
    create: (/** @type {any} */ el, /** @type {any} */ options = {}) => { const c = M.create(el, { theme: dark ? 'dark' : 'light', ...options }); calendars.push(c); return c; }
  };
  const names = Object.keys(scope);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction(...names, code.replace(IMPORTS, ''))(...names.map(n => /** @type {any} */ (scope)[n]));
  return {
    setDark: d => calendars.forEach(c => { if (!c.isDestroyed) c.set({ theme: d ? 'dark' : 'light' }); }),
    destroy: () => { calendars.forEach(c => c.destroy()); container.replaceChildren(); }
  };
}
