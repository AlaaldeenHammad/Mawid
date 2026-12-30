// @ts-check
/**
 * Mawid scheduler: layout and capacity (pure functions, no DOM)
 *
 * Ported from the approved design prototype (layoutDay, slotUsage, rangeCheck,
 * nearestFree; src/render/capsules.js: stack) and made generic.
 *
 * Times are wall numbers (core/date). Items are store entries { rec, s, e }.
 *
 * CAPACITY RULES
 *   Every resource has `capacity: { perSlot, overbookPerDay, allowOverbook }`; missing
 *   values default to ONE appointment per slot and NO overbooks.
 *   - inside an 'available' timespan: up to perSlot per slot (a timespan's own
 *     `capacity` overrides perSlot);
 *   - outside availability (including a day with no availability at all, as in classic schedulers):
 *     an OVERBOOK, allowed when allowOverbook and fewer than overbookPerDay are on that day;
 *   - 'blocked' timespans can't be booked.
 * Counting follows the classic clinic-scheduling rules:
 *   booked in a slot   = events overlapping the slot for which countsTowardSlot(ev) is true
 *                        (default: all; e.g. ev => ev.addon != 1 to leave add-ons out)
 *   overbooks on a day = events on that resource-day for which isOverbook(ev) is true
 *                        (default: status 'overbook'; e.g. ev => ev.overbook == 1)
 * The event being moved or resized is excluded (excludeId), so it never counts against itself.
 * Multi-slot ranges (`rangeRule`):
 *   'total'    (default, the classic rule most booking servers enforce) the range is full when
 *              ALL counted events touching it reach the smallest perSlot in it;
 *   'perSlot'  every slot is checked on its own (more lenient).
 *   Slot meters always show each slot's own count.
 * PAST is by day: earlier days are past (today is fully bookable). Booking
 * on a past day needs `allowPast` (the host's `can('bookPast')`, typically a user permission);
 * the verdict then says `past: true` so the host can confirm.
 * The server stays the authority: these numbers are what the UI shows and what the host
 * posts to its checks.
 *
 * @module mawid/core/layout
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { MINUTE, DAY } from './date.js';

/**
 * @typedef {string|number} Id
 * @typedef {{ rec: any, s: number, e: number }} Item
 * @typedef {{
 *   step: number,
 *   perSlot: number,
 *   overbookPerDay: number,
 *   allowOverbook: boolean,
 *   countsTowardSlot: (rec: any) => boolean,
 *   isOverbook: (rec: any) => boolean,
 *   hint?: boolean
 * }} Rules
 *   hint: capacityMode 'hint' (0.9.1): capacity is counted and shown, but check() never
 *   refuses on it (full, overbookNotAllowed, overbookLimit); a range over capacity is
 *   reported as `overbook: true`. Past and blocked time still refuse.
 * @typedef {{ events: Item[], timespans: Item[], rules: Rules, now?: number|null, excludeId?: Id|null, allowPast?: boolean, rangeRule?: 'total'|'perSlot' }} DayInput
 *   events and timespans of ONE resource-day (core/store entries)
 * @typedef {'blocked'|'free'|'partial'|'full'|'outside'} SlotState
 * @typedef {{
 *   start: number, end: number, timespan: any|null, inAvailability: boolean, hasAvailability: boolean, blocked: boolean, past: boolean,
 *   booked: number, perSlot: number, free: number,
 *   overbookToday: number, overbookLimit: number, allowOverbook: boolean, state: SlotState
 * }} Usage
 * @typedef {'ok'|'ob'|'full'|'blocked'|'past'} SegState
 * @typedef {{ ok: boolean, overbook: boolean, past: boolean, reason: null|'past'|'blocked'|'full'|'overbookNotAllowed'|'overbookLimit',
 *   booked: number, perSlot: number|null, segs: {start:number, end:number, state: SegState}[] }} Verdict
 *   booked = counted events touching the whole range (the number a host sends to its server); perSlot = smallest limit in it
 */

