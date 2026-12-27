/**
 * Mawid scheduler: core/data tests: cache, batching, de-duplication, abort, ordering,
 * optimistic commits and refusals, with the scripted fake provider.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, vi } from 'vitest';
import { createDataLayer, validateProvider } from '../../src/core/data.js';
import { createStore } from '../../src/core/store.js';
import { createBus } from '../../src/core/events.js';
import { createFakeProvider, tick } from '../../fixtures/fake-provider.js';
import { addDays } from '../../fixtures/synthetic.js';

const ev = (id, rid, start, end = start.slice(0, 11) + '23:00', extra = {}) => ({ id, resourceId: rid, start, end, title: 'P' + id, status: 'scheduled', ...extra });
const SERVER = [
  ev(1, 'A', '2026-12-20T09:00', '2026-12-20T09:15'), ev(2, 'A', '2026-12-21T09:00', '2026-12-21T09:15'),
  ev(3, 'B', '2026-12-20T10:00', '2026-12-20T10:15'), ev(4, 7, '2026-12-20T11:00', '2026-12-20T11:15')
];
function setup(o = {}) {
  const fp = createFakeProvider({ events: SERVER, timespans: [{ resourceId: 'A', start: '2026-12-20T08:00', end: '2026-12-20T12:00', type: 'new' }], manual: true, ...o });
  const store = createStore(); const bus = createBus(); const seen = [];
  for (const n of ['load', 'loadError', 'commitError']) bus.on(n, p => seen.push([n, p]));
  const data = createDataLayer({ store, bus, provider: fp.provider, cacheSize: o.cacheSize, timeout: o.timeout ?? 0, retry: o.retry ?? { attempts: 0 }, resolveId: r => (r === '7' ? 7 : r) });
  return { fp, store, bus, data, seen };
}

describe('provider shape', () => {
  it('events() is required; others must be functions', () => {
    expect(() => validateProvider(null)).toThrow(/E_PROVIDER_SHAPE/);
    expect(() => validateProvider({})).toThrow(/events/);
    expect(() => validateProvider({ events() {}, save: 1 })).toThrow(/save/);
    expect(() => validateProvider({ events() {} })).not.toThrow();
  });
  it('no provider: ensure resolves at once; commits apply directly', async () => {
    const store = createStore(); const data = createDataLayer({ store, bus: createBus() });
    expect(data.hasProvider).toBe(false);
    await data.ensure(['A'], ['2026-12-20']);
    const r = await data.commit({ type: 'create', event: ev(1, 'A', '2026-12-20T09:00') }, () => {});
    expect(r.id).toBe(1);
    expect(data.isPending(1)).toBe(false);
  });
});

describe('loading', () => {
  it('one call per kind for all missing resource-days; numeric ids restored', async () => {
    const { fp, data, store, seen } = setup();
    const p = data.ensure(['A', 'B', '7'], ['2026-12-20', '2026-12-21']);
    expect(data.isLoading).toBe(true);
    expect(fp.queue.map(q => q.kind)).toEqual(['events', 'timespans']);
    expect(fp.calls[0]).toMatchObject({ resourceIds: ['A', 'B', 7], from: '2026-12-20T00:00', to: '2026-12-22T00:00' });
    await fp.flush(); await p;
    expect(store.events.count).toBe(4);
    expect(store.timespans.count).toBe(1);
    expect(data.isLoaded('A', '2026-12-21')).toBe(true);
    expect(data.isLoading).toBe(false);
    expect(seen[0][0]).toBe('load');
    // cached: no new calls
    await data.ensure(['A'], ['2026-12-20']);
    expect(fp.calls).toHaveLength(2);
  });
  it('a resource-day already loading is not requested twice', async () => {
    const { fp, data } = setup();
    const p1 = data.ensure(['A'], ['2026-12-20']);
    const p2 = data.ensure(['A', 'B'], ['2026-12-20']);
    expect(fp.calls.filter(c => c.kind === 'events').map(c => c.resourceIds)).toEqual([['A'], ['B']]);
    await fp.flush(); await Promise.all([p1, p2]);
  });
  it('without timespans() only events are fetched', async () => {
    const { fp, data, store } = setup({ withTimespans: false, manual: false });
    await data.ensure(['A'], ['2026-12-20']);
    expect(fp.calls.map(c => c.kind)).toEqual(['events']);
    expect(store.events.count).toBe(1);
  });
  it('loads whose days left the view are aborted; their late answers are ignored', async () => {
    const { fp, data, store } = setup();
    data.retain(['A|2026-12-20']);
    const p = data.ensure(['A'], ['2026-12-20']);
    data.retain(['A|2026-12-27']);             // the user went to next week
    await p;
    expect(fp.queue).toHaveLength(0);          // both calls rejected with AbortError
    expect(store.events.count).toBe(0);
    expect(data.isLoaded('A', '2026-12-20')).toBe(false);
    // a load that still covers a visible day is kept
    data.retain(['A|2026-12-20', 'A|2026-12-21']);
    const p2 = data.ensure(['A'], ['2026-12-20', '2026-12-21']);
    data.retain(['A|2026-12-21']);
    expect(fp.queue).toHaveLength(2);
    await fp.flush(); await p2;
    expect(store.events.count).toBe(2);
  });
  it('out-of-order: an older response never overwrites a newer refresh', async () => {
    const { fp, data, store } = setup({ withTimespans: false });
    const p1 = data.ensure(['A'], ['2026-12-20']);
    fp.server.put(ev(1, 'A', '2026-12-20T14:00', '2026-12-20T14:15'));   // changed on the server
    data.invalidate({ resourceIds: ['A'] });
    const p2 = data.ensure(['A'], ['2026-12-20']);
    expect(fp.queue).toHaveLength(2);
    fp.respond(1);                                // the newer call answers first
    await p2;
    expect(store.events.get(1).start).toBe('2026-12-20T14:00');
    fp.server.put(ev(1, 'A', '2026-12-20T09:00', '2026-12-20T09:15'));
    fp.respond(0);                                // the older call answers last: ignored
    await p1;
    expect(store.events.get(1).start).toBe('2026-12-20T14:00');
  });
  it('a failing provider emits loadError and the days are retried next time', async () => {
    const { fp, data, seen } = setup();
    const p = data.ensure(['A'], ['2026-12-20']);
    fp.fail(0, new Error('HTTP 500')); fp.respond(0);
    await p;
    expect(seen.map(s => s[0])).toEqual(['loadError']);
    expect(seen[0][1]).toMatchObject({ resourceIds: ['A'], error: { message: 'HTTP 500' } });
    expect(data.isLoaded('A', '2026-12-20')).toBe(false);
    data.ensure(['A'], ['2026-12-20']);
    expect(fp.queue).toHaveLength(2);
  });
  it('a provider answering something other than an array is a loadError', async () => {
    const store = createStore(); const bus = createBus(); const err = vi.fn(); bus.on('loadError', err);
    const data = createDataLayer({ store, bus, provider: { events: async () => ({ rows: [] }) } });
    await data.ensure(['A'], ['2026-12-20']);
    expect(err.mock.calls[0][0].error.code).toBe('E_PROVIDER_RESPONSE');
  });
  it('beforeLoad can cancel a load', async () => {
    const { fp, data, bus } = setup();
    bus.on('beforeLoad', q => q.resourceIds[0] !== 'B');
    await data.ensure(['B'], ['2026-12-20']);
    expect(fp.calls).toHaveLength(0);
    expect(data.isLoaded('B', '2026-12-20')).toBe(false);
  });
  it('LRU eviction keeps visible days and drops their items from the store', async () => {
    const { fp, data, store } = setup({ manual: false, cacheSize: 10, withTimespans: false });
    data.retain(['A|2026-12-20']);
    const days = Array.from({ length: 14 }, (_, i) => addDays('2026-12-20', i));
    for (const d of days) await data.ensure(['A'], [d]);
    expect(data.cachedDays).toBe(10);
    expect(data.isLoaded('A', '2026-12-20')).toBe(true);    // visible: kept although oldest
    expect(data.isLoaded('A', '2026-12-21')).toBe(false);   // evicted
    expect(store.events.get(2)).toBe(null);                  // its event left the store
    expect(store.events.get(1)).not.toBe(null);
    data.setCacheSize(10);
    expect(fp.calls.length).toBe(14);
  });
  it('invalidate with a range only touches those days', async () => {
    const { fp, data } = setup({ manual: false });
    await data.ensure(['A', 'B'], ['2026-12-20', '2026-12-21']);
    expect(data.invalidate({ resourceIds: ['A'], from: '2026-12-21', to: '2026-12-22' })).toEqual(['A|2026-12-21']);
    expect(data.isLoaded('A', '2026-12-20')).toBe(true);
    expect(data.invalidate().length).toBe(3);
    expect(fp.calls.length).toBe(2);
  });
});

describe('failures (Phase 5)', () => {
  it('each resource-day has a state: none → loading → loaded, or failed', async () => {
    const { fp, data } = setup({ withTimespans: false });
    expect(data.state('A', '2026-12-20')).toBe('none');
    const p = data.ensure(['A'], ['2026-12-20']);
    expect(data.state('A', '2026-12-20')).toBe('loading');
    fp.respond(0); await p;
    expect(data.state('A', '2026-12-20')).toBe('loaded');
    data.retain(['A|2026-12-21']);
    const q = data.ensure(['A'], ['2026-12-21']);
    fp.fail(0, new Error('HTTP 502')); await q;
    expect(data.state('A', '2026-12-21')).toBe('failed');
    expect(data.failures()).toEqual([{ resourceId: 'A', day: '2026-12-21', error: expect.objectContaining({ message: 'HTTP 502' }) }]);
    const r = data.ensure(['A'], ['2026-12-21']);                      // Retry, or coming back to the day
    expect(data.state('A', '2026-12-21')).toBe('loading');
    fp.respond(0); await r;
    expect(data.state('A', '2026-12-21')).toBe('loaded');
    expect(data.failures()).toEqual([]);
  });
  it('an invalid record from the provider is skipped: the rest loads, one warning lists it (0.9.2)', async () => {
    const zero = ev(9, 'A', '2026-12-20T09:16', '2026-12-20T09:16');            // start = end, as some servers send
    const { fp, data, store, bus, seen } = setup({
      events: [...SERVER, zero, { id: null, resourceId: 'A', start: '2026-12-20T10:00', end: '2026-12-20T10:15' }],
      timespans: [{ resourceId: 'A', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }, { resourceId: 'A', start: '2026-12-20T13:00', end: '2026-12-20T13:00' }]
    });
    const warn = vi.fn(); bus.on('warning', warn);
    const p = data.ensure(['A', 'B', '7'], ['2026-12-20', '2026-12-21']);
    await fp.flush(); await p;
    expect(store.events.count).toBe(4);                                         // the four valid ones
    expect(store.timespans.count).toBe(1);
    expect(data.state('A', '2026-12-20')).toBe('loaded');
    expect(data.failures()).toEqual([]);
    expect(seen.map(x => x[0])).toEqual(['load']);
    expect(warn).toHaveBeenCalledTimes(1);
    const w = warn.mock.calls[0][0];
    expect(w).toMatchObject({ code: 'E_EVENT_INVALID', message: expect.stringMatching(/^Skipped 3 invalid records from the provider: Event 9: end must be after start/) });
    expect(w.skipped.map(x => x.input.id ?? null)).toEqual([9, null, 'srv-ts1']);     // two events, then the zero-length timespan
    expect(w.cause.code).toBe('E_EVENT_INVALID');
  });
  it('the host\'s own invalid records still throw (only provider data is forgiven)', () => {
    const store = createStore();
    expect(() => store.events.replaceDays(new Set(['A|2026-12-20']), [ev(9, 'A', '2026-12-20T09:16', '2026-12-20T09:16')])).toThrow(/end must be after start/);
  });
  it('without a provider every day is loaded (the host gave the data)', () => {
    const data = createDataLayer({ store: createStore(), bus: createBus() });
    expect(data.state('A', '2026-12-20')).toBe('loaded');
  });
  it('a failed load is tried again after the delay, and succeeds quietly', async () => {
    vi.useFakeTimers();
    try {
      const { fp, data, bus, seen } = setup({ withTimespans: false, retry: { attempts: 2, delay: 500 } });
      const warn = vi.fn(); bus.on('warning', warn);
      const p = data.ensure(['A'], ['2026-12-20']);
      fp.fail(0, new Error('reset')); await vi.advanceTimersByTimeAsync(0);
      expect(warn).toHaveBeenCalledWith(expect.objectContaining({ code: 'W_LOAD_RETRY' }));
      expect(fp.calls).toHaveLength(1);                                 // waits before trying again
      await vi.advanceTimersByTimeAsync(500);
      expect(fp.calls).toHaveLength(2);
      fp.respond(0); await p;
      expect(data.state('A', '2026-12-20')).toBe('loaded');
      expect(seen.map(x => x[0])).toEqual(['load']);
    } finally { vi.useRealTimers(); }
  });
  it('after the last try the days are failed and loadError carries them', async () => {
    vi.useFakeTimers();
    try {
      const { fp, data, seen } = setup({ withTimespans: false, retry: { attempts: 1, delay: 100 } });
      const p = data.ensure(['A', 'B'], ['2026-12-20']);
      fp.fail(0, new Error('down')); await vi.advanceTimersByTimeAsync(100);
      fp.fail(0, new Error('still down')); await p;
      expect(seen.map(x => x[0])).toEqual(['loadError']);
      expect(seen[0][1].keys.sort()).toEqual(['A|2026-12-20', 'B|2026-12-20']);
      expect(seen[0][1].error.message).toBe('still down');
    } finally { vi.useRealTimers(); }
  });
  it('a load that does not answer in time is aborted with E_LOAD_TIMEOUT', async () => {
    vi.useFakeTimers();
    try {
      const { fp, data, seen } = setup({ withTimespans: false, timeout: 1000 });
      const p = data.ensure(['A'], ['2026-12-20']);
      await vi.advanceTimersByTimeAsync(1000);
      await p;
      expect(fp.calls).toHaveLength(1);
      expect(fp.queue).toHaveLength(0);                                 // the request itself was cancelled (signal)
      expect(seen[0][0]).toBe('loadError');
      expect(seen[0][1].error.code).toBe('E_LOAD_TIMEOUT');
      expect(data.state('A', '2026-12-20')).toBe('failed');
    } finally { vi.useRealTimers(); }
  });
  it('a broken response is not retried (a host bug, not a network blip)', async () => {
    const store = createStore(); const bus = createBus(); const err = vi.fn(); bus.on('loadError', err);
    const events = vi.fn(async () => ({ rows: [] }));
    const data = createDataLayer({ store, bus, provider: { events }, retry: { attempts: 3, delay: 0 } });
    await data.ensure(['A'], ['2026-12-20']);
    expect(events).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0][0].error.code).toBe('E_PROVIDER_RESPONSE');
  });
  it('navigation during the retry pause stops it; nothing is marked failed', async () => {
    vi.useFakeTimers();
    try {
      const { fp, data, seen } = setup({ withTimespans: false, retry: { attempts: 1, delay: 1000 } });
      data.retain(['A|2026-12-20']);
      const p = data.ensure(['A'], ['2026-12-20']);
      fp.fail(0, new Error('x')); await vi.advanceTimersByTimeAsync(0);
      data.retain(['A|2026-12-27']);                                    // the user moved on
      await vi.advanceTimersByTimeAsync(1000); await p;
      expect(fp.calls).toHaveLength(1);
      expect(seen).toEqual([]);
      expect(data.state('A', '2026-12-20')).toBe('none');
    } finally { vi.useRealTimers(); }
  });
  it('a failure of an older load does not mark days a newer load answered', async () => {
    const { fp, data } = setup({ withTimespans: false });
    const p1 = data.ensure(['A'], ['2026-12-20']);
    data.invalidate({ resourceIds: ['A'] });                            // refresh while loading
    const p2 = data.ensure(['A'], ['2026-12-20']);
    fp.respond(1); await p2;
    fp.fail(0, new Error('late')); await p1;
    expect(data.state('A', '2026-12-20')).toBe('loaded');
  });
  it('when one request of a load fails, its sibling request is cancelled', async () => {
    const { fp, data } = setup();                                       // events + timespans
    const p = data.ensure(['A'], ['2026-12-20']);
    expect(fp.queue).toHaveLength(2);
    fp.fail(0, new Error('events down')); await p;
    expect(fp.queue).toHaveLength(0);
    expect(data.state('A', '2026-12-20')).toBe('failed');
  });
  it('setPolicy changes the limit and the retries', async () => {
    vi.useFakeTimers();
    try {
      const { fp, data, seen } = setup({ withTimespans: false });
      data.setPolicy({ timeout: 200, retry: { attempts: 0 } });
      const p = data.ensure(['A'], ['2026-12-20']);
      await vi.advanceTimersByTimeAsync(200); await p;
      expect(seen[0][1].error.code).toBe('E_LOAD_TIMEOUT');
      expect(fp.calls).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });
});

describe('optimistic commits', () => {
  it('shows the change at once, keeps it pending, applies the saved version and a server id', async () => {
    const { fp, data, store } = setup({ serverIds: true });
    const p = data.commit({ type: 'create', event: ev('tmp1', 'A', '2026-12-20T13:00', '2026-12-20T13:15'), previous: null }, () => {});
    expect(store.events.get('tmp1')).toBeTruthy();
    expect(data.isPending('tmp1')).toBe(true);
    fp.respond(0);
    const saved = await p;
    expect(saved.id).toBe('S1');
    expect(store.events.has('tmp1')).toBe(false);
    expect(store.events.get('S1').start).toBe('2026-12-20T13:00');
    expect(data.isPending('tmp1')).toBe(false);
  });
  it('a load never overwrites a pending change', async () => {
    const { fp, data, store } = setup({ withTimespans: false });
    await (async () => { const p = data.ensure(['A'], ['2026-12-20']); await fp.flush(); await p; })();
    const prev = store.events.get(1);
    const p = data.commit({ type: 'move', event: { ...prev, start: '2026-12-20T15:00', end: '2026-12-20T15:15' }, previous: prev }, () => {});
    data.invalidate();
    const l = data.ensure(['A'], ['2026-12-20']);
    fp.respond(1);                         // the reload answers before the save (server still has 09:00)
    await l;
    expect(store.events.get(1).start).toBe('2026-12-20T15:00');
    fp.respond(0); await p;
    expect(store.events.get(1).start).toBe('2026-12-20T15:00');
  });
  it('a refusal reverts, reports commitError, asks to refresh the days and rejects', async () => {
    const { fp, data, store, seen } = setup({ withTimespans: false, accept: c => (c.type === 'move' ? 'Slot full (-5)' : true) });
    const p0 = data.ensure(['A'], ['2026-12-20']); await fp.flush(); await p0;
    const prev = store.events.get(1);
    const onRevert = vi.fn();
    const p = data.commit({ type: 'move', event: { ...prev, start: '2026-12-21T15:00', end: '2026-12-21T15:15' }, previous: prev }, onRevert);
    expect(store.events.get(1).start).toBe('2026-12-21T15:00');
    fp.respond(0);
    await expect(p).rejects.toThrow('Slot full (-5)');
    expect(store.events.get(1)).toEqual(prev);
    expect(onRevert.mock.calls[0][0].sort()).toEqual(['A|2026-12-20', 'A|2026-12-21']);
    expect(data.isLoaded('A', '2026-12-20')).toBe(false);      // will be fetched again
    expect(seen.find(s => s[0] === 'commitError')[1]).toMatchObject({ change: { type: 'move' }, error: { message: 'Slot full (-5)' } });
    expect(data.isPending(1)).toBe(false);
  });
  it('refused create is removed, refused remove is restored', async () => {
    const { fp, data, store } = setup({ accept: () => 'No' });
    const c = data.commit({ type: 'create', event: ev(50, 'A', '2026-12-20T13:00', '2026-12-20T13:15'), previous: null }, () => {});
    fp.respond(0); await expect(c).rejects.toThrow('No');
    expect(store.events.has(50)).toBe(false);
    const kept = store.events.add(ev(60, 'A', '2026-12-20T13:00', '2026-12-20T13:15'));
    const r = data.commit({ type: 'remove', event: null, previous: kept }, () => {});
    expect(store.events.has(60)).toBe(false);
    fp.respond(0); await expect(r).rejects.toThrow('No');
    expect(store.events.get(60)).toEqual(kept);
  });
  it('accepted remove and update; a provider answering true keeps the optimistic record', async () => {
    const store = createStore();
    const data = createDataLayer({ store, bus: createBus(), provider: { events: async () => [], save: async () => true, remove: async () => true } });
    const a = store.events.add(ev(1, 'A', '2026-12-20T09:00', '2026-12-20T09:15'));
    const u = await data.commit({ type: 'update', event: { ...a, title: 'X' }, previous: a }, () => {});
    expect(u.title).toBe('X');
    await data.commit({ type: 'remove', event: null, previous: u }, () => {});
    expect(store.events.has(1)).toBe(false);
  });
  it('destroy aborts loads; late answers are ignored', async () => {
    const { fp, data, store } = setup();
    const p = data.ensure(['A'], ['2026-12-20']);
    data.destroy();
    await p;
    expect(fp.queue).toHaveLength(0);
    expect(store.events.count).toBe(0);
    await data.ensure(['A'], ['2026-12-20']);
    expect(fp.calls).toHaveLength(2);
  });
});

describe('fake provider helpers', () => {
  it('auto mode with latency, server edits, tick', async () => {
    const fp = createFakeProvider({ events: SERVER, latency: 1 });
    fp.server.remove(4); expect(fp.server.size).toBe(3); expect(fp.server.get(4)).toBe(null); expect(fp.server.get(1)).toMatchObject({ id: 1 });
    const r = await fp.provider.events({ resourceIds: ['A'], from: '2026-12-20T00:00', to: '2026-12-21T00:00' });
    expect(r.map(e => e.id)).toEqual([1]);
    await tick();
  });
});
