// @ts-check
/**
 * Mawid scheduler: DOM helpers (escaping, templates, frame batching)
 *
 * @module mawid/render/dom
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

const ESC = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });
/** Escape text for HTML (content and attribute values). */
export const esc = (/** @type {*} */ s) => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

/** Marks a string as trusted HTML for `h`. Shows up in code review on purpose. */
class Raw { constructor(/** @type {string} */ s) { this.s = s; } toString() { return this.s; } }

/**
 * **ESCAPING TEMPLATE TAG**
 * @description `h\`<b>${name}</b>\`` escapes every value; arrays are joined; `h.raw(html)` and
 *   nested `h` results pass through unescaped. Used by host templates.
 * @param {TemplateStringsArray} strings
 * @param {...any} values
 * @return {Raw}
 * @author Alaaldeen Hammad
 */
export function h(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return new Raw(out);
}
/** @param {*} v @return {string} */
function part(v) {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
}
h.raw = (/** @type {string} */ s) => new Raw(String(s));
/** a template result or plain text → HTML string */
export const html = (/** @type {*} */ v) => part(v);

/** a frame request falls back to a timer after this many ms (see requestFrame) */
export const FRAME_FALLBACK_MS = 32;

/**
 * **RUN AT THE NEXT FRAME, OR SOON**
 * @description Calls `cb` once: at the next animation frame, or after FRAME_FALLBACK_MS if no
 *   frame has come by then, whichever is first (the other is cancelled). Some engines stop
 *   running animation frames for a while (headless WebKit during a pointer drag, for example);
 *   the timer keeps drags, autoscroll and redraws going there. Where frames run on time this is
 *   the same as requestAnimationFrame.
 * @param {() => void} cb
 * @param {any} [win]  the window whose frames to use (default: the global one)
 * @return {() => void} cancel: drops the call if it has not run yet
 * @author Alaaldeen Hammad
 */
export function requestFrame(cb, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const hasRaf = !!(w && typeof w.requestAnimationFrame === 'function');
  let done = false;
  /** @type {any} */ let id = null;
  /** @type {any} */ let timer = null;
  const stop = () => {
    done = true;
    if (id !== null && hasRaf && typeof w.cancelAnimationFrame === 'function') w.cancelAnimationFrame(id);
    if (timer !== null) clearTimeout(timer);
  };
  const run = () => { if (done) return; stop(); cb(); };
  if (hasRaf) id = w.requestAnimationFrame(run);
  timer = setTimeout(run, hasRaf ? FRAME_FALLBACK_MS : 16);
  return () => { if (!done) stop(); };
}

/**
 * **BATCH WORK INTO ONE ANIMATION FRAME**
 * @description schedule() asks for one call of `fn` in the next frame (requestFrame: or after
 *   a short timer when frames stall), however often it is called; flush() runs it now (tests,
 *   and before measuring); cancel() drops it.
 * @param {() => void} fn
 * @return {{ schedule(): void, flush(): void, cancel(): void, readonly pending: boolean }}
 * @author Alaaldeen Hammad
 */
export function createScheduler(fn) {
  /** @type {(() => void)|null} the pending request's cancel */
  let handle = null;
  const run = () => { handle = null; fn(); };
  return {
    schedule() { if (handle === null) handle = requestFrame(run); },
    flush() { if (handle !== null) { handle(); run(); } },
    cancel() { if (handle !== null) { handle(); handle = null; } },
    get pending() { return handle !== null; }
  };
}

/**
 * **APPLY THE STYLES CARRIED IN MARKUP**
 * @description Mawid's markup carries inline styles (positions, sizes, colour variables) in
 *   `data-s`, never in `style`: a Content-Security-Policy without 'unsafe-inline' blocks style
 *   attributes in parsed markup, but not styles set from script. This moves each `data-s` of
 *   `root` (itself included) into `el.style.cssText`. Call it after inserting markup from
 *   `capsules.render()` in a custom view; Mawid's own views do it for you.
 * @param {Element|DocumentFragment} root
 * @return {void}
 * @author Alaaldeen Hammad
 */
export function applyStyles(root) {
  if (root instanceof Element && root.hasAttribute('data-s')) moveStyle(root);
  for (const el of root.querySelectorAll('[data-s]')) moveStyle(el);
}
const moveStyle = (/** @type {Element} */ el) => {
  /** @type {HTMLElement} */ (el).style.cssText = el.getAttribute('data-s') || '';
  el.removeAttribute('data-s');
};

/** el.innerHTML = s, then its `data-s` styles (applyStyles): the CSP-safe way to insert Mawid markup */
export function setHTML(/** @type {Element} */ el, /** @type {string} */ s) {
  el.innerHTML = s;
  applyStyles(el);
}

/** one element from an HTML string (its `data-s` styles applied) */
export function fromHTML(/** @type {string} */ s) {
  const t = document.createElement('template');
  t.innerHTML = s.trim();
  const el = /** @type {HTMLElement} */ (t.content.firstElementChild);
  if (el) applyStyles(el);
  return el;
}
