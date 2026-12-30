// @ts-check
/**
 * Mawid scheduler: headless engine
 *
 * Everything an instance does without a DOM: options, events (bus), store, data loading,
 * navigation, modes, capacity. Phase 2's `create(container, options)` wraps an engine and
 * adds rendering and interaction; the engine also runs on its own in Node (tests, or a
 * host that wants the scheduling logic without Mawid's UI).
 *
 * Instance API (the non-UI part):
 *   get(key) set(patch)                                         options
 *   date view range columns() setDate() setView() next() prev() today()   navigation
 *   mode setMode() resources.{set,get,list,groups,update,setActive,select,toggle,active,selection}
 *   events.{get,query,add,update,remove}  timespans.{set,add,remove,query}
 *   refresh() reload() isLoading ready()                        data
 *   capacity() check() findFree() dayInput()                    capacity
 *   on() off() once() batch() use() destroy() isDestroyed getState()
 *
 * Navigation methods return Promise<boolean>: false when a before-event vetoed.
 * Event CRUD methods change the store at once (optimistic) and return a Promise of the
 * stored record; with a provider it settles after the provider answered.
 *
 * @module mawid/core/engine
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { createConfig } from './config.js';
import { createBus } from './events.js';
import { mark } from './debug.js';
import { createStore, rdKey } from './store.js';
import { createDataLayer } from './data.js';
import { createController, MULTI, SINGLE } from './modes.js';
import { rulesFor, usageAt, check as checkRange, nearestFree } from './layout.js';
import { MawidError } from './errors.js';
import * as D from './date.js';

export const VERSION = '0.10.2';   // kept equal to package.json by tests/contract

/**
 * @typedef {string|number} Id
 * @typedef {{ install: (cal: any, options?: any) => (void | (() => void)), name?: string }} Plugin
 */

/**
 * **CREATE A HEADLESS ENGINE**
 * @param {import('../types.js').MawidOptions} [options]  see core/config SCHEMA and docs/guide/options.md
 * @return {import('../types.js').MawidEngine}
 * @author Alaaldeen Hammad
 */
export function createEngine(options = {}) { return /** @type {any} */ (build(options)); }

