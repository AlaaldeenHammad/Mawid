// @ts-check
/**
 * Mawid scheduler: modes (config option `enableMultiMode`, decision D8)
 *
 * One scheduler, two ways of laying out the same time grid:
 *   single  one resource across the days of the current view (day / work week / week).
 *           Always the mode at start.
 *   multi   several resources side by side on one day. Only when enableMultiMode is on.
 *
 * Both modes are COLUMN SETS { key, day, resourceId } for the same renderer, so every
 * interaction and capacity check works unchanged in both. The controller never renders
 * and never fetches: the engine reacts to onChange and reuses its resource-day cache.
 * Generic: no clinic knowledge; the host can seed the first multi selection.
 *
 * @module mawid/core/modes
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

export const SINGLE = 'single';
export const MULTI = 'multi';
export const DEFAULTS = Object.freeze({ enableMultiMode: false, maxColumns: 8 });

/**
 * @typedef {string|number} Id
 * @typedef {{ mode: string, enabled: boolean, active: Id|null, selection: Id[], limit: number }} ModeState
 */

/**
 * **READ A BOOLEAN OPTION**
 * @description Accepts true/false, 1/0 and the strings 'true', '1', 'yes', 'on', so the
 *   option can come from a URL parameter or a data-* attribute.
 * @param {*} v
 * @param {boolean} fallback  used when v is undefined, null or ''
 * @return {boolean}
 * @author Alaaldeen Hammad
 */
export function toBool(v, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v === 'string') return /^(1|true|yes|on)$/i.test(v.trim());
  return !!v;
}

/**
 * **NORMALISE THE MODE OPTIONS**
 * @param {Record<string, any>} [cfg]  the whole instance config may be passed
 * @return {{enableMultiMode: boolean, maxColumns: number}}
 * @author Alaaldeen Hammad
 */
export function normalizeConfig(cfg) {
  cfg = cfg || {};
  const n = parseInt(cfg.maxColumns, 10);
  return {
    enableMultiMode: toBool(cfg.enableMultiMode, DEFAULTS.enableMultiMode),
    maxColumns: n >= 2 ? Math.min(n, 50) : DEFAULTS.maxColumns
  };
}

/**
 * **AXIS UNIT FOR MIXED SLOT LENGTHS**
 * @description Minutes represented by one row height. Single mode: the resource's own step.
 *   Multi mode: the shortest step on screen, so the finest resource keeps full-height slots
 *   and longer slots are drawn proportionally taller. Never below `min`.
 * @param {number[]} steps  slot lengths (minutes) of the visible resources
 * @param {number} [min=5]
 * @return {number}
 * @author Alaaldeen Hammad
 */
export function axisUnit(steps, min = 5) {
  const s = (steps || []).filter(n => n > 0);
  return s.length ? Math.max(min, Math.min(...s)) : Math.max(min, 15);
}

/**
 * **CREATE A MODE CONTROLLER**
 * @param {Object} [opts]
 * @param {Record<string, any>} [opts.config]          reads enableMultiMode and maxColumns
 * @param {Id|null} [opts.active]                       the single-mode resource
 * @param {(active: Id|null) => Id[]} [opts.defaultSelection]  ids for the first switch to multi
 * @param {(state: ModeState, prev: ModeState) => void} [opts.onChange]
 * @author Alaaldeen Hammad
 */
