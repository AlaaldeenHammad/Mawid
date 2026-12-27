/**
 * Mawid scheduler: headless engine tests (instance API, events)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, vi } from 'vitest';
import { createEngine, version, MawidError, date as Mdate, layout, modes } from '../../src/index.js';
import { createFakeProvider, fromSynthetic, tick } from '../../fixtures/fake-provider.js';
import { generate } from '../../fixtures/synthetic.js';

const RES = {
  groups: [{ id: 'G1', name: 'Medicine' }, { id: 'G2', name: 'Surgery' }],
  items: [
    { id: 'A', name: 'Cardiology', groups: ['G1'], slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 1, allowOverbook: true } },
    { id: 'B', name: 'Dermatology', groups: ['G1'], slotMinutes: 20 },
    { id: 'C', name: 'Nephrology', groups: ['G1'] },
    { id: 'D', name: 'Endocrine', groups: ['G1'] },
    { id: 'E', name: 'Neurology', groups: ['G1'] },
    { id: 'S', name: 'General surgery', groups: ['G2'] }
  ]
};
const NOW = () => '2026-12-01T08:00';   // a fixed "now" before the test week, so nothing is past
const mk = (o = {}) => createEngine({ resources: RES, date: '2026-12-23', now: NOW, ...o });

describe('create and options', () => {
  it('starts in single mode on the first resource, work week by default', () => {
    const cal = mk();
    expect(version).toMatch(/^\d+\.\d+\.\d+/);   // equal to package.json: tests/contract/surface.test.js
    expect(cal.mode).toBe('single');
    expect(cal.resources.active).toBe('A');
    expect(cal.view).toBe('workweek');
    expect(cal.range).toEqual({ from: '2026-12-20T00:00', to: '2026-12-25T00:00', days: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'] });
    expect(cal.columns().map(c => c.key)).toEqual(cal.range.days.map(d => d + '~A'));
    expect(cal.getState()).toMatchObject({ mode: 'single', date: '2026-12-23', view: 'workweek', active: 'A', isLoading: false });
  });
  it('views: day, week, workweek with other work days and week start', async () => {
    const cal = mk({ view: 'week', week_start: 6 });
    expect(cal.range.days[0]).toBe('2026-12-19');
    expect(cal.range.days).toHaveLength(7);
    await cal.setView('day');
    expect(cal.range.days).toEqual(['2026-12-23']);
    cal.set({ view: 'workweek', work_days: [6, 0, 1], week_start: 6 });
    expect(cal.range.days).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    cal.set({ work_days: [5] }); cal.set({ work_days: [] });
    expect(cal.range.days).toEqual(['2026-12-25']);
    await expect(cal.setView('month')).rejects.toThrow(/E_CONFIG_INVALID/);
  });
  it('set() returns changed keys, emits configChange, updates modes and the date', () => {
    const cal = mk({ enable_multi_mode: true });
    const seen = vi.fn(); cal.on('configChange', seen);
    const dc = vi.fn(); cal.on('dateChange', dc);
    expect(cal.set({ capsule_theme: 'patient-coin', max_columns: 3, date: '2026-12-30', cache_size: 50 }).sort()).toEqual(['cacheSize', 'capsuleTheme', 'date', 'maxColumns']);   // camelCase names, whichever spelling was set
    expect(cal.get('capsule_theme')).toBe('patient-coin');
    expect(cal.date).toBe('2026-12-30');
    expect(dc).toHaveBeenCalledWith('2026-12-30', '2026-12-23');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(cal.set({ capsule_theme: 'patient-coin' })).toEqual([]);
    cal.set({ enable_multi_mode: false });
    expect(cal.setMode('multi')).toBe(false);
    const names = [];
    cal.on('configChange', ch => names.push(...ch));
    cal.set({ slot_height: 30, firstHour: 6 });
    expect(names.sort()).toEqual(['firstHour', 'slotHeight']);           // configChange: camelCase names only
    expect([cal.get('slotHeight'), cal.get('slot_height')]).toEqual([30, 30]);
  });
  it('warnings go to the bus; in dev mode also to the console', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cal = createEngine({ nope: 1, dev: true });
    const w = vi.fn(); cal.on('warning', w);
    cal.set({ provider: {} });
    expect(w.mock.calls[0][0].code).toBe('E_CONFIG_INIT_ONLY');
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
    expect(createEngine().resources.active).toBe(null);
    expect(createEngine().columns()).toEqual([]);
  });
});

describe('navigation', () => {
  it('next/prev/today move by the view; events fire with day keys', async () => {
    const cal = mk(); const seen = [];
    cal.on('dateChange', (to, from) => seen.push([from, to]));
    expect(await cal.next()).toBe(true);
    expect(cal.date).toBe('2026-12-30');
    await cal.setView('day'); await cal.prev();
    expect(cal.date).toBe('2026-12-29');
    await cal.today();
    expect(cal.date).toBe('2026-12-01');
    expect(await cal.setDate('2026-12-01T15:00')).toBe(true);     // same day: nothing to do
    expect(seen).toEqual([['2026-12-23', '2026-12-30'], ['2026-12-30', '2026-12-29'], ['2026-12-29', '2026-12-01']]);
  });
  it('before-events can veto, also asynchronously', async () => {
    const cal = mk();
    cal.on('beforeDateChange', async ({ to }) => to !== '2026-12-30');
    cal.on('beforeViewChange', ({ to }) => to !== 'week');
    expect(await cal.next()).toBe(false);
    expect(cal.date).toBe('2026-12-23');
    expect(await cal.setView('week')).toBe(false);
    expect(await cal.setView('day')).toBe(true);
    expect(await cal.setDate('2026-12-24')).toBe(true);
  });
});

describe('modes and resources', () => {
  it('multi mode: one day, columns from the selection, seeded from the active group', () => {
    const cal = mk({ enable_multi_mode: true, max_columns: 8 });
    const seen = []; ['modeChange', 'selectionChange', 'resourceChange'].forEach(n => cal.on(n, () => seen.push(n)));
    expect(cal.setMode('multi')).toBe(true);
    expect(cal.resources.selection()).toEqual(['A', 'B', 'C', 'D']);
    expect(cal.range.days).toEqual(['2026-12-23']);
    expect(cal.columns().map(c => c.key)).toEqual(['A', 'B', 'C', 'D'].map(r => '2026-12-23~' + r));
    expect(cal.resources.toggle('S')).toBe(true);
    expect(cal.resources.setActive('S')).toBe(true);
    expect(cal.resources.selection()[0]).toBe('S');
    expect(cal.resources.select(['E'])).toBe(true);
    expect(cal.resources.isFull()).toBe(false);
    // setActive reorders the selection (active first), so it reports both changes
    expect(seen).toEqual(['modeChange', 'selectionChange', 'selectionChange', 'resourceChange', 'selectionChange', 'selectionChange']);
    cal.setMode('single');
    expect(cal.columns()).toHaveLength(5);
  });
  it('next/prev step one day in multi mode', async () => {
    const cal = mk({ enable_multi_mode: true }); cal.setMode('multi');
    await cal.next(); expect(cal.date).toBe('2026-12-24');
  });
  it('a host defaultSelection wins; resources.set picks an active one when none', () => {
    const cal = createEngine({ enable_multi_mode: true, defaultSelection: a => [a, 'Z'] });
    expect(cal.resources.active).toBe(null);
    const ch = vi.fn(); cal.on('resourcesChange', ch);
    cal.resources.set(RES);
    expect(cal.resources.active).toBe('A');
    cal.setMode('multi');
    expect(cal.resources.selection()).toEqual(['A', 'Z']);
    expect(cal.resources.update('A', { name: 'Cardio' }).name).toBe('Cardio');
    expect(cal.resources.get('A').name).toBe('Cardio');
    expect(cal.resources.list()).toHaveLength(6);
    expect(cal.resources.groups()).toHaveLength(2);
    expect(ch).toHaveBeenCalledTimes(2);
  });
  it('an active resource that is not in the list still works', () => {
    const cal = mk({ active: 'ghost', enable_multi_mode: true });
    cal.setMode('multi');
    expect(cal.resources.selection()).toEqual(['ghost']);
  });
});

describe('events API', () => {
  it('add/update/remove without a provider: immediate, typed after-events, dhtmlx names', async () => {
    const cal = mk(); const seen = [];
    for (const n of ['eventCreate', 'eventMove', 'eventResize', 'eventUpdate', 'eventRemove', 'dataChange']) cal.on(n, (a) => seen.push(n));
    const a = await cal.events.add({ id: 1, resourceId: 'A', start: '2026-12-23T09:00', end: '2026-12-23T09:15', title: 'Lina' });
    expect(cal.events.get(1)).toBe(a);
    await cal.events.update(1, { start_date: '2026-12-23T10:00', end_date: '2026-12-23T10:15' });
    await cal.events.update(1, { end: '2026-12-23T10:30' });
    await cal.events.update(1, { text: 'Lina K', data: { hrn: '1' } });
    await cal.events.update(1, { resource_id: 'B' });
    expect(cal.events.get(1)).toMatchObject({ resourceId: 'B', title: 'Lina K', end: '2026-12-23T10:30', data: { hrn: '1' } });
    expect((await cal.events.remove(1)).id).toBe(1);
    expect(seen.filter(n => n !== 'dataChange')).toEqual(['eventCreate', 'eventMove', 'eventResize', 'eventUpdate', 'eventMove', 'eventRemove']);
    expect(seen.filter(n => n === 'dataChange')).toHaveLength(6);
    await expect(cal.events.update(9, {})).rejects.toThrow(/E_EVENT_NOT_FOUND/);
    await expect(cal.events.remove(9)).rejects.toThrow(/E_EVENT_NOT_FOUND/);
    expect(cal.events.query({ resourceId: 'B' })).toEqual([]);
  });
  it('static events and timespans from options; batch', () => {
    const cal = mk({
      events: [{ id: 1, resourceId: 'A', start: '2026-12-23T09:00', end: '2026-12-23T09:15' }],
      timespans: [{ resourceId: 'A', start: '2026-12-23T08:00', end: '2026-12-23T12:00' }]
    });
    expect(cal.events.query({ resourceId: 'A', from: '2026-12-23', to: '2026-12-24' })).toHaveLength(1);
    expect(cal.timespans.query({ resourceId: 'A' })).toHaveLength(1);
    const ch = vi.fn(); cal.on('dataChange', ch);
    cal.batch(() => { cal.timespans.add({ resourceId: 'A', start: '2026-12-24T08:00', end: '2026-12-24T12:00' }); cal.timespans.remove(t => t.start.startsWith('2026-12-23')); });
    expect(ch).toHaveBeenCalledTimes(1);
    cal.timespans.set('A', '2026-12-24', [{ start: '2026-12-24T09:00', end: '2026-12-24T10:00', kind: 'blocked' }]);
    expect(cal.timespans.query({})).toMatchObject([{ resourceId: 'A', kind: 'blocked' }]);
  });
});

describe('with a provider', () => {
  const ds = fromSynthetic(generate({ seed: 3, resources: 2, days: 14, events: 200, slotMinutes: 15 }));
  const setup = (o = {}) => {
    const fp = createFakeProvider({ events: ds.events, timespans: ds.timespans, ...o });
    const cal = createEngine({ resources: { items: ds.resources }, provider: fp.provider, date: '2026-12-21', now: NOW, enable_multi_mode: true });
    return { fp, cal };
  };
  it('loads the visible week, then only what navigation needs', async () => {
    const { fp, cal } = setup();
    const load = vi.fn(); cal.on('load', load);
    await cal.ready();
    expect(fp.calls.filter(c => c.kind === 'events')).toHaveLength(1);
    expect(cal.events.query({ resourceId: 'R1', from: cal.range.from, to: cal.range.to }).length).toBeGreaterThan(0);
    await cal.next(); await cal.ready();
    await cal.prev(); await cal.ready();
    expect(fp.calls.filter(c => c.kind === 'events')).toHaveLength(2);   // the first week came from the cache
    cal.setMode('multi'); cal.resources.select(['R1', 'R2']); await cal.ready();   // R1+R2 on the 21st: R2 is new
    expect(fp.calls.filter(c => c.kind === 'events').at(-1).resourceIds).toEqual(['R2']);
    cal.setMode('single'); await cal.ready();
    expect(fp.calls.filter(c => c.kind === 'events')).toHaveLength(3);
    expect(load).toHaveBeenCalledTimes(3);
    await cal.refresh({ resourceId: 'R1', from: '2026-12-21', to: '2026-12-22' });
    expect(fp.calls.filter(c => c.kind === 'events').at(-1)).toMatchObject({ resourceIds: ['R1'], from: '2026-12-21T00:00', to: '2026-12-22T00:00' });
    await cal.reload();
    expect(fp.calls.filter(c => c.kind === 'events')).toHaveLength(5);
    expect(cal.isLoading).toBe(false);
  });
  it('a refused move reverts, emits commitError and reloads the day on screen', async () => {
    const { fp, cal } = setup({ accept: c => (c.type === 'move' ? 'Slot full' : true) });
    await cal.ready();
    const ev = cal.events.query({ resourceId: 'R1', from: '2026-12-21', to: '2026-12-22' })[0];
    const err = vi.fn(); cal.on('commitError', err);
    const before = fp.calls.length;
    await expect(cal.events.update(ev.id, { start: '2026-12-21T16:00', end: '2026-12-21T16:15' })).rejects.toThrow('Slot full');
    expect(cal.events.get(ev.id).start).toBe(ev.start);
    expect(err).toHaveBeenCalledTimes(1);
    await cal.ready();
    expect(fp.calls.slice(before).filter(c => c.kind === 'events')).toHaveLength(1);
    expect(cal.events.isPending(ev.id)).toBe(false);
  });
  it('an invalid provider throws at create', () => {
    expect(() => createEngine({ provider: { save() {} } })).toThrow(/E_PROVIDER_SHAPE/);
  });
});

describe('capacity API', () => {
  const cal = mk({
    timespans: [{ resourceId: 'A', start: '2026-12-23T08:00', end: '2026-12-23T10:00', type: 'new' }],
    events: [
      { id: 1, resourceId: 'A', start: '2026-12-23T08:00', end: '2026-12-23T08:15' },
      { id: 2, resourceId: 'A', start: '2026-12-23T08:00', end: '2026-12-23T08:30', addon: 1 },
      { id: 3, resourceId: 'A', start: '2026-12-23T12:00', end: '2026-12-23T12:15', status: 'overbook' }
    ]
  });
  it('capacity() and check() in wall strings', () => {
    expect(cal.capacity('A', '2026-12-23T08:05')).toMatchObject({ start: '2026-12-23T08:00', end: '2026-12-23T08:15', booked: 2, free: 0, state: 'full', overbookToday: 1 });
    expect(cal.capacity('A', '2026-12-23T08:05', { excludeId: 1 }).free).toBe(1);
    const v = cal.check('A', '2026-12-23T08:00', '2026-12-23T08:30');
    expect(v).toMatchObject({ ok: false, reason: 'full', segs: [{ start: '2026-12-23T08:00', end: '2026-12-23T08:15', state: 'full' }, { state: 'ok' }] });
    expect(cal.check('A', '2026-12-23T13:00', '2026-12-23T13:15').reason).toBe('overbookLimit');
    // B has no capacity settings and no availability: one per slot, no overbooks
    expect(cal.check('B', '2026-12-23T13:00', '2026-12-23T13:20')).toMatchObject({ ok: false, overbook: true, reason: 'overbookNotAllowed' });
    expect(cal.rules('B')).toMatchObject({ step: 20, perSlot: 1, allowOverbook: false });
    // the total for a range is what check() reports
    expect(cal.check('A', '2026-12-23T08:15', '2026-12-23T08:45')).toMatchObject({ booked: 1, perSlot: 2, ok: true });
  });
  it('host counting rules (add-ons excluded) change the numbers', () => {
    cal.set({ countsTowardSlot: ev => ev.addon != 1 });
    expect(cal.capacity('A', '2026-12-23T08:05')).toMatchObject({ booked: 1, free: 1, state: 'partial' });
    cal.set({ isOverbook: () => false });
    expect(cal.capacity('A', '2026-12-23T12:00').overbookToday).toBe(0);
    cal.set({ countsTowardSlot: null, isOverbook: null });
  });
  it('findFree within the visible hours', () => {
    expect(cal.findFree('A', '2026-12-23T08:00', 15)).toBe('2026-12-23T08:15');
    cal.set({ first_hour: 8, last_hour: 9 });
    expect(cal.findFree('A', '2026-12-23T08:00', 120)).toBe(null);
    expect(cal.findFree('A', '2026-12-23T08:00', 15, { maxDistance: 0 })).toBe(null);
    expect(cal.dayInput('A', '2026-12-23').events).toHaveLength(3);
  });
  it('past days need the host to grant bookPast', () => {
    const opts = { timespans: [{ resourceId: 'A', start: '2026-12-01T08:00', end: '2026-12-01T10:00' }], now: () => '2026-12-02T09:00' };
    expect(mk(opts).check('A', '2026-12-01T08:00', '2026-12-01T08:15')).toMatchObject({ ok: false, reason: 'past' });
    expect(mk({ ...opts, can: a => a === 'bookPast' }).check('A', '2026-12-01T08:00', '2026-12-01T08:15')).toMatchObject({ ok: true, past: true });
    expect(mk({ ...opts, can: () => 1 }).check('A', '2026-12-01T08:00', '2026-12-01T08:15').reason).toBe('past');   // must be exactly true
    expect(mk(opts).capacity('A', '2026-12-01T08:00').past).toBe(true);
    expect(mk({ ...opts, range_rule: 'perSlot' }).get('range_rule')).toBe('perSlot');
  });
  it('can() asks the host and treats a throwing rule as "no"', () => {
    const c2 = mk({ can: (a) => { if (a === 'boom') throw new Error('x'); return a !== 'delete'; } });
    expect(c2.can('create')).toBe(true);
    expect(c2.can('delete')).toBe(false);
    expect(c2.can('boom')).toBe(false);
    expect(mk().can('anything')).toBe(true);
    expect(mk().can('bookPast')).toBe(false);
  });
});

describe('plugins and destroy', () => {
  it('plugins install and are disposed; destroy is final and idempotent', async () => {
    const fp = createFakeProvider({ manual: true });
    const cal = mk({ provider: fp.provider });
    const dispose = vi.fn(); const bad = () => { throw new Error('x'); };
    cal.use({ install: (c, o) => { c.on('x', () => {}); expect(o).toEqual({ a: 1 }); return dispose; } }, { a: 1 });
    cal.use({ install: () => bad });
    cal.use({ install: () => undefined });
    expect(() => cal.use({})).toThrow(/E_CONFIG_INVALID/);
    const d = vi.fn(); cal.on('destroy', d);
    expect(fp.queue.length).toBeGreaterThan(0);
    cal.destroy(); cal.destroy();
    expect(d).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(fp.queue).toHaveLength(0);              // in-flight loads aborted
    expect(cal.isDestroyed).toBe(true);
    expect(() => cal.next()).toThrow(/E_DESTROYED/);
    expect(() => cal.events.get(1)).toThrow(MawidError);
    expect(() => cal.on('x', () => {})).toThrow(/E_DESTROYED/);
    cal.off('x', () => {});                        // harmless
    await tick();
  });
  it('100 create/destroy cycles leave no listeners or pending work behind', async () => {
    const fp = createFakeProvider({ manual: true });
    for (let i = 0; i < 100; i++) {
      const cal = mk({ provider: fp.provider });
      cal.on('dataChange', () => {});
      cal.destroy();
    }
    expect(fp.queue).toHaveLength(0);
    await fp.flush();
  });
  it('namespaces are exported', () => {
    expect(typeof Mdate.add).toBe('function');
    expect(typeof layout.pack).toBe('function');
    expect(modes.MULTI).toBe('multi');
  });
});