/** @param {Record<string, any>} options */
function build(options) {
  let destroyed = false;
  const devMode = !!(options && options.dev);
  const trace = !!(options && options.dev === 'trace');
  const bus = createBus({
    onError: (err, name) => warn('E_HANDLER', `A "${name}" handler threw: ${err && /** @type {any} */ (err).message || err}`, err),
    onVeto: trace ? (name, i, n, fn) => console.debug(`[mawid] ${name}: vetoed by handler ${i + 1} of ${n}${fn.name ? ` (${fn.name})` : ''}`) : undefined
  });
  if (trace) {
    // dev: 'trace': every notification and before-event in the console, in order
    const emit = bus.emit, ask = bus.ask;
    bus.emit = (name, ...a) => { if (name !== 'warning') console.debug(`[mawid] ${name}`, ...a); emit(name, ...a); };
    bus.ask = (name, ...a) => { console.debug(`[mawid] ${name}?`, ...a); return ask(name, ...a); };
  }
  if (devMode) {
    // dev: loads as measures in the browser's performance panel (mawid:load, from first request to last answer)
    bus.on('loadingChange', on => mark(on ? 'mawid:load:start' : '', on ? '' : 'mawid:load', 'mawid:load:start'));
  }
  /** warnings go to the bus ('warning') and, in dev mode, to the console */
  /**
   * @param {string} code
   * @param {string} message
   * @param {unknown} [cause]
   */
  function warn(code, message, cause) {
    bus.emit('warning', { code, message, cause });
    if (devMode && typeof console !== 'undefined') console.warn(`[mawid] ${code}: ${message}`);
  }
  /** @type {ReturnType<typeof createConfig>} */
  const cfg = createConfig(options, { warn: (code, msg) => warn(code, msg) });
  const store = createStore();
  /** @type {Map<string, Id>} String(id) → real id, so numeric resource ids survive cache keys */
  const idMap = new Map();
  const remember = (/** @type {Id} */ id) => { idMap.set(String(id), id); return id; };

  const data = createDataLayer({
    store, bus, provider: cfg.get('provider'), cacheSize: cfg.get('cacheSize'),
    timeout: cfg.get('loading').timeout, retry: { attempts: cfg.get('loading').retry, delay: cfg.get('loading').retryDelay },
    resolveId: r => idMap.get(r) ?? r
  });

  // ---------- state ----------
  const now = () => { const f = cfg.get('now'); return D.toWall(f ? f() : new Date()); };
  let date = D.dayStart(cfg.get('date') ?? now());
  let view = cfg.get('view');

  // re-emit store changes for the renderer (Phase 2) and the host
  store.onChange(c => bus.emit('dataChange', c));

  // initial data
  const initRes = cfg.get('resources');
  if (initRes) { store.resources.set(initRes); store.resources.list().forEach(r => remember(r.id)); }
  store.batch(() => {
    for (const e of cfg.get('events') || []) store.events.put(e);
    for (const t of cfg.get('timespans') || []) store.timespans.add(t);
  });

  /** default first multi selection: the active resource plus others from its groups (up to 4) */
  function defaultSelection(/** @type {Id|null} */ active) {
    const a = active === null ? null : store.resources.get(active);
    if (!a) return active === null ? [] : [active];
    const same = store.resources.list().filter(r => r.id !== a.id && r.groups.some(g => a.groups.includes(g))).map(r => r.id);
    return [a.id].concat(same).slice(0, Math.min(4, modes ? modes.limit : 4));
  }
  const firstRes = store.resources.list()[0];
  /** @type {ReturnType<typeof createController>} */
  const modes = createController({
    config: cfg.all(),
    active: cfg.get('active') ?? (firstRes ? firstRes.id : null),
    defaultSelection: cfg.get('defaultSelection') || defaultSelection,
    onChange(st, prev) {
      if (st.active !== null) remember(st.active);
      if (st.mode !== prev.mode || st.enabled !== prev.enabled || st.limit !== prev.limit) bus.emit('modeChange', st, prev);
      if (st.active !== prev.active) bus.emit('resourceChange', st.active, prev.active);
      if (st.selection.join('\u0000') !== prev.selection.join('\u0000')) bus.emit('selectionChange', st.selection, prev.selection);
      sync();
    }
  });
  if (modes.active !== null) remember(modes.active);

  // ---------- range and columns ----------
  /** visible day starts for a date and view (single mode); multi mode is always one day */
  function daysFor(/** @type {number} */ d, /** @type {string} */ v) {
    if (modes.isMulti() || v === 'day') return [D.dayStart(d)];
    const ws = D.startOf(d, 'week', cfg.get('weekStart'));
    const all = Array.from({ length: 7 }, (_, i) => ws + i * D.DAY);
    if (v === 'week') return all;
    const wd = cfg.get('workDays');
    const work = all.filter(x => wd.includes(D.weekday(x)));
    return work.length ? work : all;
  }
  const days = () => daysFor(date, view);
  function range() {
    const ds = days();
    return { from: D.toWallString(ds[0]), to: D.toWallString(ds[ds.length - 1] + D.DAY), days: ds.map(D.dayKey) };
  }
  const columns = () => modes.columns(days().map(D.dayKey), D.dayKey(date));

  /** load what the visible columns need; abort what left the screen */
  function sync() {
    if (destroyed) return Promise.resolve();
    const cols = columns();
    data.retain(cols.map(c => rdKey(c.resourceId, c.day)));
    const rids = Array.from(new Set(cols.map(c => c.resourceId)));
    const ds = Array.from(new Set(cols.map(c => c.day)));
    // multi mode: each resource needs only the one day, so rids × days is exact in both modes
    return data.ensure(rids, ds);
  }

  // ---------- guards ----------
  const alive = () => { if (destroyed) throw new MawidError('E_DESTROYED', 'This instance was destroyed'); };
  /** @template {(...a: any[]) => any} F @param {F} fn @return {F} */
  const guard = fn => /** @type {F} */ ((...a) => { alive(); return fn(...a); });

  // ---------- navigation ----------
  /**
   * change date and/or view, asking before-events first
   * @param {number} nd
   * @param {string} nv
   */
  async function go(nd, nv) {
    nd = D.dayStart(nd);
    const dateChanges = nd !== date, viewChanges = nv !== view;
    if (!dateChanges && !viewChanges) return true;
    if (viewChanges && !(await bus.ask('beforeViewChange', { from: view, to: nv }))) return false;
    if (dateChanges && !(await bus.ask('beforeDateChange', { from: D.dayKey(date), to: D.dayKey(nd) }))) return false;
    if (destroyed) return false;
    const pd = date, pv = view;
    date = nd; view = nv;
    if (viewChanges) { cfg.set({ view: nv }); bus.emit('viewChange', nv, pv); }
    if (dateChanges) bus.emit('dateChange', D.dayKey(nd), D.dayKey(pd));
    sync();
    return true;
  }
  const stepDays = () => (modes.isMulti() || view === 'day' ? 1 : 7);

  // ---------- events CRUD ----------
  /** @param {any} prev @param {any} next */
  function kindOf(prev, next) {
    const ps = D.toWall(prev.start), pe = D.toWall(prev.end), ns = D.toWall(next.start), ne = D.toWall(next.end);
    if (pe - ps !== ne - ns) return 'resize';
    if (ps !== ns || prev.resourceId !== next.resourceId) return 'move';
    return 'update';
  }
  let tmpSeq = 0;
  const AFTER = { create: 'eventCreate', move: 'eventMove', resize: 'eventResize', update: 'eventUpdate', remove: 'eventRemove' };
  /**
   * @param {import('./data.js').Change} change
   */
  async function commit(change) {
    const rec = await data.commit(change, keys => {
      // reload only the affected resource-days that are on screen
      const vis = new Set(columns().map(c => rdKey(c.resourceId, c.day)));
      if (keys.some(k => vis.has(k))) sync();
    });
    bus.emit(AFTER[change.type], change.type === 'remove' ? change.previous : rec, change.previous);
    return change.type === 'remove' ? change.previous : rec;
  }
  const events = {
    get: guard((/** @type {Id} */ id) => store.events.get(id)),
    /** @param {import('./store.js').Query} [q] */
    query: guard(q => store.events.query(q)),
    /** a new event without an id gets a temporary one ('mw-tmp-1'…); the provider's saved id replaces it */
    add: guard((/** @type {Record<string, any>} */ ev) => commit({ type: 'create', event: ev && (ev.id === undefined || ev.id === null) ? { ...ev, id: `mw-tmp-${++tmpSeq}` } : ev, previous: null })),
    update: guard((/** @type {Id} */ id, /** @type {Record<string, any>} */ patch) => {
      const prev = store.events.get(id);
      if (!prev) return Promise.reject(new MawidError('E_EVENT_NOT_FOUND', `No event ${id}`));
      const p = { ...patch };
      if ('start_date' in p) { p.start = p.start_date; delete p.start_date; }
      if ('end_date' in p) { p.end = p.end_date; delete p.end_date; }
      if ('resource_id' in p) { p.resourceId = p.resource_id; delete p.resource_id; }
      if ('text' in p) { p.title = p.text; delete p.text; }
      const next = { ...prev, ...p, id: prev.id, data: p.data ? { ...prev.data, ...p.data } : prev.data };
      // normalise start/end so the kind of change can be told apart
      next.start = D.toWallString(D.toWall(next.start)); next.end = D.toWallString(D.toWall(next.end));
      return commit({ type: kindOf(prev, next), event: next, previous: prev });
    }),
    remove: guard((/** @type {Id} */ id) => {
      const prev = store.events.get(id);
      if (!prev) return Promise.reject(new MawidError('E_EVENT_NOT_FOUND', `No event ${id}`));
      return commit({ type: 'remove', event: null, previous: prev });
    }),
    /** is a change to this event waiting for the provider? */
    isPending: (/** @type {Id} */ id) => data.isPending(id)
  };

  // ---------- resources ----------
  const resources = {
    set: guard((/** @type {any} */ input) => {
      store.resources.set(input);
      store.resources.list().forEach(r => remember(r.id));
      if (modes.active === null && store.resources.list().length) modes.setActive(store.resources.list()[0].id);
      bus.emit('resourcesChange');
    }),
    get: guard((/** @type {Id} */ id) => store.resources.get(id)),
    list: guard(() => store.resources.list()),
    groups: guard(() => store.resources.groups()),
    update: guard((/** @type {Id} */ id, /** @type {Record<string, any>} */ patch) => { const r = store.resources.update(id, patch); bus.emit('resourcesChange'); return r; }),
    /** the single-mode resource (the working clinic) */
    get active() { return modes.active; },
    selection: () => modes.selection(),
    isFull: () => modes.isFull(),
    setActive: guard((/** @type {Id} */ id) => modes.setActive(id)),
    select: guard((/** @type {Id[]} */ ids) => modes.select(ids)),
    toggle: guard((/** @type {Id} */ id) => modes.toggleResource(id))
  };

  // ---------- timespans ----------
  const timespans = {
    /** replace one resource-day's timespans */
    set: guard((/** @type {Id} */ rid, /** @type {any} */ day, /** @type {any[]} */ spans) => {
      store.timespans.replaceDays(new Set([rdKey(rid, D.dayKey(D.toWall(day)))]), (spans || []).map(s => ({ ...s, resourceId: rid })));
    }),
    add: guard((/** @type {Record<string, any>} */ t) => store.timespans.add(t)),
    remove: guard((/** @type {any} */ what) => store.timespans.remove(what)),
    query: guard((/** @type {any} */ q) => store.timespans.query(q))
  };

  // ---------- capacity ----------
  /**
   * **CAPACITY INPUT FOR ONE RESOURCE-DAY**
   * @param {Id} rid
   * @param {number|string|Date} at  any time on that day
   * @param {{ excludeId?: Id|null, to?: number }} [o]  `to` extends the events window past midnight
   * @return {import('./layout.js').DayInput}
   */
  function dayInput(rid, at, o = {}) {
    const d0 = D.dayStart(at);
    const to = Math.max(d0 + D.DAY, o.to ?? 0);
    return {
      events: store.events.entries({ resourceId: rid, from: d0, to }),
      timespans: store.timespans.entries({ resourceId: rid, from: d0, to }),
      rules: rulesFor(store.resources.get(rid), { timeStep: cfg.get('timeStep'), countsTowardSlot: cfg.get('countsTowardSlot'), isOverbook: cfg.get('isOverbook'), capacityMode: cfg.get('capacityMode') }),
      now: now(), excludeId: o.excludeId ?? null,
      // booking on an earlier day needs the host's permission (can('bookPast'))
      allowPast: api.can('bookPast', { resourceId: rid, day: D.dayKey(d0) }),
      rangeRule: cfg.get('rangeRule')
    };
  }
  /** wall numbers in results → wall strings for the public API */
  const pubUsage = (/** @type {import('./layout.js').Usage} */ u) => ({ ...u, start: D.toWallString(u.start), end: D.toWallString(u.end) });

  // ---------- plugins ----------
  /** @type {Array<() => void>} */
  const disposers = [];

  const api = {
    version: VERSION,
    // options
    get: guard((/** @type {string} */ k) => cfg.get(k)),
    set: guard((/** @type {Record<string, any>} */ patch) => {
      const { changed, effects } = cfg.set(patch);
      if (!changed.length) return changed;
      if (changed.includes('enableMultiMode')) modes.setEnabled(cfg.get('enableMultiMode'));
      if (changed.includes('maxColumns')) modes.setLimit(cfg.get('maxColumns'));
      if (changed.includes('cacheSize')) data.setCacheSize(cfg.get('cacheSize'));
      if (changed.includes('loading')) { const l = cfg.get('loading'); data.setPolicy({ timeout: l.timeout, retry: { attempts: l.retry, delay: l.retryDelay } }); }
      if (changed.includes('view') && cfg.get('view') !== view) { const pv = view; view = cfg.get('view'); bus.emit('viewChange', view, pv); }
      if (changed.includes('date')) { const pd = date; date = D.dayStart(cfg.get('date')); if (pd !== date) bus.emit('dateChange', D.dayKey(date), D.dayKey(pd)); }
      if (effects.has('range')) sync();
      bus.emit('configChange', changed);
      return changed;
    }),
    /** the clinic's current wall time ('YYYY-MM-DDTHH:mm'), from the `now` option when set */
    now: guard(() => D.toWallString(now())),
    // navigation
    get date() { return D.dayKey(date); },
    get view() { return view; },
    get range() { return range(); },
    columns: guard(columns),
    setDate: guard((/** @type {any} */ d) => go(D.toWall(d), view)),
    setView: guard((/** @type {string} */ v) => {
      if (!['day', 'workweek', 'week'].includes(v)) return Promise.reject(new MawidError('E_CONFIG_INVALID', `Unknown view "${v}"`));
      return go(date, v);
    }),
    next: guard(() => go(D.add(date, stepDays(), 'day'), view)),
    prev: guard(() => go(D.add(date, -stepDays(), 'day'), view)),
    today: guard(() => go(now(), view)),
    // modes
    get mode() { return modes.mode; },
    setMode: guard((/** @type {string} */ m) => modes.setMode(m === MULTI ? MULTI : SINGLE)),
    // data
    events, resources, timespans,
    get isLoading() { return data.isLoading; },
    /** resolves when everything on screen has been loaded (or failed) */
    ready: guard(() => sync()),
    /** fetch again (default: what is on screen); resolves when done */
    refresh: guard((/** @type {{resourceId?: Id, resourceIds?: Id[], from?: any, to?: any}} */ q = {}) => {
      data.invalidate({ resourceIds: q.resourceIds || (q.resourceId !== undefined ? [q.resourceId] : undefined), from: q.from, to: q.to });
      return sync();
    }),
    /** forget the whole cache and load the view again */
    reload: guard(() => { data.invalidate(); return sync(); }),
    /** load again the days on screen whose last load failed (they are never kept as loaded) */
    retry: guard(() => sync()),
    /** 'loaded' | 'loading' | 'failed' | 'none' for one resource-day (always 'loaded' without a provider) */
    dayState: guard((/** @type {Id} */ rid, /** @type {any} */ day) => data.state(rid, D.dayKey(D.toWall(day)))),
    /** the failed resource-days on screen: [{ resourceId, day, error }] */
    failures: guard(() => data.failures()),
    // capacity
    /** usage of the slot containing `at` */
    capacity: guard((/** @type {Id} */ rid, /** @type {any} */ at, /** @type {{excludeId?: Id}} */ o = {}) => {
      const w = D.toWall(at);
      return pubUsage(usageAt(w, dayInput(rid, w, o)));
    }),
    /** can [from, to) be booked on this resource? (one verdict for create, move, resize) */
    check: guard((/** @type {Id} */ rid, /** @type {any} */ from, /** @type {any} */ to, /** @type {{excludeId?: Id}} */ o = {}) => {
      const f = D.toWall(from), t = D.toWall(to);
      const v = checkRange(f, t, dayInput(rid, f, { ...o, to: t }));
      // Phase 5: nothing is booked on a day whose appointments were not seen (still loading, or failed)
      const ds = data.state(rid, D.dayKey(D.dayStart(f)));
      if (ds !== 'loaded') return { ...v, ok: false, reason: ds === 'failed' ? 'loadFailed' : 'notLoaded', segs: v.segs.map(s => ({ ...s, start: D.toWallString(s.start), end: D.toWallString(s.end) })) };
      return { ...v, segs: v.segs.map(s => ({ ...s, start: D.toWallString(s.start), end: D.toWallString(s.end) })) };
    }),
    /** nearest start (wall string) where `minutes` fit without overbooking, within the visible hours */
    findFree: guard((/** @type {Id} */ rid, /** @type {any} */ at, /** @type {number} */ minutes, /** @type {{maxDistance?: number}} */ o = {}) => {
      const w = D.toWall(at); const d0 = D.dayStart(w);
      if (data.state(rid, D.dayKey(d0)) !== 'loaded') return null;   // a free place is only known on seen data
      const r = nearestFree(w, minutes * D.MINUTE, dayInput(rid, w), {
        min: d0 + cfg.get('firstHour') * D.HOUR, max: d0 + cfg.get('lastHour') * D.HOUR,
        maxDistance: o.maxDistance !== undefined ? o.maxDistance * D.MINUTE : undefined
      });
      return r === null ? null : D.toWallString(r);
    }),
    dayInput: guard(dayInput),
    /** rules (step, capacity) of a resource */
    rules: guard((/** @type {Id} */ rid) => rulesFor(store.resources.get(rid), { timeStep: cfg.get('timeStep'), countsTowardSlot: cfg.get('countsTowardSlot'), isOverbook: cfg.get('isOverbook'), capacityMode: cfg.get('capacityMode') })),
    /**
     * UI hint from the host (`can` option); the server decides. Default: allowed, except
     * 'bookPast' (booking on an earlier day), which a host must grant explicitly.
     */
    can: guard((/** @type {string} */ action, /** @type {any} */ ctx) => {
      const f = cfg.get('can');
      if (!f) return action !== 'bookPast';
      try { const v = f(action, ctx); return action === 'bookPast' ? v === true : v !== false; }
      catch (e) { warn('E_HANDLER', `can() threw: ${/** @type {any} */ (e).message}`, e); return false; }
    }),
    // bus
    on: guard((/** @type {string} */ n, /** @type {any} */ fn) => bus.on(n, fn)),
    once: guard((/** @type {string} */ n, /** @type {any} */ fn) => bus.once(n, fn)),
    off: (/** @type {string} */ n, /** @type {any} */ fn) => { if (!destroyed) bus.off(n, fn); },
    /** for UI layers and plugins: send a notification on this instance's bus */
    emit: guard((/** @type {string} */ n, /** @type {any[]} */ ...a) => bus.emit(n, ...a)),
    /** for UI layers and plugins: run a before-event; resolves false when a handler vetoed */
    ask: guard((/** @type {string} */ n, /** @type {any[]} */ ...a) => bus.ask(n, ...a)),
    /** does anything listen to this event? (a UI layer skips work nobody waits for) */
    listens: (/** @type {string} */ n) => !destroyed && bus.has(n),
    batch: guard((/** @type {() => any} */ fn) => store.batch(fn)),
    /** install a plugin: install(cal, options) may return a dispose function */
    use: guard((/** @type {Plugin} */ plugin, /** @type {any} */ opts) => {
      if (!plugin || typeof plugin.install !== 'function') throw new MawidError('E_CONFIG_INVALID', 'A plugin needs install(cal, options)');
      const d = plugin.install(api, opts);
      if (typeof d === 'function') disposers.push(d);
      return api;
    }),
    getState: guard(() => ({ mode: modes.mode, date: D.dayKey(date), view, range: range(), active: modes.active, selection: modes.selection(), isLoading: data.isLoading })),
    get isDestroyed() { return destroyed; },
    /** removes listeners, aborts requests, disposes plugins; safe to call twice */
    destroy() {
      if (destroyed) return;
      bus.emit('destroy');
      destroyed = true;
      for (const d of disposers.splice(0)) { try { d(); } catch (e) { /* a plugin's cleanup must not stop ours */ } }
      data.destroy();
      bus.clear();
      store.onChange(() => {});
    }
  };

  // first load for the initial view (no await: the host listens to 'load' / 'loadError', or awaits ready())
  sync();
  return api;
}
