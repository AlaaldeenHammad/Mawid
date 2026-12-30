// @ts-check
/**
 * Mawid scheduler: store
 *
 * Holds events, timespans (availability and blocked time) and resources. Records are
 * frozen: a change replaces the record, so a renderer can compare by reference.
 *
 * Index: every event and timespan is listed under each RESOURCE-DAY it covers
 * ('R1|2026-12-20'), so a column-day finds its items without scanning the store
 * An item OWNS the resource-day of its start: that is the
 * unit the data layer loads, caches and replaces.
 *
 * Changes are reported once per batch to one listener (the engine):
 *   { added: Set<id>, updated: Set<id>, removed: Map<id, record>, days: Set<'rid|day'>, timespans: boolean }
 *
 * Public shape of an event (the same shape a provider returns):
 *   { id, resourceId, start: 'YYYY-MM-DDTHH:mm', end, title, status, data, ...custom fields kept }
 * Accepted on input as well: start_date / end_date / resource_id / text (dhtmlx names),
 * and any date input that core/date `toWall` reads.
 *
 * @module mawid/core/store
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { toWall, toWallString, dayKey, DAY } from './date.js';
import { MawidError } from './errors.js';

/**
 * @typedef {string|number} Id
 * @typedef {Readonly<{ id: Id, resourceId: Id|null, start: string, end: string, title: string, status: string, data: Readonly<Record<string, any>>, [k: string]: any }>} EventRecord
 * @typedef {Readonly<{ id: Id, resourceId: Id|null, start: string, end: string, kind: 'available'|'blocked'|'highlight', type: string|null, color: any, capacity: number|null, label: string|null, data: Readonly<Record<string, any>> }>} TimespanRecord
 * @typedef {Readonly<{ id: Id, name: string, groups: ReadonlyArray<Id>, slotMinutes: number|null, capacity: Readonly<{perSlot?: number, overbookPerDay?: number, allowOverbook?: boolean}>|null, color: string|null, data: Readonly<Record<string, any>>, [k: string]: any }>} ResourceRecord
 * @typedef {{ rec: any, s: number, e: number, rid: Id|null, keys: string[] }} Entry
 * @typedef {{ added: Set<Id>, updated: Set<Id>, removed: Map<Id, EventRecord>, days: Set<string>, timespans: boolean, resources: boolean }} Change
 * @typedef {{ resourceId?: Id|null, resourceIds?: Id[], from?: number|string|Date, to?: number|string|Date, filter?: (r: any) => boolean }} Query
 */

const KNOWN_EVENT = new Set(['id', 'resourceId', 'resource_id', 'start', 'end', 'start_date', 'end_date', 'title', 'text', 'status', 'data']);
const KINDS = ['available', 'blocked', 'highlight'];
const isId = (/** @type {*} */ v) => (typeof v === 'string' && v !== '') || (typeof v === 'number' && Number.isFinite(v));
/** resource-day key */
export const rdKey = (/** @type {Id|null} */ rid, /** @type {string} */ day) => `${rid ?? ''}|${day}`;
/** keys of every resource-day [s, e) touches (an end at midnight does not touch the next day) */
function coverKeys(/** @type {Id|null} */ rid, /** @type {number} */ s, /** @type {number} */ e) {
  const out = []; const last = Math.max(s, e - 1);
  for (let d = Math.floor(s / DAY) * DAY; d <= last; d += DAY) out.push(rdKey(rid, dayKey(d)));
  return out;
}
const frozenData = (/** @type {*} */ d) => Object.freeze(d && typeof d === 'object' ? { ...d } : {});

/**
 * **NORMALISE AN EVENT**
 * @param {Record<string, any>} input
 * @return {{ rec: EventRecord, s: number, e: number }}
 * @author Alaaldeen Hammad
 */
