# Events

```js norun
const off = cal.on('eventMove', (event, previous) => { … });   // on() returns a function that removes the listener
off();
```

- **Before-events** (`before…`) run in order and may veto: return `false`, or a Promise that resolves to `false`. The first veto wins and nothing changes.
- **After-events** are notifications; their return value is ignored.
- **Contexts** (`ctx`) carry what is known about the place: `resourceId`, `day`, `start`, `end`, `event`, `timespan`, `resource`, `nativeEvent`, and helpers such as `close()` and `can(action)`.
- **The full argument types** are in `MawidEventMap` (`types/types.d.ts`).

## Before-events (can veto)

| Event | Arguments | Typical host use |
|---|---|---|
| `beforeEventCreate` | `ctx { resourceId, start, end, slots, overbook, … }` | Holiday or off-day confirmation, rights |
| `beforeEventMove` | `event, target { resourceId, start, end, patch? }` | Block referrals or read-only clinics; `target.patch` adds fields to the saved change |
| `beforeEventResize` | `event, { start, end }` | |
| `beforeEventRemove` | `event` | Confirm a cancellation |
| `beforeDateChange` | `{ from, to }` | Unsaved form guard |
| `beforeViewChange` | `{ from, to }` | Unsaved form guard |
| `beforeLoad` | `{ resourceIds, from, to }` | Show your own spinner, or skip a load |

## Data changes (after the provider confirmed)

| Event | Arguments |
|---|---|
| `eventCreate` | `event, null` |
| `eventMove`, `eventResize`, `eventUpdate` | `event, previous` |
| `eventRemove` | `removed, previous` |
| `commitError` | `{ change, error, defaultPrevented, preventDefault() }`: a save was refused and put back. The default message is a toast showing `error.userMessage`; call `preventDefault()` to show your own |
| `pendingChange` | `{ id, pending }`: a save started or finished |
| `dataChange` | `{ days, … }`: the store changed (for custom views) |

## Loading

| Event | Arguments |
|---|---|
| `load` | `{ resourceIds, from, to, events, keys }` |
| `loadError` | `{ resourceIds, from, to, error, keys, defaultPrevented, preventDefault() }`: after the retries. Default: one message with Retry |
| `loadingChange` | `loading` (boolean) |
| `warning` | `{ code, message, cause }`: e.g. `W_LOAD_RETRY`, `E_CONFIG_INVALID` (`errors.md`) |

## Pointer, keyboard and requests

| Event | Arguments |
|---|---|
| `eventClick`, `eventDblClick` | `ctx` (with `event`) |
| `slotClick`, `slotDblClick` | `ctx` (a slot) |
| `contextMenu` | `ctx` |
| `createRequest` | `ctx`: the host opens its form and adds the event. `ctx.open(form)` shows the form per `appointmentCreationMode` and removes the draft when it closes; a host with its own dialog calls `ctx.close()` when done |
| `editRequest` | `event, ctx`: the host opens its edit form |
| `menuClick` | `item, ctx` |
| `quickAction` | `action, event` |
| `refused` | `{ action, reason, message, … }`: a gesture or key was refused (`message` is translated). The default shows a toast |
| `gestureStart`, `gestureEnd` | `info` |

## Navigation and state

| Event | Arguments |
|---|---|
| `dateChange` | `date, previous` |
| `viewChange` | `view, previous` |
| `modeChange` | `state, previous` |
| `resourceChange` | `active, previous` (the working clinic) |
| `resourcesChange` | (none): the resource list changed |
| `selectionChange` | `selection, previous` (multi mode) |
| `configChange` | `changed` (option names) |
| `destroy` | (none) |

## Shell

| Event | Arguments |
|---|---|
| `drawerOpen` | `handle` |
| `drawerClose` | `handle, reason` |
| `pickerToggle` | `open` |
| `favouritesChange` | `favourites` (ids) |

## Example

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  resources: [{ id: 'R1', name: 'Dermatology' }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }],
  events: [{ id: 7, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'Referral', status: 'referral' }]
});

// a host rule: referral appointments are never moved
cal.on('beforeEventMove', event => event.status !== 'referral');
const moved = [];
cal.on('eventMove', event => moved.push(event.id));

await cal.events.update(7, { start: '2026-12-20T10:00', end: '2026-12-20T10:15' });   // the API is not a gesture: no veto
console.log(moved);                                                                     // [7]
```
