// @ts-check
/**
 * Mawid scheduler: `create(container, options)`, an engine with a view mounted
 *
 * The returned instance is the engine API (src/core/engine.js) plus:
 *   el         the instance root (.mawid)
 *   render()   ask for a redraw in the next frame (normally not needed: the view follows the engine)
 *   flush()    draw now (tests, measuring)
 *   destroy()  removes the view, its listeners, timers and observers, then the engine
 * and, from Phase 3 (src/interaction), the gestures, keyboard, menu and cards:
 *   openMenu(target, at?), closePopups(), cancelGesture(), getActionData(nativeEvent),
 *   scrollToTime('08:30'), focus(eventId), nextFree()
 *
 * Several instances can live on one page: nothing is global, styles are scoped to `.mawid`.
 *
 * @module mawid/create
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { createEngine } from './core/engine.js';
import { MawidError } from './core/errors.js';
import { createTimeGrid } from './views/timegrid.js';
import { createInteraction } from './interaction/index.js';
import { createShell } from './ui/shell.js';

/**
 * **CREATE A SCHEDULER IN A CONTAINER**
 * @param {HTMLElement|string} container  an element or a selector
 * @param {import('./types.js').MawidOptions} [options]  see docs/guide/options.md
 * @return {import('./types.js').MawidInstance} the instance
 * @author Alaaldeen Hammad
 */
export function create(container, options = {}) {
  const host = typeof container === 'string' ? document.querySelector(container) : container;
  if (!host || !(/** @type {any} */ (host).nodeType === 1)) throw new MawidError('E_CONFIG_INVALID', 'create(container): container must be an element or a selector that matches one');
  const el = /** @type {HTMLElement} */ (host.ownerDocument.createElement('div'));
  el.className = 'mawid';
  el.setAttribute('role', 'region');
  if (options.label) el.setAttribute('aria-label', String(options.label));
  const { label, ...engineOptions } = options;
  // a calendar still alive in this element: usually a framework mounting twice (React's StrictMode) without destroy()
  const twice = Array.from(host.children).some(c => c.classList.contains('mawid'));
  const engine = createEngine(engineOptions);
  // .mawid > [.mw-panel] .mw-main > [.mw-toolbar .mw-strip] .mw-view (the shell adds the optional parts)
  const main = host.ownerDocument.createElement('div');
  main.className = 'mw-main';
  const viewEl = host.ownerDocument.createElement('div');
  viewEl.className = 'mw-view';
  main.appendChild(viewEl);
  el.appendChild(main);
  host.appendChild(el);
  const view = createTimeGrid(el, engine, viewEl);
  const interaction = createInteraction(el, engine, view);
  const shell = createShell(el, main, engine, view, interaction);
  const destroyEngine = engine.destroy;
  const cal = Object.assign(engine, interaction.api, {
    toast: shell.api.toast,
    drawer: shell.api.drawer,
    openDatePicker: shell.api.openDatePicker,
    el,
    render: () => view.render(),
    flush: () => view.flush(),
    get viewStats() { return view.stats; },
    destroy() {
      if (engine.isDestroyed) return;
      shell.destroy();
      interaction.destroy();
      view.destroy();
      el.remove();
      destroyEngine();
    }
  });
  // a getter, so `cal.picker` follows `cal.set({ picker })` (Object.assign would copy it once)
  Object.defineProperty(cal, 'picker', { get: () => shell.api.picker, enumerable: true });
  setupChecks(cal, host, twice);
  return /** @type {import('./types.js').MawidInstance} */ (/** @type {any} */ (cal));
}

/**
 * **CHECK THE HOST'S SETUP**
 * @description Warnings (`E_SETUP`) for the mistakes a first integration makes. They come
 * after create() returns, so a `warning` listener added right after create() hears them, and
 * they reach the console in dev mode. A second calendar in the same element is always
 * reported; the CSS and size checks need layout, so they run in dev mode only, once the page
 * has had a second to load its styles.
 * @param {any} cal
 * @param {Element} host
 * @param {boolean} twice
 * @return {void}
 * @author Alaaldeen Hammad
 */
function setupChecks(cal, host, twice) {
  const dev = cal.get('dev');
  const report = (/** @type {string} */ message) => {
    if (cal.isDestroyed) return;
    cal.emit('warning', { code: 'E_SETUP', message });
    if (dev && typeof console !== 'undefined') console.warn(`[mawid] E_SETUP: ${message}`);
  };
  if (twice) queueMicrotask(() => report('This element already holds a calendar. Call destroy() on the old one first (a framework that mounts twice, such as React in StrictMode, needs destroy() in its cleanup)'));
  if (!dev) return;
  const win = host.ownerDocument.defaultView;
  if (!win) return;
  const timer = win.setTimeout(() => {
    if (cal.isDestroyed || !cal.el.isConnected) return;
    if (!win.getComputedStyle(cal.el).getPropertyValue('--mw-paper').trim()) report("Mawid's CSS is not loaded: import '@alaaldeen.hammad/mawid/css', or link dist/mawid.min.css");
    else if (cal.el.getBoundingClientRect().height < 1) report('The calendar has no height: give its container one (height: 600px, or a flex or grid parent that stretches it)');
  }, 1000);
  cal.on('destroy', () => win.clearTimeout(timer));
}
