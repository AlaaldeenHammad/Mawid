// @ts-check
/**
 * Mawid scheduler: configuration
 *
 * One schema lists every option: its default, how it is checked, and what changing it
 * at runtime needs (`effect`):
 *   render  redraw only        reload  data for the view must be fetched again
 *   range   the visible range changes (navigation)
 *   mode    the mode controller changes        none  nothing to do
 * Options marked `init` are read once at create(); afterwards they change through their
 * own API (resources, provider, data), so set() refuses them with a pointer to it.
 *
 * Invalid values never throw: the option keeps its previous value and a warning is
 * reported once per key and reason (dev help, not a crash in a clinic).
 *
 * @module mawid/core/config
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { toBool } from './modes.js';

const VIEWS = ['day', 'workweek', 'week'];
const isFn = (/** @type {*} */ v) => typeof v === 'function';
const isObj = (/** @type {*} */ v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** integer in [lo, hi] (strings such as '30' from data-* attributes accepted) */
const int = (/** @type {number} */ lo, /** @type {number} */ hi) => (/** @type {*} */ v) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return Number.isInteger(n) && n >= lo && n <= hi ? n : undefined;
};
const oneOf = (/** @type {any[]} */ list) => (/** @type {*} */ v) => (list.includes(v) ? v : undefined);
const bool = (/** @type {*} */ v) => (v === undefined ? undefined : toBool(v, false));
const fnOrNull = (/** @type {*} */ v) => (v === null || isFn(v) ? v : undefined);
const objOrNull = (/** @type {*} */ v) => (v === null || isObj(v) ? v : undefined);

/**
 * @typedef {Object} OptionSpec
 * @property {*} def                      default value
 * @property {(v:any) => any} check       returns the normalised value, or undefined when invalid
 * @property {'render'|'reload'|'range'|'mode'|'none'} effect
 * @property {boolean} [init]             only at create()
 * @property {string} [hint]              what to call instead of set() for init options
 */

/**
 * The snake_case names of options that have a camelCase name (the dhtmlx-style spelling of
 * versions before 1.0). Accepted for good by create(), set() and get(); the camelCase name is
 * the one Mawid reports (set() results, the configChange event) and documents.
 * @type {Readonly<Record<string, string>>}
 */
export const ALIASES = Object.freeze({
  appointment_creation_mode: 'appointmentCreationMode', cache_size: 'cacheSize', capacity_mode: 'capacityMode',
  capsule_theme: 'capsuleTheme', enable_multi_mode: 'enableMultiMode', first_hour: 'firstHour', hijri_adjust: 'hijriAdjust',
  last_hour: 'lastHour', max_columns: 'maxColumns', menu_on_click: 'menuOnClick', now_style: 'nowStyle',
  quick_actions: 'quickActions', range_rule: 'rangeRule', slot_height: 'slotHeight', time_step: 'timeStep',
  week_start: 'weekStart', work_days: 'workDays'
});
/** an option's name as Mawid knows it (an alias becomes its camelCase name) */
export const optionName = (/** @type {string} */ k) => (Object.prototype.hasOwnProperty.call(ALIASES, k) ? ALIASES[k] : k);
/**
 * an options object with camelCase names: an alias is dropped when the same object also has the
 * camelCase name (that one wins, whatever the order)
 * @param {Record<string, any>} o
 * @return {[string, any][]}
 */
function entries(o) {
  return Object.entries(o || {}).filter(([k]) => !(k !== optionName(k) && Object.prototype.hasOwnProperty.call(o, optionName(k))))
    .map(([k, v]) => [optionName(k), v]);
}

