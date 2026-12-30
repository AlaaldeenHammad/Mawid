// @ts-check
/**
 * Mawid scheduler: data layer (providers, range cache, stale responses, server refusals)
 *
 * The host owns HTTP, auth and validation through a PROVIDER:
 *   events({ resourceIds, from, to, signal })    → event[]        (required)
 *   timespans({ resourceIds, from, to, signal }) → timespan[]     (optional)
 *   save({ type, event, previous })              → saved event    (optional; throw → revert)
 *   remove(event)                                 → anything       (optional; throw → revert)
 * `from`/`to` are wall strings, half-open [from, to).
 *
 * Mawid owns the rest:
 *   cache       unit = resource-day ('R1|2026-12-20'), LRU of `cacheSize`; visible days are never evicted
 *   batching    one provider call per kind for all missing resource-days of a view
 *   de-dup      a resource-day already being fetched is not fetched again
 *   abort       loads whose days all left the view are aborted (signal)
 *   ordering    every load has a sequence number; a response is applied only to the
 *               resource-days it is still the latest load for (no stale overwrite)
 *   optimistic  changes show at once and are marked pending; a load never overwrites a
 *               pending change; a refusal reverts it, refreshes the affected days and
 *               emits `commitError`
 *   failures    (Phase 5) every resource-day has a state: 'none' | 'loading' | 'loaded' | 'failed'.
 *               A load that does not answer within `timeout` is aborted (E_LOAD_TIMEOUT); a
 *               failed load is tried again `retry.attempts` times after `retry.delay`; days that
 *               still fail stay 'failed' (never 'loaded'), so nothing is booked on data that
 *               was not seen, and are fetched again by the next ensure() (Retry, navigation)
 *
 * @module mawid/core/data
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { MawidError, isAbort } from './errors.js';
import { toWall, toWallString, dayKey, DAY } from './date.js';
import { rdKey } from './store.js';

/**
 * @typedef {string|number} Id
 * @typedef {{ type: 'create'|'move'|'resize'|'update'|'remove', event: any, previous: any }} Change
 * @typedef {{ seq: number, controller: AbortController, keys: string[], promise: Promise<void> }} Load
 */

/**
 * **CHECK A PROVIDER'S SHAPE**
 * @param {*} p
 * @author Alaaldeen Hammad
 */
export function validateProvider(p) {
  if (!p || typeof p !== 'object') throw new MawidError('E_PROVIDER_SHAPE', 'provider must be an object');
  if (typeof p.events !== 'function') throw new MawidError('E_PROVIDER_SHAPE', 'provider.events({ resourceIds, from, to, signal }) is required');
  for (const k of ['timespans', 'save', 'remove']) {
    if (p[k] !== undefined && typeof p[k] !== 'function') throw new MawidError('E_PROVIDER_SHAPE', `provider.${k} must be a function`);
  }
}

/** split 'rid|YYYY-MM-DD' (resource ids may contain '|') */
const splitKey = (/** @type {string} */ k) => { const i = k.lastIndexOf('|'); return { rid: k.slice(0, i), day: k.slice(i + 1) }; };

/**
 * **CREATE THE DATA LAYER**
 * @param {Object} o
 * @param {ReturnType<typeof import('./store.js').createStore>} o.store
 * @param {*} [o.provider]
 * @param {{ emit: (name: string, ...a: any[]) => void, ask: (name: string, ...a: any[]) => Promise<boolean>, has: (name: string) => boolean }} o.bus
 * @param {number} [o.cacheSize=200]
 * @param {number} [o.timeout=30000]  ms per load attempt; 0 = no limit
 * @param {{ attempts?: number, delay?: number }} [o.retry]  tries after a failed load (default 1, 1000 ms)
 * @param {(rid: string) => Id} [o.resolveId]  maps a key's resource part back to the real id (numbers)
 * @author Alaaldeen Hammad
 */
