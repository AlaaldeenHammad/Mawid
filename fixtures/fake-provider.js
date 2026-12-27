/**
 * Mawid scheduler: fake data provider for tests and demos
 *
 * Behaves like a host's provider over an in-memory "server", with full
 * control of timing, so races can be tested deterministically:
 *   manual: true   every call waits in `queue` until the test settles it
 *                  (respond(i) / fail(i, err) / flush()), in any order → out-of-order tests
 *   manual: false  calls settle after `latency` ms (default 0)
 * Server rules: `accept(change)` may return true, or a string → the save is refused with
 * that message (like a server's "slot full" code). `serverIds: true` gives created events a new id.
 * Aborted calls reject with an AbortError, as fetch does.
 *
 * Synthetic data only.
 *
 * @module mawid/fixtures/fake-provider
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

const abortError = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
const overlaps = (x, from, to) => x.start < to && x.end > from;

/**
 * **CREATE A FAKE PROVIDER**
 * @param {Object} [o]
 * @param {Object[]} [o.events]      server events { id, resourceId, start, end, title, status, data }
 * @param {Object[]} [o.timespans]   server timespans { resourceId, start, end, kind?, type, color, capacity? }
 * @param {boolean} [o.manual=false]
 * @param {number} [o.latency=0]
 * @param {(change: Object) => true|string} [o.accept]
 * @param {boolean} [o.serverIds=false]
 * @param {boolean} [o.withTimespans=true]  false = a provider without timespans()
 * @author Alaaldeen Hammad
 */
export function createFakeProvider(o = {}) {
  const db = new Map((o.events || []).map(e => [e.id, { ...e }]));
  const spans = (o.timespans || []).map((t, i) => ({ id: 'srv-ts' + i, ...t }));
  const calls = [];
  const queue = [];
  let nextId = 1;

  /**
   * one call: compute the answer when it settles (the server's state at response time)
   * @param {string} kind
   * @param {Object} args
   * @param {() => any} answer
   * @param {AbortSignal} [signal]
   */
  function call(kind, args, answer, signal) {
    calls.push({ kind, ...args });
    return new Promise((resolve, reject) => {
      const item = {
        kind, args, settled: false,
        respond() { if (item.settled) return; item.settled = true; try { resolve(answer()); } catch (e) { reject(e); } },
        fail(err) { if (item.settled) return; item.settled = true; reject(err); }
      };
      if (signal) {
        if (signal.aborted) { item.settled = true; reject(abortError()); return; }
        signal.addEventListener('abort', () => item.fail(abortError()), { once: true });
      }
      if (o.manual) queue.push(item);
      else setTimeout(() => item.respond(), o.latency || 0);
    });
  }

  const provider = {
    events({ resourceIds, from, to, signal }) {
      const ids = new Set(resourceIds.map(String));
      return call('events', { resourceIds, from, to }, () => [...db.values()].filter(e => ids.has(String(e.resourceId)) && overlaps(e, from, to)).map(e => ({ ...e })), signal);
    },
    save(change) {
      return call('save', { change }, () => {
        const verdict = o.accept ? o.accept(change) : true;
        if (verdict !== true) throw Object.assign(new Error(String(verdict)), { code: 'REFUSED' });
        const ev = { ...change.event };
        if (change.type === 'create' && o.serverIds) ev.id = 'S' + (nextId++);
        if (change.previous && change.previous.id !== ev.id) db.delete(change.previous.id);
        db.set(ev.id, ev);
        return { ...ev };
      });
    },
    remove(ev) {
      return call('remove', { event: ev }, () => {
        const verdict = o.accept ? o.accept({ type: 'remove', event: null, previous: ev }) : true;
        if (verdict !== true) throw Object.assign(new Error(String(verdict)), { code: 'REFUSED' });
        db.delete(ev.id); return true;
      });
    }
  };
  if (o.withTimespans !== false) {
    provider.timespans = function ({ resourceIds, from, to, signal }) {
      const ids = new Set(resourceIds.map(String));
      return call('timespans', { resourceIds, from, to }, () => spans.filter(t => ids.has(String(t.resourceId)) && overlaps(t, from, to)).map(t => ({ ...t })), signal);
    };
  }

  return {
    provider,
    /** every call made, in order */
    calls,
    /** calls waiting (manual mode), oldest first */
    get queue() { return queue.filter(q => !q.settled); },
    /** settle the i-th waiting call with the server's current answer */
    respond(i = 0) { const q = this.queue[i]; if (q) q.respond(); },
    /** fail the i-th waiting call */
    fail(i = 0, err = new Error('Server error')) { const q = this.queue[i]; if (q) q.fail(err); },
    /** settle every waiting call, oldest first, including calls made while settling */
    async flush() { for (let n = 0; n < 100 && this.queue.length; n++) { this.queue[0].respond(); await tick(); } },
    /** change the server's data behind Mawid's back (another clerk booked) */
    server: {
      put(ev) { db.set(ev.id, { ...ev }); },
      remove(id) { db.delete(id); },
      get(id) { return db.get(id) || null; },
      get size() { return db.size; }
    }
  };
}

/** let pending promise callbacks run */
export const tick = () => new Promise(r => setTimeout(r, 0));

/**
 * **SYNTHETIC DATASET → PROVIDER SHAPE**
 * @param {{events: Object[], timespans: Object[], resources: Object[]}} ds  fixtures/synthetic.js generate()
 * @return {{ events: Object[], timespans: Object[], resources: Object[] }}
 * @author Alaaldeen Hammad
 */
export function fromSynthetic(ds) {
  return {
    events: ds.events.map(e => ({ id: e.id, resourceId: e.resourceId, start: e.start, end: e.end, title: e.title, status: e.status, data: e.data })),
    // each opening block carries its access type's capacity (a per-timespan override)
    timespans: ds.timespans.map(t => ({ resourceId: t.resourceId, start: t.start, end: t.end, kind: 'available', type: t.type, color: t.color,
      capacity: ds.resources.find(r => r.id === t.resourceId).capacity[t.type] })),
    resources: ds.resources.map(r => ({ id: r.id, name: r.name, groups: [r.groupId], slotMinutes: r.slotMinutes, color: r.color,
      capacity: { perSlot: Math.max(...Object.values(r.capacity)), overbookPerDay: r.overbookLimit, allowOverbook: r.overbookLimit > 0 } }))
  };
}
