/**
 * Mawid scheduler: core/layout tests (packing, stacks, slots, capacity, range checks)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { pack, stacks, slotAt, usageAt, check, nearestFree, rulesFor, DEFAULT_RULES } from '../../src/core/layout.js';
import { toWall } from '../../src/core/date.js';

const W = s => toWall('2026-12-20T' + s);
const item = (id, s, e, extra = {}) => ({ rec: { id, status: 'scheduled', ...extra }, s: W(s), e: W(e) });
const span = (s, e, extra = {}) => ({ rec: { kind: 'available', capacity: null, ...extra }, s: W(s), e: W(e) });
const managed = (o = {}) => ({ ...rulesFor({ slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 1, allowOverbook: true, ...o } }) });

describe('pack', () => {
  it('overlapping events share lanes; separate clusters reset', () => {
    const m = pack([item('a', '09:00', '10:00'), item('b', '09:15', '09:30'), item('c', '09:30', '09:45'), item('d', '09:40', '10:00'), item('e', '11:00', '11:15')]);
    expect(Object.fromEntries(m)).toEqual({
      a: { col: 0, cols: 3 }, b: { col: 1, cols: 3 }, c: { col: 1, cols: 3 }, d: { col: 2, cols: 3 }, e: { col: 0, cols: 1 }
    });
    expect(pack([]).size).toBe(0);
  });
  it('stable order for equal starts (numeric-aware ids)', () => {
    const m = pack([item('e10', '09:00', '09:15'), item('e9', '09:00', '09:15')]);
    expect(m.get('e9').col).toBe(0); expect(m.get('e10').col).toBe(1);
  });
});

describe('stacks', () => {
  const its = [item(1, '09:00', '09:15'), item(2, '09:05', '09:20'), item(3, '09:10', '09:25'), item(4, '09:30', '09:45'), item(5, '09:00', '09:15', { status: 'draft' })];
  it('min 0 = never stack', () => {
    expect(stacks(its, { min: 0, step: 15, dayKey: 'd' }).every(x => x.type === 'event')).toBe(true);
  });
  it('groups of min or more starting in one slot collapse; expanded and skipped stay', () => {
    const out = stacks(its, { min: 3, step: 15, dayKey: 'd', skip: r => r.status === 'draft' });
    expect(out.map(x => x.type)).toEqual(['stack', 'event', 'event']);
    expect(out[0]).toMatchObject({ key: 'd|36', s: W('09:00'), e: W('09:15') });
    expect(out[0].items.map(i => i.rec.id)).toEqual([1, 2, 3]);
    const open = stacks(its, { min: 3, step: 15, dayKey: 'd', expanded: new Set(['d|36']), skip: r => r.status === 'draft' });
    expect(open.every(x => x.type === 'event')).toBe(true);
  });
});

describe('slots', () => {
  it('align to an available timespan start, else to midnight; short last slot', () => {
    const ts = [span('08:05', '09:00'), span('10:00', '11:00', { kind: 'blocked' })];
    expect(slotAt(W('08:19'), 15, ts)).toMatchObject({ start: W('08:05'), end: W('08:20') });
    expect(slotAt(W('08:21'), 15, ts)).toMatchObject({ start: W('08:20') });
    expect(slotAt(W('08:55'), 15, ts)).toMatchObject({ start: W('08:50'), end: W('09:00') });
    const out = slotAt(W('10:07'), 15, ts);
    expect(out).toMatchObject({ start: W('10:00'), timespan: null });
    expect(out.blocked).toBeTruthy();
    expect(slotAt(W('07:59'), 30, [])).toMatchObject({ start: W('07:30'), end: W('08:00') });
  });
});

describe('usage', () => {
  const ts = [span('08:00', '11:00', { type: 'new' }), span('12:00', '13:00', { capacity: 1 }), span('13:00', '14:00', { kind: 'blocked' })];
  const evs = [
    item(1, '08:00', '08:15'), item(2, '08:00', '08:30'), item(3, '08:15', '08:30', { addon: 1 }),
    item(4, '15:00', '15:15', { status: 'overbook' }), item(5, '12:00', '12:15')
  ];
  const day = (o = {}) => ({ events: evs, timespans: ts, rules: managed(), now: null, ...o });

  it('counts overlaps per slot (legacy: everything except add-ons when the host says so)', () => {
    expect(usageAt(W('08:00'), day())).toMatchObject({ booked: 2, perSlot: 2, free: 0, state: 'full', inAvailability: true });
    expect(usageAt(W('08:20'), day())).toMatchObject({ booked: 2, free: 0, state: 'full' });
    const hostRules = { ...managed(), countsTowardSlot: r => r.addon != 1 };
    expect(usageAt(W('08:20'), day({ rules: hostRules }))).toMatchObject({ booked: 1, free: 1, state: 'partial' });
    expect(usageAt(W('08:45'), day())).toMatchObject({ booked: 0, state: 'free', timespan: { type: 'new' } });
    expect(usageAt(W('08:00'), day({ excludeId: 1 }))).toMatchObject({ booked: 1, free: 1 });
  });
  it('timespan capacity overrides perSlot; blocked; outside; overbooks counted per day', () => {
    expect(usageAt(W('12:00'), day())).toMatchObject({ perSlot: 1, booked: 1, state: 'full' });
    expect(usageAt(W('13:30'), day())).toMatchObject({ blocked: true, state: 'blocked' });
    expect(usageAt(W('15:00'), day())).toMatchObject({ inAvailability: false, state: 'outside', free: 0, overbookToday: 1, overbookLimit: 1, allowOverbook: true });
    expect(usageAt(W('15:00'), day({ excludeId: 4 })).overbookToday).toBe(0);
  });
  it('a day without availability is all "outside" (overbook positions)', () => {
    expect(usageAt(W('09:00'), day({ timespans: [] }))).toMatchObject({ state: 'outside', hasAvailability: false, free: 0 });
    expect(usageAt(W('09:00'), day()).hasAvailability).toBe(true);
  });
  it('past is by day: today stays bookable, earlier days are past', () => {
    expect(usageAt(W('08:00'), day({ now: W('17:00') })).past).toBe(false);
    expect(usageAt(W('08:00'), day({ now: toWall('2026-12-21T00:00') })).past).toBe(true);
  });
});

describe('check (one verdict for create, move, resize)', () => {
  const ts = [span('08:00', '10:00'), span('10:00', '10:30', { kind: 'blocked' })];
  const evs = [item(1, '08:30', '08:45'), item(2, '08:30', '08:45'), item(9, '16:00', '16:15', { status: 'overbook' })];
  const day = (o = {}) => ({ events: evs, timespans: ts, rules: managed(), now: null, ...o });

  it('ok, segments per slot', () => {
    const v = check(W('08:00'), W('08:30'), day());
    expect(v).toMatchObject({ ok: true, overbook: false, reason: null });
    expect(v.segs.map(s => s.state)).toEqual(['ok', 'ok']);
  });
  it('full, blocked, past reasons (first problem wins); segments show each slot', () => {
    expect(check(W('08:15'), W('08:45'), day())).toMatchObject({ ok: false, reason: 'full' });
    expect(check(W('08:15'), W('08:45'), day()).segs.map(s => s.state)).toEqual(['ok', 'full']);
    expect(check(W('09:45'), W('10:15'), day()).reason).toBe('blocked');
    expect(check(W('08:00'), W('08:15'), day({ now: W('09:00') })).ok).toBe(true);          // earlier today: fine
    const tomorrow = toWall('2026-12-21T09:00');
    expect(check(W('08:00'), W('08:15'), day({ now: tomorrow }))).toMatchObject({ ok: false, reason: 'past', past: true });
    expect(check(W('08:00'), W('08:15'), day({ now: tomorrow, allowPast: true }))).toMatchObject({ ok: true, past: true });
    expect(check(W('08:00'), W('08:00'), day()).ok).toBe(false);
  });
  it('a day without availability: overbook rules apply (no "closed" rule)', () => {
    expect(check(W('08:00'), W('08:15'), day({ timespans: [] }))).toMatchObject({ ok: false, overbook: true, reason: 'overbookLimit' });
    expect(check(W('08:00'), W('08:15'), day({ timespans: [], rules: managed({ overbookPerDay: 2 }) }))).toMatchObject({ ok: true, overbook: true });
    expect(check(W('08:00'), W('08:15'), day({ timespans: [], rules: managed({ allowOverbook: false }) })).reason).toBe('overbookNotAllowed');
  });
  it('range rule: the total (default) vs each slot', () => {
    // 2 places per slot; one patient in 09:00 and one in 09:15
    const two = [item(1, '09:00', '09:15'), item(2, '09:15', '09:30')];
    const d = (o = {}) => ({ events: two, timespans: ts, rules: managed(), now: null, ...o });
    expect(check(W('09:00'), W('09:30'), d())).toMatchObject({ ok: false, reason: 'full', booked: 2, perSlot: 2 });
    expect(check(W('09:00'), W('09:30'), d()).segs.map(s => s.state)).toEqual(['ok', 'ok']);   // meters still per slot
    expect(check(W('09:00'), W('09:30'), d({ rangeRule: 'perSlot' }))).toMatchObject({ ok: true, booked: 2 });
    expect(check(W('09:00'), W('09:30'), d({ excludeId: 2 }))).toMatchObject({ ok: true, booked: 1 });
    // a single slot: both rules agree
    expect(check(W('09:00'), W('09:15'), d()).ok).toBe(true);
    // a timespan's own capacity counts as the limit
    const tight = [span('08:00', '10:00', { capacity: 1 })];
    expect(check(W('09:30'), W('09:45'), d({ timespans: tight }))).toMatchObject({ ok: true, perSlot: 1 });
    expect(check(W('16:00'), W('16:15'), d()).perSlot).toBe(null);
  });
  it('moving an event out of a full slot frees its own place', () => {
    expect(check(W('08:30'), W('08:45'), day()).reason).toBe('full');
    expect(check(W('08:30'), W('08:45'), day({ excludeId: 1 })).ok).toBe(true);
  });
  it('overbooks: allowed under the daily limit, refused at the limit or when not allowed', () => {
    expect(check(W('16:00'), W('16:15'), day())).toMatchObject({ ok: false, overbook: true, reason: 'overbookLimit' });
    expect(check(W('16:30'), W('16:45'), day({ excludeId: 9 }))).toMatchObject({ ok: true, overbook: true });
    expect(check(W('16:30'), W('16:45'), day({ rules: managed({ overbookPerDay: 2 }) }))).toMatchObject({ ok: true, overbook: true });
    expect(check(W('16:30'), W('16:45'), day({ rules: managed({ allowOverbook: false, overbookPerDay: 5 }) })).reason).toBe('overbookNotAllowed');
    // a range that starts inside availability and runs past it is an overbook
    expect(check(W('09:45'), W('10:00'), day()).overbook).toBe(false);
  });
  it('capacity_mode hint (0.9.1): counted and shown, never refused; past and blocked still refuse', () => {
    const hint = (o = {}) => ({ ...managed(o), hint: true });
    expect(check(W('08:30'), W('08:45'), day({ rules: hint() }))).toMatchObject({ ok: true, overbook: true, reason: null, booked: 2 });
    expect(check(W('08:15'), W('08:45'), day({ rules: hint() })).segs.map(s => s.state)).toEqual(['ok', 'ob']);
    expect(check(W('09:00'), W('09:30'), { events: [item(1, '09:00', '09:15'), item(2, '09:15', '09:30')], timespans: ts, rules: hint(), now: null })).toMatchObject({ ok: true, overbook: true });
    expect(check(W('16:00'), W('16:15'), day({ rules: hint({ allowOverbook: false }) }))).toMatchObject({ ok: true, overbook: true });
    expect(check(W('09:45'), W('10:15'), day({ rules: hint() })).reason).toBe('blocked');
    expect(check(W('08:00'), W('08:15'), day({ rules: hint(), now: toWall('2026-12-21T09:00') })).reason).toBe('past');
    expect(rulesFor(null, { capacity_mode: 'hint' }).hint).toBe(true);
    expect(rulesFor(null).hint).toBe(false);
    expect(rulesFor({ capacity: { overbookPerDay: Infinity, allowOverbook: true } }).overbookPerDay).toBe(Infinity);
    expect(check(W('16:30'), W('16:45'), day({ rules: managed({ overbookPerDay: Infinity }) }))).toMatchObject({ ok: true, overbook: true });
  });
  it('no capacity settings: one per slot, no overbooks', () => {
    const r = rulesFor({ slotMinutes: 15 });
    expect(check(W('08:30'), W('08:45'), { events: evs, timespans: ts, rules: r }).reason).toBe('full');
    expect(check(W('08:00'), W('08:15'), { events: evs, timespans: ts, rules: r }).ok).toBe(true);
    expect(check(W('16:00'), W('16:15'), { events: evs, timespans: ts, rules: r }).reason).toBe('overbookNotAllowed');
  });
});

describe('nearestFree', () => {
  const ts = [span('08:00', '10:00')];
  const full = [item(1, '08:30', '08:45'), item(2, '08:30', '08:45'), item(3, '08:45', '09:00'), item(4, '08:45', '09:00')];
  const d = { events: full, timespans: ts, rules: managed(), now: null };
  const b = { min: W('07:00'), max: W('17:00') };
  it('the same start when free, else the closest later or earlier start', () => {
    expect(nearestFree(W('08:00'), 15 * 60000, d, b)).toBe(W('08:00'));
    expect(nearestFree(W('08:45'), 15 * 60000, d, b)).toBe(W('09:00'));
    expect(nearestFree(W('08:35'), 15 * 60000, d, b)).toBe(W('08:15'));
  });
  it('null when nothing fits within bounds or distance', () => {
    expect(nearestFree(W('08:30'), 30 * 60000, d, { min: W('08:30'), max: W('09:00') })).toBe(null);
    expect(nearestFree(W('12:00'), 15 * 60000, d, { ...b, maxDistance: 30 * 60000 })).toBe(null);
  });
});

describe('rulesFor', () => {
  it('defaults: one per slot, no overbooks; partial configs fill in; host predicates', () => {
    expect(rulesFor(null, { time_step: 20 })).toMatchObject({ step: 20, perSlot: 1, overbookPerDay: 0, allowOverbook: false });
    expect(rulesFor({ slotMinutes: 10, capacity: { overbookPerDay: 2, allowOverbook: 1 } })).toMatchObject({ step: 10, perSlot: 1, overbookPerDay: 2, allowOverbook: true });
    const f = r => r.x === 1;
    expect(rulesFor({ capacity: { perSlot: 'x' } }, { countsTowardSlot: f, isOverbook: f })).toMatchObject({ step: 15, perSlot: 1, countsTowardSlot: f, isOverbook: f });
    expect(DEFAULT_RULES.isOverbook({ status: 'overbook' })).toBe(true);
    expect(DEFAULT_RULES.countsTowardSlot({})).toBe(true);
  });
});
