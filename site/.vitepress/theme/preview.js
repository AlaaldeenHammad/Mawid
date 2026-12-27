/**
 * Mawid playground: the preview document.
 *
 * The preview runs in <iframe sandbox="allow-scripts">: an opaque origin, so the code can't read
 * the site, its cookies or its storage, open windows, or navigate the page. Everything it needs is
 * inlined (the built UMD bundle, the CSS, `sample`, the example plugin), so the frame makes no
 * request to the site. It reports console output and errors to the page with postMessage.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { withBase } from 'vitepress';
import { sources, IMPORTS } from './runner.js';
import pluginSource from '../../../examples/plugins/remember-view.js?raw';

/** @type {Promise<{ umd: string, css: string }>|null} */
let assets = null;
/** the built bundle and stylesheets, fetched once */
function load() {
  const get = (/** @type {string} */ p) => fetch(withBase('/mawid/' + p)).then(r => { if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.text(); });
  assets ||= Promise.all([get('mawid.umd.min.js'), get('mawid.min.css'),
    ...['classic-card', 'transit-line', 'patient-coin'].map(t => get(`themes/${t}.min.css`))])
    .then(([umd, ...css]) => ({ umd, css: css.join('\n') }));
  return assets;
}

/** text that can sit inside <script> or <style> */
const inline = (/** @type {string} */ s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
/** a module's text as a classic script that defines its one export */
const unexport = (/** @type {string} */ s) => s.replace(/^export\s+/m, '');

/** sends console output and errors to the page */
const BRIDGE = `(() => {
  const send = (level, args) => parent.postMessage({ mawidPlayground: true, level, text: args.map(a => a instanceof Error ? (a.stack || a.message) : typeof a === 'object' ? (() => { try { return JSON.stringify(a); } catch (e) { return String(a); } })() : String(a)).join(' ') }, '*');
  for (const level of ['log', 'info', 'warn', 'error']) { const orig = console[level]; console[level] = (...a) => { send(level, a); orig.apply(console, a); }; }
  addEventListener('error', e => send('error', [e.error || e.message]));
  addEventListener('unhandledrejection', e => send('error', [e.reason]));
})();`;

/**
 * **THE PREVIEW DOCUMENT FOR SOME CODE**
 * @param {string} code
 * @param {{ dark: boolean }} o
 * @return {Promise<string>} the srcdoc
 * @author Alaaldeen Hammad
 */
export async function previewDoc(code, { dark }) {
  const { umd, css } = await load();
  const run = `(async () => {
  const sample = (() => { ${unexport(sources._sample)}; return sample; })();
  const rememberView = (() => { ${unexport(pluginSource)}; return rememberView; })();
  const container = document.getElementById('container');
  const scope = { ...Mawid, container, sample, rememberView, create: (el, o = {}) => Mawid.create(el, { theme: ${dark ? "'dark'" : "'light'"}, ...o }) };
  const names = Object.keys(scope);
  const body = ${JSON.stringify(code.replace(IMPORTS, ''))};
  try { await new (Object.getPrototypeOf(async function () {}).constructor)(...names, body)(...names.map(n => scope[n])); }
  catch (e) { console.error(e); }
})();`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Preview</title>
<style>${inline(css)}</style>
<style>html, body { margin: 0; height: 100%; font: 14px system-ui, sans-serif; ${dark ? 'background: #1b1b1f; color: #dfdfd6;' : ''} } #container { height: 100%; box-sizing: border-box; padding: 8px; }</style>
</head><body><div id="container"></div>
<script>${inline(BRIDGE)}</script>
<script>${inline(umd)}</script>
<script>${inline(run)}</script>
</body></html>`;
}