export function createDataLayer(o) {
  const { store, bus } = o;
  const provider = o.provider || null;
  if (provider) validateProvider(provider);
  let cacheSize = o.cacheSize || 200;
  const resolveId = o.resolveId || (r => r);
  let timeout = o.timeout ?? 30000;                                   // ms per attempt; 0 = no limit
  let retry = { attempts: 1, delay: 1000, ...(o.retry || {}) };

  /** @type {Map<string, true>} loaded resource-days, oldest first (LRU) */
  const loaded = new Map();
  /** @type {Map<string, Load>} resource-day → the load currently fetching it */
  const inflight = new Map();
  /** @type {Map<string, number>} resource-day → latest load sequence */
  const latest = new Map();
  /** @type {Map<string, any>} resource-day → the error of its last failed load */
  const failed = new Map();
  /** @type {Map<Id, number>} event id → pending optimistic changes */
  const pending = new Map();
  /** @type {Set<string>} */
  let visible = new Set();
  let seqNo = 0, loading = 0, destroyed = false;

  const pendingIds = () => new Set(pending.keys());
  const touch = (/** @type {string} */ k) => { loaded.delete(k); loaded.set(k, true); };

  /** drop the oldest loaded resource-days that are neither visible nor loading */
  function evict() {
    if (loaded.size <= cacheSize) return;
    const drop = new Set();
    for (const k of loaded.keys()) {
      if (loaded.size - drop.size <= cacheSize) break;
      if (!visible.has(k) && !inflight.has(k)) drop.add(k);
    }
    if (!drop.size) return;
    drop.forEach(k => loaded.delete(k));
    store.batch(() => { store.events.replaceDays(drop, [], pendingIds()); store.timespans.replaceDays(drop, []); });
  }

  /**
   * one provider round (events and timespans) with a time limit
   * @param {any} query
   * @param {AbortSignal} outer  the load's signal (navigation, destroy)
   * @return {Promise<[any, any]>}
   */
  function attempt(query, outer) {
    const ac = new AbortController();
    const stop = () => ac.abort();
    outer.addEventListener('abort', stop, { once: true });
    /** @type {any} */
    let timer;
    const call = Promise.all([
      provider.events({ ...query, signal: ac.signal }),
      provider.timespans ? provider.timespans({ ...query, signal: ac.signal }) : null
    ]);
    const limited = timeout > 0 ? Promise.race([call, new Promise((_, reject) => {
      timer = setTimeout(() => { ac.abort(); reject(new MawidError('E_LOAD_TIMEOUT', `No answer from the provider after ${timeout} ms`, { query })); }, timeout);
    })]) : call;
    // a failed attempt cancels its sibling request (events failed → timespans is not needed)
    return /** @type {Promise<[any, any]>} */ (limited)
      .catch(e => { ac.abort(); throw e; })
      .finally(() => { clearTimeout(timer); outer.removeEventListener('abort', stop); });
  }
  /** wait `ms`, or stop early when the load is aborted */
  const pause = (/** @type {number} */ ms, /** @type {AbortSignal} */ signal) => new Promise(resolve => {
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); signal.removeEventListener('abort', done); resolve(undefined); }
    signal.addEventListener('abort', done, { once: true });
  });

  /**
   * fetch a set of missing resource-days with one call per kind
   * @param {string[]} keys
   * @return {Load}
   */
  function startLoad(keys) {
    const seq = ++seqNo;
    const controller = new AbortController();
    const parts = keys.map(splitKey);
    const rids = Array.from(new Set(parts.map(p => p.rid)));
    const days = parts.map(p => toWall(p.day));
    const from = Math.min(...days), to = Math.max(...days) + DAY;
    const query = { resourceIds: rids.map(resolveId), from: toWallString(from), to: toWallString(to) };
    /** @type {Load} */
    const load = { seq, controller, keys, promise: Promise.resolve() };
    for (const k of keys) { inflight.set(k, load); latest.set(k, seq); failed.delete(k); }
    // listeners of load/loadError read dayState(): the keys stop being 'loading' before they run
    const release = () => { for (const k of keys) if (inflight.get(k) === load) inflight.delete(k); };

    load.promise = (async () => {
      if (++loading === 1) bus.emit('loadingChange', true);
      try {
        // ask only when someone listens, so the request starts in the same tick otherwise
        if (bus.has('beforeLoad') && !(await bus.ask('beforeLoad', { ...query }))) return;
        const signal = controller.signal;
        /** @type {[any, any]} */
        let res;
        for (let n = 0; ; n++) {
          try { res = await attempt(query, signal); break; }
          catch (e) {
            // navigation or destroy: stop; a broken response is a host bug: no retry
            if (signal.aborted || destroyed || (isAbort(e) && !(e instanceof MawidError))) throw e;
            if (n >= retry.attempts || (e instanceof MawidError && e.code === 'E_PROVIDER_RESPONSE')) throw e;
            bus.emit('warning', { code: 'W_LOAD_RETRY', message: `Load failed, trying again (${n + 1}/${retry.attempts})`, cause: e });
            await pause(retry.delay * (n + 1), signal);
            if (signal.aborted || destroyed) return;
          }
        }
        const [evs, tss] = res;
        if (signal.aborted || destroyed) return;
        if (!Array.isArray(evs) || (tss !== null && !Array.isArray(tss))) {
          throw new MawidError('E_PROVIDER_RESPONSE', 'provider.events/timespans must resolve to arrays', { query });
        }
        // only the resource-days this load is still the latest for (a newer refresh wins)
        const own = new Set(keys.filter(k => latest.get(k) === seq));
        if (!own.size) return;
        // one bad record (say an appointment with start = end) must not blank the whole range (0.9.2):
        // it is skipped, the rest is shown, and one warning per load lists what was skipped
        /** @type {Array<{ error: any, input: any }>} */
        const skipped = [];
        const onInvalid = (/** @type {any} */ error, /** @type {any} */ input) => { skipped.push({ error, input }); };
        store.batch(() => {
          store.events.replaceDays(own, evs, pendingIds(), onInvalid);
          if (tss) store.timespans.replaceDays(own, tss, onInvalid);
        });
        if (skipped.length) {
          bus.emit('warning', {
            code: 'E_EVENT_INVALID',
            message: `Skipped ${skipped.length} invalid record${skipped.length > 1 ? 's' : ''} from the provider: ${String(skipped[0].error && skipped[0].error.message).replace(/^\[mawid\] \w+: /, '')}`,
            cause: skipped[0].error, skipped, query: { ...query }
          });
        }
        // a record for a resource this load did not ask for is not shown (a missing or misnamed resourceId)
        const asked = new Set(query.resourceIds.map(String));
        const stray = evs.filter(e => e && typeof e === 'object' && !asked.has(String(e.resourceId ?? e.resource_id)));
        if (stray.length) {
          bus.emit('warning', {
            code: 'E_SETUP',
            message: `The provider returned ${stray.length} appointment${stray.length > 1 ? 's' : ''} for resources it was not asked for (resourceId ${JSON.stringify(stray[0].resourceId ?? stray[0].resource_id ?? null)}; asked: ${query.resourceIds.map(r => JSON.stringify(r)).join(', ')}). They are not shown`,
            stray, query: { ...query }
          });
        }
        own.forEach(touch);
        release();
        evict();
        bus.emit('load', { ...query, events: evs.length, keys: Array.from(own) });
      } catch (error) {
        if (controller.signal.aborted || destroyed || (isAbort(error) && !(error instanceof MawidError))) return;
        // the days this load is still responsible for are marked failed (a newer load may have taken the rest)
        const own = keys.filter(k => latest.get(k) === seq);
        own.forEach(k => failed.set(k, error));
        release();
        // a host listener can call preventDefault() to show its own message instead of the default one
        const info = { ...query, error, keys: own, defaultPrevented: false, preventDefault() { info.defaultPrevented = true; } };
        bus.emit('loadError', info);
      } finally {
        release();
        if (--loading === 0 && !destroyed) bus.emit('loadingChange', false);
      }
    })();
    return load;
  }

  return {
    get isLoading() { return loading > 0; },
    get hasProvider() { return !!provider; },
    /** is this resource-day cached? */
    isLoaded: (/** @type {Id} */ rid, /** @type {string} */ day) => loaded.has(rdKey(rid, day)),
    get cachedDays() { return loaded.size; },
    setCacheSize(/** @type {number} */ n) { cacheSize = n; evict(); },
    /** change the time limit and retry policy (option `loading`) */
    setPolicy(/** @type {{ timeout?: number, retry?: { attempts?: number, delay?: number } }} */ p) {
      if (p.timeout !== undefined) timeout = p.timeout;
      if (p.retry) retry = { ...retry, ...p.retry };
    },
    /**
     * **STATE OF ONE RESOURCE-DAY**
     * @description 'loaded' (data seen), 'loading', 'failed' (last load failed) or 'none'
     *   (never asked). Without a provider every day is 'loaded': the host gave the data.
     * @param {Id} rid
     * @param {string} day  day key
     * @return {'none'|'loading'|'loaded'|'failed'}
     */
    state(rid, day) {
      if (!provider) return 'loaded';
      const k = rdKey(rid, day);
      if (inflight.has(k)) return 'loading';
      if (loaded.has(k)) return 'loaded';
      return failed.has(k) ? 'failed' : 'none';
    },
    /** the failed resource-days that are on screen, with their errors */
    failures: () => Array.from(failed.entries()).filter(([k]) => visible.has(k)).map(([k, error]) => { const { rid, day } = splitKey(k); return { resourceId: resolveId(rid), day, error }; }),

    /**
     * **MAKE SURE RESOURCE-DAYS ARE LOADED**
     * @param {Id[]} rids
     * @param {string[]} days  day keys
     * @return {Promise<void>} resolves when every requested day has been loaded or has failed
     */
    ensure(rids, days) {
      if (!provider || destroyed) return Promise.resolve();
      /** @type {Set<Promise<void>>} */
      const waits = new Set();
      const missing = [];
      for (const r of rids) for (const d of days) {
        const k = rdKey(r, d);
        const f = inflight.get(k);
        if (f) waits.add(f.promise);
        else if (!loaded.has(k)) missing.push(k);
        else touch(k);
      }
      if (missing.length) waits.add(startLoad(missing).promise);
      return Promise.all(waits).then(() => undefined);
    },

    /**
     * **THE VIEW CHANGED**
     * @description Remembers the visible resource-days (never evicted) and aborts loads
     *   whose resource-days are all off screen.
     * @param {string[]} keys
     */
    retain(keys) {
      visible = new Set(keys);
      /** @type {Set<Load>} */
      const loads = new Set(inflight.values());
      for (const l of loads) {
        if (l.keys.some(k => visible.has(k))) continue;
        l.controller.abort();
        for (const k of l.keys) if (inflight.get(k) === l) inflight.delete(k);
      }
    },

    /**
     * **FORGET CACHED DAYS**
     * @description They are fetched again the next time they are needed; what is on screen
     *   stays until the new data arrives. A load already running for them is superseded.
     * @param {{ resourceIds?: Id[], from?: any, to?: any }} [q]  nothing = everything
     * @return {string[]} the invalidated keys
     */
    invalidate(q = {}) {
      const from = q.from === undefined ? -Infinity : toWall(q.from);
      const to = q.to === undefined ? Infinity : toWall(q.to);
      const rids = q.resourceIds ? new Set(q.resourceIds.map(String)) : null;
      const hit = (/** @type {string} */ k) => {
        const { rid, day } = splitKey(k); const d = toWall(day);
        return (!rids || rids.has(rid)) && d < to && d + DAY > from;
      };
      const keys = new Set([...loaded.keys(), ...inflight.keys()].filter(hit));
      for (const k of keys) { loaded.delete(k); inflight.delete(k); failed.delete(k); latest.set(k, ++seqNo); }
      return Array.from(keys);
    },

    /** is an optimistic change waiting for the provider? */
    isPending: (/** @type {Id} */ id) => pending.has(id),

    /**
     * **COMMIT A CHANGE (OPTIMISTIC)**
     * @description Applies the change to the store now, then asks the provider. Resolves with
     *   the stored record (the provider's saved version when it returns one; a new server id
     *   replaces the temporary one). On refusal: reverts, refreshes the affected days, emits
     *   `commitError` and rejects with the provider's error.
     * @param {Change} change
     * @param {(keys: string[]) => void} onRevert  the engine reloads these resource-days if visible
     * @return {Promise<any>}
     */
    async commit(change, onRevert) {
      const { type, previous } = change;
      const id = type === 'remove' ? previous.id : change.event.id;
      // 1. optimistic
      /** @type {any} */
      let rec = null;
      if (type === 'create') rec = store.events.add(change.event);
      else if (type === 'remove') store.events.remove(id);
      else rec = store.events.put(change.event);
      const fn = type === 'remove' ? provider && provider.remove : provider && provider.save;
      if (!fn) return rec;
      pending.set(id, (pending.get(id) || 0) + 1);
      if (pending.get(id) === 1) bus.emit('pendingChange', { id, pending: true });
      /** the record's id now (a create gets the server's id) */
      let cur = id;
      const done = (/** @type {Id} */ x) => {
        const n = (pending.get(x) || 1) - 1;
        if (n > 0) { pending.set(x, n); return; }
        pending.delete(x);
        if (!destroyed) bus.emit('pendingChange', { id: cur, pending: false });
      };
      let released = false;
      try {
        // 2. ask the provider
        const result = type === 'remove' ? await fn.call(provider, previous) : await fn.call(provider, { type, event: rec, previous });
        if (destroyed) return rec;
        if (type !== 'remove' && result && typeof result === 'object' && !Array.isArray(result)) {
          // the server's version wins (new id, normalised fields)
          store.batch(() => {
            if (result.id !== undefined && result.id !== id && store.events.has(id)) { store.events.changeId(id, result.id); cur = result.id; }
            rec = store.events.put({ ...(store.events.get(result.id ?? id) || rec), ...result });
          });
        }
        return rec;
      } catch (error) {
        if (destroyed) throw error;
        // 3. refused: put things back as they were
        store.batch(() => {
          if (type === 'create') store.events.remove(id);
          else if (type === 'remove') { if (!store.events.has(id)) store.events.add(previous); }
          else store.events.put(previous);
        });
        const keys = new Set();
        for (const r of [previous, rec]) if (r) keys.add(rdKey(r.resourceId, dayKey(toWall(r.start))));
        // no longer pending, so the refresh below may replace the reverted record
        done(id); released = true;
        const ks = Array.from(keys);
        ks.forEach(k => { loaded.delete(k); latest.set(k, ++seqNo); inflight.delete(k); });
        onRevert(ks);
        // a host listener can call preventDefault() to show its own message instead of the default toast
        const info = { change: { type, event: rec, previous }, error, defaultPrevented: false, preventDefault() { info.defaultPrevented = true; } };
        bus.emit('commitError', info);
        throw error;
      } finally {
        if (!released) done(id);
      }
    },

    /** abort everything; responses that still arrive are ignored */
    destroy() {
      destroyed = true;
      new Set(inflight.values()).forEach(l => l.controller.abort());
      inflight.clear(); loaded.clear(); pending.clear(); failed.clear();
    }
  };
}
