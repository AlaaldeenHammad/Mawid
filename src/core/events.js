// @ts-check
/**
 * Mawid scheduler: event bus
 *
 * Notifications:  on / off / once / emit. A handler that throws is isolated: the others
 *                 still run and the error goes to `onError` (the instance reports it).
 * Before-events:  ask(name, ...args) → Promise<boolean>. Handlers run in order; the first
 *                 one that returns false, resolves to false, rejects or throws vetoes the
 *                 action and the rest are skipped. No handlers → allowed.
 *
 * @module mawid/core/events
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

/**
 * @typedef {(...args: any[]) => any} Handler
 */

/**
 * **CREATE AN EVENT BUS**
 * @param {Object} [opts]
 * @param {(err: unknown, name: string) => void} [opts.onError]  receives errors thrown by handlers
 * @param {(name: string, index: number, count: number, fn: Handler) => void} [opts.onVeto]  told which handler vetoed (dev trace)
 * @return {{
 *   on(name: string, fn: Handler): () => void,
 *   once(name: string, fn: Handler): () => void,
 *   off(name: string, fn?: Handler): void,
 *   emit(name: string, ...args: any[]): void,
 *   ask(name: string, ...args: any[]): Promise<boolean>,
 *   has(name: string): boolean,
 *   clear(): void
 * }}
 * @author Alaaldeen Hammad
 */
export function createBus(opts = {}) {
  /** @type {Map<string, Handler[]>} */
  const map = new Map();
  const report = (/** @type {unknown} */ err, /** @type {string} */ name) => {
    if (opts.onError) opts.onError(err, name);
  };

  function on(/** @type {string} */ name, /** @type {Handler} */ fn) {
    if (typeof fn !== 'function') throw new TypeError(`[mawid] on('${name}'): handler must be a function`);
    // copy-on-write, so emitting while a handler (un)subscribes is safe
    map.set(name, (map.get(name) || []).concat(fn));
    return () => off(name, fn);
  }
  function off(/** @type {string} */ name, /** @type {Handler} */ fn) {
    if (!fn) { map.delete(name); return; }
    const list = map.get(name); if (!list) return;
    const i = list.lastIndexOf(fn); if (i < 0) return;
    const next = list.slice(0, i).concat(list.slice(i + 1));
    if (next.length) map.set(name, next); else map.delete(name);
  }
  function once(/** @type {string} */ name, /** @type {Handler} */ fn) {
    const wrap = (/** @type {any[]} */ ...a) => { off(name, wrap); return fn(...a); };
    return on(name, wrap);
  }
  function emit(/** @type {string} */ name, /** @type {any[]} */ ...args) {
    const list = map.get(name); if (!list) return;
    for (const fn of list) {
      try {
        const r = fn(...args);
        if (r && typeof r.then === 'function') r.then(undefined, (/** @type {unknown} */ e) => report(e, name));
      } catch (e) { report(e, name); }
    }
  }
  async function ask(/** @type {string} */ name, /** @type {any[]} */ ...args) {
    const list = map.get(name); if (!list) return true;
    for (let i = 0; i < list.length; i++) {
      const fn = list[i];
      try {
        const r = await fn(...args);
        if (r === false) { if (opts.onVeto) opts.onVeto(name, i, list.length, fn); return false; }
      } catch (e) {
        report(e, name);
        if (opts.onVeto) opts.onVeto(name, i, list.length, fn);
        return false;
      }
    }
    return true;
  }

  return { on, once, off, emit, ask, has: name => !!map.get(name), clear: () => map.clear() };
}