/** @type {Record<string, OptionSpec>} */
export const SCHEMA = {
  // locale and calendar
  locale: { def: 'en', check: v => (typeof v === 'string' && v ? v : undefined), effect: 'render' },
  dir: { def: 'auto', check: oneOf(['auto', 'ltr', 'rtl']), effect: 'render' },
  digits: { def: 'latn', check: oneOf(['latn', 'arab']), effect: 'render' },
  hijri: { def: false, check: v => (v === false || v === 'secondary' || v === 'primary' ? v : undefined), effect: 'render' },
  hijriAdjust: { def: 0, check: int(-3, 3), effect: 'render' },
  // view and range
  view: { def: 'workweek', check: oneOf(VIEWS), effect: 'range' },
  date: { def: null, check: v => v, effect: 'range' },                      // validated by the engine (any date input)
  weekStart: { def: 0, check: int(0, 6), effect: 'range' },
  workDays: {
    def: [0, 1, 2, 3, 4],
    check: v => (Array.isArray(v) && v.length && v.every(d => Number.isInteger(d) && d >= 0 && d <= 6) ? Array.from(new Set(v)).sort((a, b) => a - b) : undefined),
    effect: 'range'
  },
  firstHour: { def: 0, check: int(0, 23), effect: 'render' },
  lastHour: { def: 24, check: int(1, 24), effect: 'render' },
  timeStep: { def: 15, check: int(5, 240), effect: 'render' },              // default slot length; a resource can override
  slotHeight: { def: 44, check: int(12, 200), effect: 'render' },           // px per slot
  // modes
  enableMultiMode: { def: false, check: bool, effect: 'mode' },
  maxColumns: { def: 8, check: int(2, 50), effect: 'mode' },
  // look and interaction
  capsuleTheme: { def: 'ticket-stub', check: v => (typeof v === 'string' && v ? v : undefined), effect: 'render' },
  theme: { def: 'light', check: oneOf(['light', 'dark']), effect: 'render' },
  tokens: { def: null, check: objOrNull, effect: 'render' },                  // { accent: '#0B6E4F' } → --mw-accent (brand)
  nowStyle: { def: 'veil', check: oneOf(['veil', 'line', 'none']), effect: 'render' },   // past veil (mockup default) or a line
  drag: {
    def: { move: true, resize: false, create: true },
    check: v => (isObj(v) ? { move: toBool(v.move, true), resize: toBool(v.resize, false), create: toBool(v.create, true) } : undefined),
    effect: 'none'
  },
  menuOnClick: { def: true, check: bool, effect: 'none' },
  readonly: { def: false, check: bool, effect: 'render' },
  // host rules (UI hints; the server decides)
  can: { def: null, check: fnOrNull, effect: 'render' },
  countsTowardSlot: { def: null, check: fnOrNull, effect: 'render' },
  rangeRule: { def: 'total', check: oneOf(['total', 'perSlot']), effect: 'render' },   // multi-slot verdict (core/layout)
  capacityMode: { def: 'enforce', check: oneOf(['enforce', 'hint']), effect: 'render' },   // 'hint': show capacity, never refuse on it (the server decides)
  isOverbook: { def: null, check: fnOrNull, effect: 'render' },
  // extension points (used by the DOM layer from Phase 2)
  templates: { def: null, check: objOrNull, effect: 'render' },
  hooks: { def: null, check: objOrNull, effect: 'none' },
  contextMenu: { def: null, check: objOrNull, effect: 'none' },                // { items(ctx, defaults) → MenuItem[] }
  quickActions: { def: null, check: fnOrNull, effect: 'none' },               // ev → buttons on the pinned card (menuOnClick: false)
  ui: { def: null, check: objOrNull, effect: 'render' },
  // shell (Phase 4, DOM layer; all optional)
  toolbar: { def: true, check: bool, effect: 'none' },                       // toolbar + clinic strip above the grid
  picker: { def: false, check: v => (typeof v === 'boolean' || isObj(v) ? v : undefined), effect: 'none' },   // clinic panel: true or { open, storageKey, favourites, overlayBelow }
  legend: { def: null, check: v => (v === null || Array.isArray(v) ? v : undefined), effect: 'none' },        // [{ label, color }] in the strip
  toasts: { def: true, check: bool, effect: 'none' },                        // visible messages for refusals and failed saves
  appointmentCreationMode: { def: 'drawer', check: oneOf(['drawer', 'modal']), effect: 'none' },   // where ctx.open() of createRequest shows the host's form
  // data
  cacheSize: { def: 200, check: int(10, 5000), effect: 'none' },           // resource-days kept (LRU)
  // Phase 5: a load that does not answer in `timeout` ms is aborted; a failed load is tried again
  // `retry` times, `retryDelay` ms apart (growing). Loads are reads, so a retry is safe.
  loading: { def: { timeout: 30000, retry: 1, retryDelay: 1000 }, check: v => {
    if (!isObj(v)) return undefined;
    const n = (/** @type {any} */ x, /** @type {number} */ lo, /** @type {number} */ hi) => (x === undefined || (Number.isInteger(x) && x >= lo && x <= hi));
    return n(v.timeout, 0, 600000) && n(v.retry, 0, 5) && n(v.retryDelay, 0, 60000) ? { timeout: 30000, retry: 1, retryDelay: 1000, ...v } : undefined;
  }, effect: 'none' },
  now: { def: null, check: fnOrNull, effect: 'render' },                     // () => wall value; tests and "clinic time"
  resources: { def: null, check: v => v, effect: 'none', init: true, hint: 'cal.resources.set()' },
  provider: { def: null, check: v => v, effect: 'none', init: true, hint: 'create a new instance' },
  events: { def: null, check: v => (Array.isArray(v) ? v : undefined), effect: 'none', init: true, hint: 'cal.events.add() or a provider' },
  timespans: { def: null, check: v => (Array.isArray(v) ? v : undefined), effect: 'none', init: true, hint: 'cal.timespans.set()' },
  active: { def: null, check: v => (v === null || typeof v === 'string' || typeof v === 'number' ? v : undefined), effect: 'none', init: true, hint: 'cal.resources.setActive()' },
  defaultSelection: { def: null, check: fnOrNull, effect: 'none', init: true, hint: 'create a new instance' },
  dev: { def: false, check: v => (v === 'trace' ? v : bool(v)), effect: 'none', init: true, hint: 'create a new instance' }   // true | 'trace'
};