/** Defaults: one appointment per slot, no overbooks; generic counting predicates. */
export const DEFAULT_RULES = Object.freeze({
  step: 15, perSlot: 1, overbookPerDay: 0, allowOverbook: false,
  countsTowardSlot: () => true, isOverbook: (/** @type {any} */ r) => r.status === 'overbook'
});

/**
 * **RULES FOR A RESOURCE**
 * @param {{ slotMinutes?: number|null, capacity?: {perSlot?: number, overbookPerDay?: number, allowOverbook?: boolean}|null }|null} resource
 * @param {{ timeStep?: number, countsTowardSlot?: Function|null, isOverbook?: Function|null, capacityMode?: string, time_step?: number, capacity_mode?: string }} [cfg]
 *   (time_step and capacity_mode: the option aliases, still accepted)
 * @return {Rules}
 * @author Alaaldeen Hammad
 */
export function rulesFor(resource, cfg = {}) {
  const c = (resource && resource.capacity) || {};
  const num = (/** @type {*} */ v, /** @type {number} */ d) => (Number.isFinite(v) && v >= 0 ? v : d);
  return {
    step: (resource && resource.slotMinutes) || cfg.timeStep || cfg.time_step || DEFAULT_RULES.step,
    perSlot: num(c.perSlot, DEFAULT_RULES.perSlot),
    // Infinity: no daily limit (0.9.1; e.g. the host's server keeps it); the grid then shows the count only
    overbookPerDay: c.overbookPerDay === Infinity ? Infinity : num(c.overbookPerDay, DEFAULT_RULES.overbookPerDay),
    allowOverbook: c.allowOverbook === undefined ? DEFAULT_RULES.allowOverbook : !!c.allowOverbook,
    countsTowardSlot: /** @type {any} */ (cfg.countsTowardSlot) || DEFAULT_RULES.countsTowardSlot,
    isOverbook: /** @type {any} */ (cfg.isOverbook) || DEFAULT_RULES.isOverbook,
    hint: (cfg.capacityMode ?? cfg.capacity_mode) === 'hint'
  };
}

/**
 * **OVERLAP PACKING**
 * @description Clusters of overlapping events share the column width: each event gets a
 *   lane `col` out of `cols` lanes in its cluster. Stable order: start, then id.
 * @param {Item[]} items
 * @return {Map<Id, {col: number, cols: number}>}
 * @author Alaaldeen Hammad
 */
export function pack(items) {
  const sorted = items.slice().sort((a, b) => a.s - b.s || String(a.rec.id).localeCompare(String(b.rec.id), 'en', { numeric: true }));
  /** @type {Map<Id, {col: number, cols: number}>} */
  const out = new Map();
  /** @type {{it: Item, col: number}[]} */
  let cluster = [];
  /** @type {number[]} lane → end of its last event */
  let lanes = [];
  let clusterEnd = -Infinity;
  const flush = () => { const n = lanes.length; for (const c of cluster) out.set(c.it.rec.id, { col: c.col, cols: n }); cluster = []; lanes = []; };
  for (const it of sorted) {
    if (cluster.length && it.s >= clusterEnd) flush();
    let col = lanes.findIndex(end => end <= it.s);
    if (col === -1) { col = lanes.length; lanes.push(it.e); } else lanes[col] = it.e;
    cluster.push({ it, col }); clusterEnd = Math.max(clusterEnd, it.e);
  }
  flush();
  return out;
}

/**
 * **STACKS (+N)**
 * @description Events starting in the same slot collapse into one stack when there are at
 *   least `min` of them (capsule themes with a stack threshold). Expanded stack keys stay
 *   as separate events. `skip(rec)` items (for example drafts) are never stacked.
 * @param {Item[]} items  one resource-day, in display order
 * @param {{ min: number, step: number, dayKey: string, expanded?: Set<string>, skip?: (rec: any) => boolean }} o
 * @return {Array<{type: 'event', item: Item} | {type: 'stack', key: string, items: Item[], s: number, e: number}>}
 * @author Alaaldeen Hammad
 */