export function normalizeEvent(input) {
  if (!input || typeof input !== 'object') throw new MawidError('E_EVENT_INVALID', 'An event must be an object');
  const id = input.id;
  if (!isId(id)) throw new MawidError('E_EVENT_INVALID', 'An event needs an id (string or number)', { input });
  let s, e;
  try { s = toWall(input.start ?? input.start_date); e = toWall(input.end ?? input.end_date); }
  catch (err) { throw new MawidError('E_EVENT_INVALID', `Event ${id}: invalid start or end`, { input }); }
  if (!(e > s)) throw new MawidError('E_EVENT_INVALID', `Event ${id}: end must be after start`, { input });
  /** @type {Record<string, any>} */
  const rec = {
    id, resourceId: input.resourceId ?? input.resource_id ?? null,
    start: toWallString(s), end: toWallString(e),
    title: String(input.title ?? input.text ?? ''), status: String(input.status ?? 'scheduled'),
    data: frozenData(input.data)
  };
  for (const k of Object.keys(input)) if (!KNOWN_EVENT.has(k)) rec[k] = input[k];   // custom fields kept as they are
  return { rec: /** @type {EventRecord} */ (Object.freeze(rec)), s, e };
}

/**
 * **NORMALISE A TIMESPAN**
 * @description kind: 'available' (default; bookable, may carry a capacity), 'blocked' (no
 *   booking) or 'highlight' (display only). `type` is the host's own category,
 *   for example the clinic access type.
 * @param {Record<string, any>} input
 * @param {Id} fallbackId
 * @return {{ rec: TimespanRecord, s: number, e: number }}
 * @author Alaaldeen Hammad
 */
export function normalizeTimespan(input, fallbackId) {
  if (!input || typeof input !== 'object') throw new MawidError('E_EVENT_INVALID', 'A timespan must be an object');
  let s, e;
  try { s = toWall(input.start ?? input.start_date); e = toWall(input.end ?? input.end_date); }
  catch (err) { throw new MawidError('E_EVENT_INVALID', 'Timespan: invalid start or end', { input }); }
  if (!(e > s)) throw new MawidError('E_EVENT_INVALID', 'Timespan: end must be after start', { input });
  const cap = input.capacity;
  const rec = Object.freeze({
    id: isId(input.id) ? input.id : fallbackId,
    resourceId: input.resourceId ?? input.resource_id ?? null,
    start: toWallString(s), end: toWallString(e),
    kind: KINDS.includes(input.kind) ? input.kind : 'available',
    type: input.type ?? null, color: input.color ?? null,
    capacity: Number.isFinite(cap) && cap >= 0 ? cap : null,
    label: input.label ?? null, data: frozenData(input.data)
  });
  return { rec: /** @type {TimespanRecord} */ (rec), s, e };
}

/**
 * **NORMALISE A RESOURCE**
 * @param {Record<string, any>} input
 * @return {ResourceRecord}
 * @author Alaaldeen Hammad
 */
export function normalizeResource(input) {
  if (!input || !isId(input.id)) throw new MawidError('E_EVENT_INVALID', 'A resource needs an id', { input });
  const groups = Array.isArray(input.groups) ? input.groups.slice() : input.groupId !== undefined ? [input.groupId] : [];
  const sm = Number(input.slotMinutes);
  const c = input.capacity;
  const capacity = c && typeof c === 'object' ? Object.freeze({ ...c }) : null;
  return Object.freeze({
    ...input, id: input.id, name: String(input.name ?? input.id), groups: Object.freeze(groups),
    slotMinutes: Number.isInteger(sm) && sm >= 5 ? sm : null, capacity, color: input.color ?? null, data: frozenData(input.data)
  });
}

/**
 * one indexed collection (events or timespans)
 * @param {() => Change} change
 */