export function createController(opts = {}) {
  const cfg = normalizeConfig(opts.config);
  const st = {
    mode: SINGLE, enabled: cfg.enableMultiMode, limit: cfg.maxColumns,
    active: opts.active ?? null, selection: /** @type {Id[]} */ ([]), seeded: false
  };
  /** @return {ModeState} */
  const snap = () => ({ mode: st.mode, enabled: st.enabled, active: st.active, selection: st.selection.slice(), limit: st.limit });
  const emit = (/** @type {ModeState} */ prev) => { if (opts.onChange) opts.onChange(snap(), prev); };

  // the single-mode resource always stays in the multi selection, first
  function keepActive() {
    if (st.active === null) return;
    st.selection = [st.active].concat(st.selection.filter(id => id !== st.active));
  }
  // never more columns than maxColumns (the active one is first, so it survives)
  const cap = () => { if (st.selection.length > st.limit) st.selection.length = st.limit; };
  function seed() {
    if (st.seeded) return;
    const ids = opts.defaultSelection ? opts.defaultSelection(st.active) : [];
    st.selection = Array.isArray(ids) ? Array.from(new Set(ids)) : [];
    st.seeded = true; keepActive(); cap();
  }

  return {
    get mode() { return st.mode; },
    get enabled() { return st.enabled; },
    get active() { return st.active; },
    /** Most resources side by side (maxColumns). */
    get limit() { return st.limit; },
    isMulti: () => st.mode === MULTI,
    state: snap,
    selection: () => st.selection.slice(),
    /** True when the multi selection can't take another resource. */
    isFull: () => st.selection.length >= st.limit,

    /** Turn multi mode on or off at runtime. Turning it off returns to single mode. */
    setEnabled(/** @type {*} */ on) {
      on = toBool(on, false); if (on === st.enabled) return false;
      const prev = snap(); st.enabled = on; if (!on) st.mode = SINGLE;
      emit(prev); return true;
    },
    /** Change maxColumns at runtime (2–50). A longer selection is cut; the active one stays. */
    setLimit(/** @type {*} */ n) {
      const v = normalizeConfig({ maxColumns: n }).maxColumns; if (v === st.limit) return false;
      const prev = snap(); st.limit = v; cap();
      emit(prev); return true;
    },
    /** Switch mode. Ignored (false) when multi mode isn't enabled or nothing changes. */
    setMode(/** @type {string} */ mode) {
      mode = mode === MULTI ? MULTI : SINGLE;
      if (mode === st.mode || (mode === MULTI && !st.enabled)) return false;
      const prev = snap(); if (mode === MULTI) seed(); st.mode = mode;
      emit(prev); return true;
    },
    toggle() { return this.setMode(st.mode === MULTI ? SINGLE : MULTI); },
    /** Change the single-mode resource. It is kept first in the multi selection. */
    setActive(/** @type {Id} */ id) {
      if (id === null || id === undefined || id === st.active) return false;
      const prev = snap(); st.active = id; if (st.seeded) { keepActive(); cap(); }
      emit(prev); return true;
    },
    /**
     * Add or remove one resource in the multi selection. The active one can't be removed,
     * and nothing is added once maxColumns is reached (false in both cases).
     */
    toggleResource(/** @type {Id} */ id) {
      if (id === null || id === undefined || id === st.active) return false;
      seed();
      const on = st.selection.includes(id);
      if (!on && st.selection.length >= st.limit) return false;
      const prev = snap();
      st.selection = on ? st.selection.filter(x => x !== id) : st.selection.concat(id);
      emit(prev); return true;
    },
    /** Replace the multi selection (duplicates dropped, active kept first, capped). */
    select(/** @type {Id[]} */ ids) {
      const prev = snap(); st.seeded = true;
      st.selection = Array.from(new Set(ids || [])); keepActive(); cap();
      if (st.selection.join('\u0000') === prev.selection.join('\u0000')) return false;
      emit(prev); return true;
    },
    /**
     * **COLUMN SET FOR THE CURRENT MODE**
     * @param {string[]} days  day keys of the current view (single mode)
     * @param {string} day     the selected day (multi mode)
     * @return {{key: string, day: string, resourceId: Id}[]}
     */
    columns(days, day) {
      if (st.mode === MULTI) return st.selection.map(id => ({ key: day + '~' + id, day, resourceId: id }));
      if (st.active === null) return [];
      const a = st.active;
      return days.map(d => ({ key: d + '~' + a, day: d, resourceId: a }));
    }
  };
}