export function stacks(items, o) {
  /** @type {Array<{type: 'event', item: Item} | {type: 'stack', key: string, items: Item[], s: number, e: number}>} */
  const out = [];
  if (!o.min) { for (const it of items) out.push({ type: 'event', item: it }); return out; }
  const keyOf = (/** @type {Item} */ it) => `${o.dayKey}|${Math.floor(((it.s % DAY) + DAY) % DAY / MINUTE / o.step)}`;
  /** @type {Map<string, Item[]>} */
  const by = new Map();
  for (const it of items) { if (o.skip && o.skip(it.rec)) continue; const k = keyOf(it); const g = by.get(k); if (g) g.push(it); else by.set(k, [it]); }
  const done = new Set();
  for (const it of items) {
    if (o.skip && o.skip(it.rec)) { out.push({ type: 'event', item: it }); continue; }
    const k = keyOf(it); const g = /** @type {Item[]} */ (by.get(k));
    if (g.length < o.min || (o.expanded && o.expanded.has(k))) { out.push({ type: 'event', item: it }); continue; }
    if (done.has(k)) continue; done.add(k);
    out.push({ type: 'stack', key: k, items: g, s: Math.min(...g.map(x => x.s)), e: Math.min(...g.map(x => x.e)) });
  }
  return out;
}

/**
 * **THE SLOT THAT CONTAINS A TIME**
 * @description Inside an available timespan, slots are aligned to the timespan's start
 *   (as availability slots usually are); elsewhere to midnight.
 * @param {number} at
 * @param {number} step  minutes
 * @param {Item[]} timespans  one resource-day
 * @return {{ start: number, end: number, timespan: Item|null, blocked: Item|null }}
 * @author Alaaldeen Hammad
 */
export function slotAt(at, step, timespans) {
  const ms = step * MINUTE;
  let avail = null, blocked = null;
  for (const t of timespans) {
    if (at < t.s || at >= t.e) continue;
    if (t.rec.kind === 'blocked') blocked = blocked || t;
    else if (t.rec.kind === 'available') avail = avail || t;
  }
  const base = avail ? avail.s : Math.floor(at / DAY) * DAY;
  const start = base + Math.floor((at - base) / ms) * ms;
  let end = start + ms;
  if (avail && end > avail.e) end = avail.e;   // a block that isn't a multiple of the step ends with a short slot
  return { start, end, timespan: avail, blocked };
}

/**
 * **USAGE OF ONE SLOT**
 * @description How many places a slot has, how many are booked and what state it is in.
 * @param {number} at  any time inside the slot
 * @param {DayInput} d
 * @return {Usage}
 * @author Alaaldeen Hammad
 */
export function usageAt(at, d) {
  const r = d.rules;
  const sl = slotAt(at, r.step, d.timespans);
  let booked = 0, overbookToday = 0;
  for (const it of d.events) {
    if (d.excludeId !== undefined && d.excludeId !== null && it.rec.id === d.excludeId) continue;
    if (it.s < sl.end && it.e > sl.start && r.countsTowardSlot(it.rec)) booked++;
    if (r.isOverbook(it.rec)) overbookToday++;
  }
  const inAvailability = !!sl.timespan;
  const perSlot = inAvailability && sl.timespan && sl.timespan.rec.capacity !== null ? sl.timespan.rec.capacity : r.perSlot;
  const free = inAvailability ? Math.max(0, perSlot - booked) : 0;
  // past is by day: today is fully bookable
  const past = d.now !== undefined && d.now !== null && Math.floor(sl.start / DAY) < Math.floor(d.now / DAY);
  const hasAvailability = d.timespans.some(t => t.rec.kind === 'available');
  /** @type {SlotState} */
  let state;
  if (sl.blocked) state = 'blocked';
  else if (!inAvailability) state = 'outside';
  else state = free <= 0 ? 'full' : booked > 0 ? 'partial' : 'free';
  return {
    start: sl.start, end: sl.end, timespan: sl.timespan ? sl.timespan.rec : null, inAvailability, hasAvailability, blocked: !!sl.blocked, past,
    booked, perSlot, free, overbookToday, overbookLimit: r.overbookPerDay, allowOverbook: r.allowOverbook, state
  };
}

