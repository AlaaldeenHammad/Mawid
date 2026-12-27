# Providers: loading and saving

A **provider** is the host's data source. Mawid asks it for days, caches them, and sends it changes. The host owns HTTP, authentication and validation; Mawid owns caching, ordering, cancelling and the screen.

```ts
type Provider = {
  events(q: ProviderQuery): Promise<Event[]>;            // required
  timespans?(q: ProviderQuery): Promise<Timespan[]>;     // clinic hours and blocks
  save?(change: Change): Promise<Event | void>;          // create, move, resize, update
  remove?(event: Event): Promise<any>;
};
type ProviderQuery = { resourceIds: Id[]; from: string; to: string; signal: AbortSignal };   // [from, to), wall strings
type Change = { type: 'create' | 'move' | 'resize' | 'update' | 'remove'; event: Event | null; previous: Event | null };
```

## What Mawid does for you

- **Cache by resource-day** (`'R1|2026-12-20'`), least recently used first, `cacheSize` days (200). Days on screen are never dropped. Going back to a cached week makes no request.
- **One call per kind** for all the days a view is missing.
- **Shared requests:** a day already being fetched is not fetched again.
- **Cancelling:** when days leave the screen, their requests are aborted through `signal`. Pass it to `fetch()`.
- **Ordering:** every load has a sequence number. An answer is applied only to the days it is still the newest load for, so a slow, older answer never overwrites a newer one.
- **Optimistic saves:** a change shows at once, marked pending. A load never overwrites a pending change.
- **Refusals:** when `save` or `remove` throws, the change is put back, the affected days are fetched again, `commitError` fires, and the promise from `events.add/update/remove` rejects with the provider's error.
- **Failures:** a load that throws, or does not answer within `loading.timeout` (30 s), is tried again `loading.retry` times (1). If it still fails, the days are marked `failed`: hatched on screen, a message with Retry, and **nothing can be booked there** (`check()` reason `loadFailed`). The browser's `online` event retries them.
- **Saves are never retried.** A save that timed out may have reached the server; retrying it could book twice. The clerk decides.

## Messages for the clerk

Throw an error with `userMessage` to tell the clerk why a change was refused. `message` is for logs and is never shown.

```js norun
async save(change) {
  const r = await postJson('/api/appointments', change);
  if (r.code < 0) throw Object.assign(new Error(`server returned ${r.code}`), { userMessage: messages[r.code] });   // "Slot is full."
  return r.appointment;                     // the server's version wins; a new id replaces the temporary one
}
```

The toast then reads "Slot is full. The change was put back." A host that shows its own message calls `preventDefault()` in `commitError` (or `loadError`).

## A complete provider (runs here against an in-memory server)

```js
import { create } from '@alaaldeen.hammad/mawid';

// the "server"
const db = new Map([[1, { id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'A' }]]);
let nextId = 100;
const overlaps = (x, from, to) => x.start < to && x.end > from;
const wait = (ms, signal) => new Promise((ok, fail) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); fail(new DOMException('cancelled', 'AbortError')); }, { once: true });
});

const provider = {
  async events({ resourceIds, from, to, signal }) {
    await wait(20, signal);                                          // a network round trip
    const ids = new Set(resourceIds.map(String));
    return [...db.values()].filter(e => ids.has(String(e.resourceId)) && overlaps(e, from, to));
  },
  async timespans({ resourceIds, from, to, signal }) {
    await wait(20, signal);
    return resourceIds.flatMap(rid => [{ resourceId: rid, start: from.slice(0, 10) + 'T08:00', end: from.slice(0, 10) + 'T12:00' }]);
  },
  async save(change) {
    await wait(20);
    if (change.event.start.endsWith('T11:45')) throw Object.assign(new Error('rule 17'), { userMessage: 'The last slot is kept for emergencies.' });
    const saved = { ...change.event, id: change.type === 'create' ? nextId++ : change.event.id };
    db.set(saved.id, saved);
    return saved;
  },
  async remove(event) { await wait(20); db.delete(event.id); return true; }
};

const cal = create('#cal', { provider, resources: [{ id: 'R1', name: 'Dermatology' }], date: '2026-12-20', view: 'day', loading: { timeout: 5000 } });
await cal.ready();
console.log(cal.dayState('R1', '2026-12-20'));                       // 'loaded'

const created = await cal.events.add({ resourceId: 'R1', start: '2026-12-20T10:00', end: '2026-12-20T10:15', title: 'B' });
console.log(created.id);                                             // 100: the server's id

const refused = await cal.events.add({ resourceId: 'R1', start: '2026-12-20T11:45', end: '2026-12-20T12:00', title: 'C' }).catch(e => e);
console.log(refused.userMessage);                                    // the change was put back
```

## Refreshing

```js norun
cal.refresh({ resourceId: 'R1', from: '2026-12-20', to: '2026-12-21' });   // another clerk changed one clinic-day
cal.reload();                                                               // forget everything on screen
```

Live updates pushed from the server (`provider.subscribe`) are planned for a later release; until then, refresh the day you know changed, or poll.

## Without a provider

Pass `events` and `timespans` arrays at `create()`, and change them through `cal.events.*` and `cal.timespans.set()`. Changes apply directly; every day counts as loaded.

## Writing a provider for a legacy backend

- Map the backend's fields in the provider: `start_date`/`end_date`/`text`/`resource_id` are accepted as they are.
- Keep ids as the backend gives them (numbers stay numbers).
- Map the backend's refusal codes to `userMessage` texts, in the clerk's language.
- `examples/custom-provider.html` shows a provider on a fake network you control: latency, answers out of order, failures, hangs, refusals and offline.
