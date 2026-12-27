/**
 * Mawid scheduler: core/store tests
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, vi } from 'vitest';
import { createStore, normalizeEvent, normalizeTimespan, normalizeResource, rdKey } from '../../src/core/store.js';
import { generate } from '../../fixtures/synthetic.js';

const ev = (id, start, end, extra = {}) => ({ id, resourceId: 'A', start, end, title: 'P' + id, ...extra });

describe('normalise', () => {
  it('events: provider and dhtmlx names, custom fields kept, frozen', () => {
    const r = normalizeEvent({ id: 7, resource_id: 'A', start_date: '2026/12/20 09:00', end_date: new Date(2026, 11, 20, 9, 15), text: 'Lina', hrn: '123', data: { a: 1 } }).rec;
    expect(r).toEqual({ id: 7, resourceId: 'A', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'Lina', status: 'scheduled', data: { a: 1 }, hrn: '123' });
    expect(Object.isFrozen(r)).toBe(true);
    expect(Object.isFrozen(r.data)).toBe(true);
    expect(normalizeEvent({ id: 'x', start: '2026-12-20T09:00', end: '2026-12-20T10:00' }).rec.resourceId).toBe(null);
  });
  it('events: invalid input throws E_EVENT_INVALID', () => {
    for (const bad of [null, {}, { id: '' }, { id: 1, start: 'x', end: 'y' }, ev(1, '2026-12-20T10:00', '2026-12-20T10:00'), ev(1, '2026-12-20T10:00', '2026-12-20T09:00')]) {
      expect(() => normalizeEvent(bad)).toThrow(/E_EVENT_INVALID/);
    }
  });
  it('timespans and resources', () => {
    const t = normalizeTimespan({ resourceId: 'A', start: '2026-12-20T08:00', end: '2026-12-20T11:00', type: 'new', capacity: 3, kind: 'weird' }, 'f1').rec;
    expect(t).toMatchObject({ id: 'f1', kind: 'available', type: 'new', capacity: 3, label: null });
    expect(normalizeTimespan({ id: 9, start: '2026-12-20T08:00', end: '2026-12-20T09:00', kind: 'blocked', capacity: -1 }, 'x').rec).toMatchObject({ id: 9, kind: 'blocked', capacity: null });
    expect(() => normalizeTimespan(null, 'x')).toThrow();
    expect(() => normalizeTimespan({ start: 'a', end: 'b' }, 'x')).toThrow();
    expect(() => normalizeTimespan({ start: '2026-12-20T09:00', end: '2026-12-20T08:00' }, 'x')).toThrow();
    const r = normalizeResource({ id: 'A', groupId: 'G1', slotMinutes: '20', capacity: { perSlot: 2 }, extra: 1 });
    expect(r).toMatchObject({ id: 'A', name: 'A', groups: ['G1'], slotMinutes: 20, capacity: { perSlot: 2 }, color: null, extra: 1 });
    expect(normalizeResource({ id: 2, groups: ['a', 'b'], slotMinutes: 3 })).toMatchObject({ groups: ['a', 'b'], slotMinutes: null, capacity: null });
    expect(() => normalizeResource({})).toThrow();
  });
});

describe('events', () => {
  it('add / get / update (data merged) / remove / duplicates / not found', () => {
    const s = createStore();
    const a = s.events.add(ev(1, '2026-12-20T09:00', '2026-12-20T09:15', { data: { x: 1 } }));
    expect(s.events.get(1)).toBe(a);
    expect(() => s.events.add(ev(1, '2026-12-20T09:00', '2026-12-20T09:15'))).toThrow(/E_EVENT_DUPLICATE/);
    const b = s.events.update(1, { start_date: '2026-12-20T10:00', end_date: '2026-12-20T10:30', text: 'New', resource_id: 'B', data: { y: 2 }, id: 99 });
    expect(b).toMatchObject({ id: 1, resourceId: 'B', start: '2026-12-20T10:00', end: '2026-12-20T10:30', title: 'New', data: { x: 1, y: 2 } });
    expect(a.start).toBe('2026-12-20T09:00');              // old record untouched (immutable)
    expect(() => s.events.update(5, {})).toThrow(/E_EVENT_NOT_FOUND/);
    expect(s.events.remove(1)).toBe(b);
    expect(s.events.remove(1)).toBe(null);
    expect(s.events.count).toBe(0);
    expect(s.events.span(1)).toBe(null);
  });
  it('query by resource and half-open range, sorted by start then id (numeric aware)', () => {
    const s = createStore();
    s.batch(() => {
      s.events.add(ev('e10', '2026-12-20T09:00', '2026-12-20T09:30'));
      s.events.add(ev('e9', '2026-12-20T09:00', '2026-12-20T09:15'));
      s.events.add(ev('e1', '2026-12-20T08:00', '2026-12-20T09:00'));
      s.events.add(ev('b1', '2026-12-20T09:00', '2026-12-20T10:00', { resourceId: 'B' }));
      s.events.add(ev('n1', '2026-12-21T09:00', '2026-12-21T10:00'));
    });
    const ids = q => s.events.query(q).map(r => r.id);
    expect(ids({ resourceId: 'A', from: '2026-12-20T09:00', to: '2026-12-20T09:15' })).toEqual(['e9', 'e10']);   // e1 ends at 09:00: excluded
    expect(ids({ resourceId: 'A' })).toEqual(['e1', 'e9', 'e10', 'n1']);
    expect(ids({ resourceIds: ['A', 'B'], from: '2026-12-20', to: '2026-12-21' })).toEqual(['e1', 'b1', 'e9', 'e10']);
    expect(ids({})).toHaveLength(5);
    expect(ids({ from: '2026-12-21' })).toEqual(['n1']);
    expect(ids({ resourceId: 'A', filter: r => r.id === 'n1' })).toEqual(['n1']);
    expect(ids({ resourceId: 'Z' })).toEqual([]);
    expect(s.events.entries({ resourceId: 'B' })[0]).toMatchObject({ rid: 'B', keys: ['B|2026-12-20'] });
  });
  it('an event crossing midnight is indexed on both days; an end at midnight is not', () => {
    const s = createStore();
    s.events.add(ev('x', '2026-12-20T23:30', '2026-12-21T00:30'));
    s.events.add(ev('y', '2026-12-20T23:00', '2026-12-21T00:00'));
    expect(s.events.query({ resourceId: 'A', from: '2026-12-21', to: '2026-12-22' }).map(r => r.id)).toEqual(['x']);
    expect(s.events.entries({ resourceId: 'A', from: '2026-12-20', to: '2026-12-21' }).find(e => e.rec.id === 'y').keys).toEqual(['A|2026-12-20']);
  });
  it('changes are reported once per batch, removed-then-re-added = updated', () => {
    const s = createStore(); const fn = vi.fn(); s.onChange(fn);
    s.events.add(ev(1, '2026-12-20T09:00', '2026-12-20T09:15'));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.version).toBe(1);
    fn.mockClear();
    s.batch(() => {
      s.events.add(ev(2, '2026-12-20T09:00', '2026-12-20T09:15'));
      s.events.update(2, { title: 'x' });                 // still "added" in this batch
      s.events.remove(1); s.events.put(ev(1, '2026-12-21T09:00', '2026-12-21T09:15'));
      s.batch(() => s.events.add(ev(3, '2026-12-20T10:00', '2026-12-20T10:15')));
    });
    expect(fn).toHaveBeenCalledTimes(1);
    const c = fn.mock.calls[0][0];
    expect([...c.added].sort()).toEqual([2, 3]);
    expect([...c.updated]).toEqual([1]);
    expect(c.removed.size).toBe(0);
    expect([...c.days].sort()).toEqual(['A|2026-12-20', 'A|2026-12-21']);
    s.batch(() => { s.events.add(ev(4, '2026-12-20T11:00', '2026-12-20T11:15')); s.events.remove(4); });
    expect(fn.mock.calls[1][0].added.size).toBe(0);
    expect(fn.mock.calls[1][0].removed.has(4)).toBe(true);
  });
  it('a throwing batch still reports what changed', () => {
    const s = createStore(); const fn = vi.fn(); s.onChange(fn);
    expect(() => s.batch(() => { s.events.add(ev(1, '2026-12-20T09:00', '2026-12-20T09:15')); throw new Error('x'); })).toThrow('x');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('changeId moves the record to a new id', () => {
    const s = createStore();
    s.events.add(ev('tmp1', '2026-12-20T09:00', '2026-12-20T09:15'));
    s.events.add(ev('S9', '2026-12-20T10:00', '2026-12-20T10:15'));
    expect(s.events.changeId('tmp1', 'S1')).toMatchObject({ id: 'S1', start: '2026-12-20T09:00' });
    expect(s.events.has('tmp1')).toBe(false);
    expect(s.events.changeId('S1', 'S1').id).toBe('S1');
    expect(() => s.events.changeId('nope', 'x')).toThrow(/E_EVENT_NOT_FOUND/);
    expect(() => s.events.changeId('S1', 'S9')).toThrow(/E_EVENT_DUPLICATE/);
  });
  it('replaceDays replaces only what the days own and keeps pending ids', () => {
    const s = createStore();
    s.batch(() => {
      s.events.add(ev(1, '2026-12-20T09:00', '2026-12-20T09:15'));
      s.events.add(ev(2, '2026-12-20T10:00', '2026-12-20T10:15'));
      s.events.add(ev(3, '2026-12-19T23:30', '2026-12-20T00:30'));   // owned by the 19th
      s.events.add(ev(4, '2026-12-21T09:00', '2026-12-21T09:15'));
    });
    s.events.replaceDays(new Set([rdKey('A', '2026-12-20')]), [
      ev(1, '2026-12-20T11:00', '2026-12-20T11:15'),        // pending: ignored
      ev(5, '2026-12-20T12:00', '2026-12-20T12:15'),
      ev(6, '2026-12-22T12:00', '2026-12-22T12:15')         // another day: ignored
    ], new Set([1]));
    expect(s.events.query({}).map(r => r.id)).toEqual([3, 1, 5, 4]);
    expect(s.events.get(1).start).toBe('2026-12-20T09:00');
    s.events.clear(); expect(s.events.count).toBe(0);
  });
  it('index stays correct under 2,000 random changes (checked against a full scan)', () => {
    const s = createStore();
    const ds = generate({ seed: 4, resources: 3, days: 5, events: 400 });
    ds.events.forEach(e => s.events.add(e));
    let r = 7;
    const rand = n => { r = (r * 1103515245 + 12345) % 2147483648; return r % n; };
    for (let i = 0; i < 2000; i++) {
      const e = ds.events[rand(ds.events.length)];
      if (rand(3) === 0) s.events.remove(e.id);
      else s.events.put({ ...e, resourceId: 'R' + (1 + rand(3)), start: `2026-12-2${rand(5)}T0${8 + rand(2)}:00`, end: `2026-12-2${rand(5) + 5 > 9 ? 4 : rand(5) + 5}T10:00` });
    }
    const all = s.events.query({});
    for (const rid of ['R1', 'R2', 'R3']) for (let d = 20; d <= 26; d++) {
      const from = `2026-12-${d}`, to = `2026-12-${d + 1}`;
      const want = all.filter(x => x.resourceId === rid && x.start < to + 'T00:00' && x.end > from + 'T00:00').map(x => x.id).sort();
      expect(s.events.query({ resourceId: rid, from, to }).map(x => x.id).sort(), rid + from).toEqual(want);
    }
  });
});

describe('timespans and resources', () => {
  it('add / query by kind / remove by id, filter or all / replaceDays', () => {
    const s = createStore(); const fn = vi.fn(); s.onChange(fn);
    const t1 = s.timespans.add({ resourceId: 'A', start: '2026-12-20T08:00', end: '2026-12-20T11:00', type: 'new' });
    s.timespans.add({ id: 'b', resourceId: 'A', start: '2026-12-20T12:00', end: '2026-12-20T13:00', kind: 'blocked' });
    s.timespans.add({ resourceId: 'A', start: '2026-12-21T08:00', end: '2026-12-21T11:00' });
    expect(fn.mock.calls[0][0].timespans).toBe(true);
    expect(s.timespans.get(t1.id)).toBe(t1);
    expect(s.timespans.count).toBe(3);
    expect(s.timespans.query({ resourceId: 'A', from: '2026-12-20', to: '2026-12-21', kind: 'blocked' }).map(t => t.id)).toEqual(['b']);
    expect(s.timespans.entries({ resourceId: 'A', from: '2026-12-20', to: '2026-12-21' })).toHaveLength(2);
    s.timespans.add({ id: 'b', resourceId: 'A', start: '2026-12-20T12:00', end: '2026-12-20T14:00', kind: 'blocked' });   // same id replaces
    expect(s.timespans.count).toBe(3);
    s.timespans.remove('b'); expect(s.timespans.count).toBe(2);
    s.timespans.remove(t => t.start.startsWith('2026-12-21')); expect(s.timespans.count).toBe(1);
    s.timespans.replaceDays(new Set(['A|2026-12-20']), [{ resourceId: 'A', start: '2026-12-20T09:00', end: '2026-12-20T10:00' }, { resourceId: 'A', start: '2026-12-25T09:00', end: '2026-12-25T10:00' }]);
    expect(s.timespans.query({}).map(t => t.start)).toEqual(['2026-12-20T09:00']);
    s.timespans.clear(); expect(s.timespans.count).toBe(0);
  });
  it('resources: set (array or {groups, items}), get, list, groups, update', () => {
    const s = createStore(); const fn = vi.fn(); s.onChange(fn);
    s.resources.set([{ id: 'A' }, { id: 'B' }]);
    expect(s.resources.list().map(r => r.id)).toEqual(['A', 'B']);
    expect(s.resources.groups()).toEqual([]);
    s.resources.set({ groups: [{ id: 'G' }], items: [{ id: 'C', name: 'Cardio', groups: ['G'] }] });
    expect(s.resources.groups()).toEqual([{ id: 'G', name: 'G' }]);
    expect(s.resources.get('A')).toBe(null);
    expect(s.resources.update('C', { slotMinutes: 30 }).slotMinutes).toBe(30);
    expect(() => s.resources.update('Z', {})).toThrow();
    expect(fn.mock.calls.every(([c]) => c.resources)).toBe(true);
    s.resources.set(null); expect(s.resources.list()).toEqual([]);
  });
});