function createIndexed(change) {
  /** @type {Map<Id, Entry>} */
  const byId = new Map();
  /** @type {Map<string, Set<Id>>} */
  const byKey = new Map();
  /** @type {Map<string, Set<Id>>} resourceId → ids */
  const byRes = new Map();
  const rk = (/** @type {Id|null} */ r) => String(r ?? '');

  function link(/** @type {Entry} */ en) {
    for (const k of en.keys) { let s = byKey.get(k); if (!s) byKey.set(k, (s = new Set())); s.add(en.rec.id); }
    let r = byRes.get(rk(en.rid)); if (!r) byRes.set(rk(en.rid), (r = new Set())); r.add(en.rec.id);
    byId.set(en.rec.id, en);
    for (const k of en.keys) change().days.add(k);
  }
  function unlink(/** @type {Entry} */ en) {
    for (const k of en.keys) { const s = byKey.get(k); if (s) { s.delete(en.rec.id); if (!s.size) byKey.delete(k); } change().days.add(k); }
    const r = byRes.get(rk(en.rid)); if (r) { r.delete(en.rec.id); if (!r.size) byRes.delete(rk(en.rid)); }
    byId.delete(en.rec.id);
  }
  const entry = (/** @type {{rec:any, s:number, e:number}} */ n) => ({ rec: n.rec, s: n.s, e: n.e, rid: n.rec.resourceId, keys: coverKeys(n.rec.resourceId, n.s, n.e) });

  /**
   * entries matching a query, sorted by start then id
   * @param {Query} q
   * @return {Entry[]}
   */
  function find(q = {}) {
    const from = q.from === undefined ? -Infinity : toWall(q.from);
    const to = q.to === undefined ? Infinity : toWall(q.to);
    const rids = q.resourceIds ? q.resourceIds : q.resourceId !== undefined ? [q.resourceId] : null;
    /** @type {Set<Id>} */
    const ids = new Set();
    if (rids && Number.isFinite(from) && Number.isFinite(to)) {
      // bounded range: walk the resource-day buckets only
      for (const r of rids) for (let d = Math.floor(from / DAY) * DAY; d < to; d += DAY) {
        const b = byKey.get(rdKey(r, dayKey(d))); if (b) b.forEach(id => ids.add(id));
      }
    } else if (rids) {
      for (const r of rids) { const b = byRes.get(rk(r)); if (b) b.forEach(id => ids.add(id)); }
    } else byId.forEach((_, id) => ids.add(id));
    const out = [];
    for (const id of ids) {
      const en = /** @type {Entry} */ (byId.get(id));
      if (en.s < to && en.e > from && (!q.filter || q.filter(en.rec))) out.push(en);
    }
    return out.sort((a, b) => a.s - b.s || cmpId(a.rec.id, b.rec.id));
  }
  return { byId, byKey, link, unlink, entry, find };
}
const cmpId = (/** @type {Id} */ a, /** @type {Id} */ b) => String(a).localeCompare(String(b), 'en', { numeric: true });

/**
 * **CREATE A STORE**
 * @return {ReturnType<typeof buildStore>}
 * @author Alaaldeen Hammad
 */
export function createStore() { return buildStore(); }