/**
 * **CAN [from, to) BE BOOKED?**
 * @description One verdict for create, move, resize and stretch. Segment states (one per
 *   slot, for the grid): ok, ob (would be an overbook), full, blocked, past. The first
 *   problem found is the reason. See the module header for the range and past rules.
 * @param {number} from
 * @param {number} to
 * @param {DayInput} d
 * @return {Verdict}
 * @author Alaaldeen Hammad
 */
export function check(from, to, d) {
  /** @type {Verdict['segs']} */
  const segs = [];
  /** @type {Verdict['reason']} */
  let reason = null;
  let ob = false, obToday = 0, past = false, inside = false, minCap = Infinity;
  const r = d.rules;
  for (let t = from; t < to;) {
    const u = usageAt(t, d);
    const end = Math.min(u.end, to);
    /** @type {SegState} */
    let st;
    if (u.past) past = true;
    if (u.past && !d.allowPast) { st = 'past'; reason = reason || 'past'; }
    else if (u.blocked) { st = 'blocked'; reason = reason || 'blocked'; }
    else if (!u.inAvailability) { st = 'ob'; ob = true; obToday = u.overbookToday; }
    else {
      inside = true; minCap = Math.min(minCap, u.perSlot);
      if (u.free > 0) st = 'ok';
      else if (r.hint) { st = 'ob'; ob = true; }   // capacity as a hint: a full slot reads as an overbook, never a refusal
      else { st = 'full'; if (d.rangeRule === 'perSlot') reason = reason || 'full'; }
    }
    segs.push({ start: t, end, state: st });
    t = end;
  }
  // the number a host sends to its server: every counted event touching the range (the moved one excluded)
  let booked = 0;
  for (const it of d.events) {
    if (d.excludeId !== undefined && d.excludeId !== null && it.rec.id === d.excludeId) continue;
    if (it.s < to && it.e > from && r.countsTowardSlot(it.rec)) booked++;
  }
  if (!reason && ob) {
    if (r.hint) { /* the host's server decides overbooks */ }
    else if (!r.allowOverbook) reason = 'overbookNotAllowed';
    else if (obToday >= r.overbookPerDay) reason = 'overbookLimit';
  } else if (!reason && inside && d.rangeRule !== 'perSlot' && booked >= minCap) {
    if (r.hint) ob = true; else reason = 'full';
  }
  return { ok: !reason && segs.length > 0, overbook: ob, past, reason, booked, perSlot: inside ? minCap : null, segs };
}

/**
 * **NEAREST FREE START**
 * @description Closest start (searching later and earlier in steps) where [start, start+len)
 *   can be booked without overbooking, within [min, max). Used by "echo" in multi mode.
 * @param {number} start
 * @param {number} len  milliseconds
 * @param {DayInput} d
 * @param {{ min: number, max: number, maxDistance?: number }} bounds  maxDistance in ms (default 2 h)
 * @return {number|null}
 * @author Alaaldeen Hammad
 */
export function nearestFree(start, len, d, bounds) {
  const step = d.rules.step * MINUTE;
  const base = Math.round(start / step) * step;
  const far = bounds.maxDistance ?? 120 * MINUTE;
  for (let dist = 0; dist <= far; dist += step) {
    for (const m of dist ? [base + dist, base - dist] : [base]) {
      if (m < bounds.min || m + len > bounds.max) continue;
      const v = check(m, m + len, d);
      if (v.ok && !v.overbook) return m;
    }
  }
  return null;
}
