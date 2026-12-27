// @ts-check
/**
 * Mawid example plugin: remember the view.
 *
 * A reload brings the calendar back as the user left it: the view (day, work week, week),
 * the mode, the working clinic and the clinics side by side. The date is kept only with
 * `{ keepDate: true }`: by default a calendar opens on today.
 *
 *   import { rememberView } from './plugins/remember-view.js';
 *   cal.use(rememberView, { key: 'myapp.calendar' });
 *
 * It shows every part of a plugin (docs/guide/plugins.md): options, reading the instance,
 * listening to events, calling the API, and the clean-up function that destroy() runs.
 * Nothing here is internal: it uses only the public API.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

const VIEWS = ['day', 'workweek', 'week'];

/**
 * **REMEMBER-VIEW PLUGIN**
 * @description Install with `cal.use(rememberView, options)`.
 *   Options: `key` (storage key, default 'mawid.view'), `keepDate` (default false),
 *   `storage` (default `localStorage`; anything with getItem/setItem).
 * @author Alaaldeen Hammad
 */
export const rememberView = {
  /**
   * @param {any} cal  the calendar instance
   * @param {{ key?: string, keepDate?: boolean, storage?: Pick<Storage, 'getItem'|'setItem'> }} [options]
   * @return {() => void} the clean-up, run by cal.destroy()
   */
  install(cal, options = {}) {
    const key = options.key || 'mawid.view';
    const keepDate = options.keepDate === true;
    // storage can be missing or blocked (private mode, sandboxed frames): then the plugin does nothing
    let storage = null;
    try { storage = options.storage || globalThis.localStorage || null; } catch (e) { storage = null; }

    // 1. restore: only values that are still valid (a clinic may have been removed since)
    const saved = read();
    if (saved) {
      if (saved.active != null && cal.resources.get(saved.active)) cal.resources.setActive(saved.active);
      if (saved.mode === 'multi' && cal.get('enableMultiMode')) {
        cal.setMode('multi');
        const ids = (saved.selection || []).filter((/** @type {any} */ id) => cal.resources.get(id));
        if (ids.length) cal.resources.select(ids);
      }
      // set() changes both at once and loads the new days once (setView/setDate are for user navigation)
      /** @type {Record<string, any>} */
      const patch = {};
      if (VIEWS.includes(saved.view)) patch.view = saved.view;
      if (keepDate && typeof saved.date === 'string') patch.date = saved.date;
      cal.set(patch);
    }

    // 2. save on every change the user can make
    const offs = ['viewChange', 'dateChange', 'modeChange', 'resourceChange', 'selectionChange'].map(name => cal.on(name, write));

    // 3. the clean-up: stop listening (the saved state stays for the next visit)
    return () => offs.forEach(off => off());

    function read() {
      try { return storage ? JSON.parse(storage.getItem(key) || 'null') : null; } catch (e) { return null; }
    }
    function write() {
      if (!storage) return;
      const { view, mode, active, selection, date } = cal.getState();
      try { storage.setItem(key, JSON.stringify({ view, mode, active, selection, date })); } catch (e) { /* full or blocked: skip */ }
    }
  }
};