function buildStore() {
  let version = 0, depth = 0, tsSeq = 0;
  /** @type {Change|null} */
  let pending = null;
  /** @type {((c: Change) => void)|null} */
  let listener = null;
  const change = () => (pending ||= { added: new Set(), updated: new Set(), removed: new Map(), days: new Set(), timespans: false, resources: false });
  const flush = () => {
    if (depth || !pending) return;
    const c = pending; pending = null; version++;
    if (listener) listener(c);
  };
  /** run fn as one change (nested batches join the outer one) */
  function batch(/** @type {() => any} */ fn) {
    depth++;
    try { return fn(); } finally { depth--; flush(); }
  }

  const ev = createIndexed(change);
  const ts = createIndexed(change);
  /** @type {Map<Id, ResourceRecord>} */
  let resources = new Map();
  /** @type {ReadonlyArray<Readonly<{id: Id, name: string}>>} */
  let groups = [];

  /** record an add/replace in the pending change (removed then re-added in one batch = updated) */
  function mark(/** @type {Id} */ id, /** @type {boolean} */ existed) {
    const c = change();
    if (c.removed.has(id)) { c.removed.delete(id); c.updated.add(id); }
    else if (existed) { if (!c.added.has(id)) c.updated.add(id); }
    else c.added.add(id);
  }

  // ---------- events ----------
  const events = {
    get count() { return ev.byId.size; },
    get: (/** @type {Id} */ id) => ev.byId.get(id)?.rec ?? null,
    has: (/** @type {Id} */ id) => ev.byId.has(id),
    /** numeric start/end of a stored event (wall numbers), or null */
    span(/** @type {Id} */ id) { const en = ev.byId.get(id); return en ? { s: en.s, e: en.e } : null; },
    /** @param {Record<string, any>} input @return {EventRecord} */
    add(input) {
      const n = normalizeEvent(input);
      if (ev.byId.has(n.rec.id)) throw new MawidError('E_EVENT_DUPLICATE', `Event ${n.rec.id} already exists`);
      return batch(() => { ev.link(ev.entry(n)); mark(n.rec.id, false); return n.rec; });
    },
    /** add or replace @param {Record<string, any>} input @return {EventRecord} */
    put(input) {
      const n = normalizeEvent(input);
      return batch(() => {
        const old = ev.byId.get(n.rec.id);
        if (old) ev.unlink(old);
        ev.link(ev.entry(n)); mark(n.rec.id, !!old); return n.rec;
      });
    },
    /**
     * @param {Id} id
     * @param {Record<string, any>} patch  fields to change; `data` is merged
     * @return {EventRecord}
     */
    update(id, patch) {
      const old = ev.byId.get(id);
      if (!old) throw new MawidError('E_EVENT_NOT_FOUND', `No event ${id}`);
      const p = { ...patch }; delete p.id;
      // dhtmlx names in a patch map onto the record fields
      if ('start_date' in p) { p.start = p.start_date; delete p.start_date; }
      if ('end_date' in p) { p.end = p.end_date; delete p.end_date; }
      if ('resource_id' in p) { p.resourceId = p.resource_id; delete p.resource_id; }
      if ('text' in p) { p.title = p.text; delete p.text; }
      const next = { ...old.rec, ...p, data: p.data ? { ...old.rec.data, ...p.data } : old.rec.data };
      return events.put(next);
    },
    /** @param {Id} id @return {EventRecord|null} the removed record */
    remove(id) {
      const old = ev.byId.get(id); if (!old) return null;
      return batch(() => {
        ev.unlink(old);
        const c = change(); c.added.delete(id); c.updated.delete(id); c.removed.set(id, old.rec);
        return old.rec;
      });
    },
    /** give an event a new id (for example the server's id after a create) */
    changeId(/** @type {Id} */ oldId, /** @type {Id} */ newId) {
      if (oldId === newId) return events.get(oldId);
      const old = ev.byId.get(oldId);
      if (!old) throw new MawidError('E_EVENT_NOT_FOUND', `No event ${oldId}`);
      if (ev.byId.has(newId)) throw new MawidError('E_EVENT_DUPLICATE', `Event ${newId} already exists`);
      return batch(() => { events.remove(oldId); return events.add({ ...old.rec, id: newId }); });
    },
    /** @param {Query} [q] @return {EventRecord[]} */
    query: q => ev.find(q).map(en => en.rec),
    /** entries with numeric times, for layout and capacity (internal) @param {Query} [q] */
    entries: q => ev.find(q),
    /**
     * **REPLACE WHAT SOME RESOURCE-DAYS OWN**
     * @description Used by the data layer: removes the events that start in `keys`
     *   (except `keep`) and stores `list` (items that start outside `keys`, or are in
     *   `keep`, are ignored, so a late response can't overwrite other days or a pending change).
     * @param {Set<string>} keys
     * @param {Array<Record<string, any>>} list
     * @param {Set<Id>} [keep]
     * @param {(error: any, input: any) => void} [onInvalid]  given: an invalid record is passed here and
     *   skipped (provider data, 0.9.2); not given: it throws, as for the host's own calls
     */
    replaceDays(keys, list, keep = new Set(), onInvalid) {
      batch(() => {
        for (const k of keys) {
          const b = ev.byKey.get(k); if (!b) continue;
          for (const id of Array.from(b)) {
            const en = /** @type {Entry} */ (ev.byId.get(id));
            if (!keep.has(id) && keys.has(rdKey(en.rid, dayKey(en.s)))) events.remove(id);
          }
        }
        for (const item of list) {
          let n;
          try { n = normalizeEvent(item); } catch (err) { if (!onInvalid) throw err; onInvalid(err, item); continue; }
          if (keep.has(n.rec.id) || !keys.has(rdKey(n.rec.resourceId, dayKey(n.s)))) continue;
          events.put(item);
        }
      });
    },
    clear() { batch(() => { for (const id of Array.from(ev.byId.keys())) events.remove(id); }); }
  };

  // ---------- timespans ----------
  const timespans = {
    get count() { return ts.byId.size; },
    get: (/** @type {Id} */ id) => ts.byId.get(id)?.rec ?? null,
    /** @param {Record<string, any>} input @return {TimespanRecord} */
    add(input) {
      const n = normalizeTimespan(input, 'ts' + (++tsSeq));
      return batch(() => { const old = ts.byId.get(n.rec.id); if (old) ts.unlink(old); ts.link(ts.entry(n)); change().timespans = true; return n.rec; });
    },
    /** remove by id, by filter, or all when called without an argument */
    /** @param {Id|((r: TimespanRecord) => boolean)} [what] */
    remove(what) {
      batch(() => {
        const all = Array.from(ts.byId.values());
        for (const en of all) {
          if (what === undefined || (typeof what === 'function' ? what(en.rec) : en.rec.id === what)) { ts.unlink(en); change().timespans = true; }
        }
      });
    },
    /** @param {Query & {kind?: string}} [q] @return {TimespanRecord[]} */
    query: (q = {}) => ts.find({ ...q, filter: r => (!q.kind || r.kind === q.kind) && (!q.filter || q.filter(r)) }).map(en => en.rec),
    /** @param {Query} [q] */
    entries: q => ts.find(q),
    /**
     * replace the timespans that start in `keys` with `list` (data layer)
     * @param {Set<string>} keys
     * @param {Array<Record<string, any>>} list
     * @param {(error: any, input: any) => void} [onInvalid]  as for events
     */
    replaceDays(keys, list, onInvalid) {
      batch(() => {
        for (const k of keys) {
          const b = ts.byKey.get(k); if (!b) continue;
          for (const id of Array.from(b)) {
            const en = /** @type {Entry} */ (ts.byId.get(id));
            if (keys.has(rdKey(en.rid, dayKey(en.s)))) { ts.unlink(en); change().timespans = true; }
          }
        }
        for (const item of list) {
          let n;
          try { n = normalizeTimespan(item, 'ts' + (++tsSeq)); } catch (err) { if (!onInvalid) throw err; onInvalid(err, item); continue; }
          if (keys.has(rdKey(n.rec.resourceId, dayKey(n.s)))) timespans.add({ ...item, id: n.rec.id });
        }
      });
    },
    clear() { timespans.remove(); }
  };

  // ---------- resources ----------
  const res = {
    /** replace all resources and groups */
    set(/** @type {{groups?: Array<{id: Id, name?: string}>, items?: Array<Record<string, any>>}|Array<Record<string, any>>} */ input) {
      const items = Array.isArray(input) ? input : input?.items || [];
      const gs = Array.isArray(input) ? [] : input?.groups || [];
      batch(() => {
        resources = new Map(items.map(r => { const n = normalizeResource(r); return [n.id, n]; }));
        groups = Object.freeze(gs.map(g => Object.freeze({ id: g.id, name: String(g.name ?? g.id) })));
        change().resources = true;
      });
    },
    get: (/** @type {Id} */ id) => resources.get(id) ?? null,
    list: () => Array.from(resources.values()),
    groups: () => groups,
    update(/** @type {Id} */ id, /** @type {Record<string, any>} */ patch) {
      const old = resources.get(id);
      if (!old) throw new MawidError('E_EVENT_NOT_FOUND', `No resource ${id}`);
      return batch(() => { const n = normalizeResource({ ...old, ...patch, id }); resources.set(id, n); change().resources = true; return n; });
    }
  };

  return {
    get version() { return version; },
    /** one listener; the engine re-emits to the public bus */
    onChange(/** @type {(c: Change) => void} */ fn) { listener = fn; },
    batch, events, timespans, resources: res
  };
}