/**
 * **CREATE A CONFIG STORE**
 * @param {Record<string, any>} [options]
 * @param {Object} [env]
 * @param {(code: string, message: string) => void} [env.warn]   receives each warning once
 * @return {{
 *   get(key: string): any,
 *   all(): Record<string, any>,
 *   set(patch: Record<string, any>): { changed: string[], effects: Set<string> }
 * }}
 * @author Alaaldeen Hammad
 */
export function createConfig(options = {}, env = {}) {
  const warned = new Set();
  const warn = (/** @type {string} */ code, /** @type {string} */ msg) => {
    const k = code + msg; if (warned.has(k)) return; warned.add(k);
    if (env.warn) env.warn(code, msg);
  };
  /** @type {Record<string, any>} */
  const values = {};
  for (const [k, spec] of Object.entries(SCHEMA)) values[k] = spec.def;

  /**
   * apply one key; returns true when the stored value changed
   * @param {string} key
   * @param {*} v
   * @param {boolean} initial
   */
  function apply(key, v, initial) {
    const spec = SCHEMA[key];
    if (!spec) { warn('E_CONFIG_UNKNOWN', `Unknown option "${key}" ignored`); return false; }
    if (spec.init && !initial) { warn('E_CONFIG_INIT_ONLY', `"${key}" is read at create(); use ${spec.hint}`); return false; }
    if (v === undefined) return false;
    const n = spec.check(v);
    if (n === undefined) { warn('E_CONFIG_INVALID', `Invalid value for "${key}": ${safe(v)}; keeping ${safe(values[key])}`); return false; }
    if (same(values[key], n)) return false;
    values[key] = n; return true;
  }

  for (const [k, v] of entries(options)) apply(k, v, true);
  if (values.firstHour >= values.lastHour) {
    warn('E_CONFIG_INVALID', `firstHour (${values.firstHour}) must be before lastHour (${values.lastHour}); using 0–24`);
    values.firstHour = 0; values.lastHour = 24;
  }

  return {
    get: key => values[optionName(key)],
    all: () => ({ ...values }),
    set(patch) {
      const before = { firstHour: values.firstHour, lastHour: values.lastHour };
      const changed = entries(patch).filter(([k, v]) => apply(k, v, false)).map(([k]) => k);
      if (values.firstHour >= values.lastHour) {
        warn('E_CONFIG_INVALID', `firstHour must be before lastHour; keeping ${before.firstHour}–${before.lastHour}`);
        Object.assign(values, before);
        for (const k of ['firstHour', 'lastHour']) { const i = changed.indexOf(k); if (i >= 0) changed.splice(i, 1); }
      }
      return { changed, effects: new Set(changed.map(k => SCHEMA[k].effect)) };
    }
  };
}

/** structural equality for option values (arrays and plain objects) */
function same(/** @type {*} */ a, /** @type {*} */ b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  if (isObj(a) && isObj(b) && Object.getPrototypeOf(a) === Object.prototype && Object.getPrototypeOf(b) === Object.prototype) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(k => a[k] === b[k]);
  }
  return false;
}
const safe = (/** @type {*} */ v) => { try { return typeof v === 'function' ? 'a function' : JSON.stringify(v); } catch (e) { return String(v); } };
