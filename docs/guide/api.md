# API

```js norun
import { create, createEngine, version, MawidError, CODES, date, layout, modes, capsules, locales, h, esc } from '@alaaldeen.hammad/mawid';
```

The types (`MawidOptions`, `MawidInstance`, `MawidEngine`, `Provider`, `MawidEventMap`, …) come with the package (`types/index.d.ts`).

## Package exports

| Export | What it is |
|---|---|
| `create(container, options)` | Mounts a calendar in an element (or a selector) and returns the instance |
| `createEngine(options)` | The headless core: data, rules, navigation and events, without any DOM |
| `version` | The library version, e.g. `'0.10.1'` |
| `MawidError`, `CODES` | The error class (`err.code`, `err.details`) and the stable codes (`errors.md`) |
| `date` | Wall-time helpers: `parse`, `toWall`, `toWallString`, `dayKey`, `add`, `startOf`, `diff`, `isSameDay`, `weekday`, `minutesOfDay`, `format`, `hijri` |
| `layout` | Capacity and packing: `rulesFor`, `usageAt`, `check`, `nearestFree`, `pack`, `slotAt` |
| `modes` | The mode names: `SINGLE` (`'single'`) and `MULTI` (`'multi'`) |
| `capsules` | For custom views: `THEMES`, `render`, `renderStack`, `model`, and `applyStyles(el)`, which places inserted markup (Mawid's markup carries its inline styles in `data-s`, so a strict Content-Security-Policy does not block them) |
| `locales` | `register(code, pack)`, `pack(code)`, `codes()`: language packs |
| `h`, `esc` | Safe HTML helpers for templates: `h` builds markup with escaping, `esc` escapes a string |

These, the instance members below, the options (`options.md`), the events (`events.md`) and the error codes (`errors.md`) are the public API that semver covers (`stability.md`). Anything else, a namespace member not listed here included, is internal.

## Instance: options and state

| Member | Returns | |
|---|---|---|
| `get(name)` | value | Current option value |
| `set(patch)` | `string[]` | Changes options; returns the names that changed |
| `now()` | wall string | The clinic's current time |
| `getState()` | object | `{ mode, date, view, range, active, selection, isLoading }` |
| `version` | string | Same as the export |
| `el` | element | The `.mawid` element (`create()` only) |
| `isDestroyed` | boolean | |
| `destroy()` | | Removes DOM, listeners and timers; cancels requests; safe twice |

## Navigation

| Member | Returns | |
|---|---|---|
| `date`, `view`, `range` | read-only | Current day, view, and `{ from, to, days }` |
| `columns()` | `Column[]` | The columns on screen: `{ key, day, resourceId }` |
| `setDate(date)`, `setView(view)` | `Promise<boolean>` | `false` when `beforeDateChange` / `beforeViewChange` vetoed |
| `next()`, `prev()`, `today()` | `Promise<boolean>` | Step by the view's length |
| `mode`, `setMode('single' \| 'multi')` | | Multi needs `enableMultiMode` |

## Data

| Member | Returns | |
|---|---|---|
| `events.get(id)`, `events.query({ resourceId, from, to })` | event(s) | From the store (what is loaded) |
| `events.add(event)` | `Promise<event>` | Optimistic: shown at once, saved through the provider; refused → put back and rejected |
| `events.update(id, patch)` | `Promise<event>` | Same. dhtmlx names (`start_date`, `text`, …) are accepted |
| `events.remove(id)` | `Promise<event>` | Same |
| `events.isPending(id)` | boolean | A save is in flight for it |
| `resources.set(input)`, `get(id)`, `list()`, `groups()`, `update(id, patch)` | | Resources (clinics) |
| `resources.active`, `setActive(id)` | | The working clinic (single mode) |
| `resources.selection()`, `select(ids)`, `toggle(id)`, `isFull()` | | The clinics side by side (multi mode) |
| `timespans.set(resourceId, day, spans)`, `add`, `remove`, `query` | | Clinic hours and blocks |
| `isLoading`, `ready()` | | `ready()` resolves when the days on screen loaded or failed |
| `refresh({ resourceId, resourceIds, from, to })` | `Promise` | Fetch those days again (default: the screen) |
| `reload()` | `Promise` | Forget the cache and load the screen again |
| `retry()` | `Promise` | Load the failed days on screen again |
| `dayState(resourceId, day)` | `'none' \| 'loading' \| 'loaded' \| 'failed'` | Without a provider every day is `'loaded'` |
| `failures()` | `[{ resourceId, day, error }]` | Failed days on screen |
| `batch(fn)` | | Many changes, one redraw |

## Rules and capacity

| Member | Returns | |
|---|---|---|
| `check(resourceId, from, to, { excludeId })` | `Verdict` | `{ ok, reason, overbook, segs }`: the same verdict gestures use |
| `capacity(resourceId, at)` | usage | The slot at `at`: places, booked, free |
| `findFree(resourceId, at, minutes)` | wall string or `null` | Nearest start where the booking fits without an overbook |
| `rules(resourceId)` | rules | Step and capacity for a resource |
| `dayInput(resourceId, day)` | object | The raw input of the capacity rules for one resource-day (events, timespans, rules): for custom views |
| `can(action, ctx)` | boolean | The host's `can` option, with the `bookPast` default |

## Events

| Member | |
|---|---|
| `on(name, fn)` | Returns a function that removes the listener |
| `once(name, fn)`, `off(name, fn)` | |
| `emit(name, …args)`, `ask(name, …args)`, `listens(name)` | For plugins and UI layers: send an event, run a before-event (`Promise<boolean>`) |
| `use(plugin, options)` | `plugin.install(cal, options)` may return a dispose function, run on `destroy()` |

## View, gestures and shell (`create()` only)

| Member | |
|---|---|
| `render()`, `flush()` | Redraw everything; draw pending changes now |
| `viewStats` | `{ capsules, columns, frames }` |
| `focus(id)` | Go to an appointment and focus it (`Promise<boolean>`) |
| `scrollToTime('08:30')` | |
| `nextFree()` | Highlight the next free slot on screen: `{ resourceId, start, end }` or `null` |
| `openMenu(target, at)`, `closePopups()` | `target`: `{ eventId }` or `{ resourceId, start }` |
| `cancelGesture()` | Stop a drag, resize or stretch (nothing saved) |
| `getActionData(domEvent)` | What is under a pointer event: an event or slot context |
| `toast(text, { tone, timeout, action, announce })` | A message; returns `{ close, el }` |
| `drawer.open({ title, content, actions, width, onClose, presentation, purpose, confirmDiscard })`, `close()`, `isOpen`, `current` | The frame for host forms: a side drawer, or a centred modal with `presentation: 'modal'`. `purpose: 'create'` follows `appointmentCreationMode` (what `ctx.open()` of `createRequest` uses). The handle: `el`, `body`, `close(reason)`, `setTitle`, `setBusy`, `setDirty`, `isDirty`, `presentation`, `isOpen`. With unsaved changes, `close`, `escape`, `scrim` and `cancel` ask first unless `confirmDiscard: false` |
| `picker` | The clinic panel (`open`, `close`, `toggle`, `focusSearch`, `isOpen`, `favourites`), or `null` when off |
| `openDatePicker()` | Opens the mini calendar |

## Keyboard map

| Where | Keys |
|---|---|
| Anywhere in the calendar (not in a field) | T today · D/W/F day, week, work week · M single/multi · PageUp/PageDown previous/next · `/` search clinics |
| Grid slot cursor | arrows by slot (mirrored in Arabic) · Enter, Shift+F10 or the menu key: slot menu · Esc closes popups |
| Appointment | Enter: menu · Delete: remove · Up/Down: previous/next appointment · Left/Right: cursor in the next column |
| Menu | arrows, Home/End, Enter/Space, Esc (focus returns), Tab closes |
| Mode switch | Left/Right (mirrored) switch, as a radio group |
| Date title | Enter/Space opens the mini calendar |
| Mini calendar | arrows by day/week (mirrored) · Home/End: week start/end · PageUp/PageDown: month (Shift: year) · Enter/Space picks · Esc closes, focus returns to the title |
| Clinic panel | `/` from the grid focuses search · Down/Up move between search, group headers and rows · Home/End (End draws the rest of a long list) · Enter in search picks the first result · Esc clears the search, then closes the overlay panel |
| Drawer | focus starts on the first field · Tab/Shift+Tab stay inside · Esc closes, focus returns to the opener |
| Toasts | Tab reaches the action and dismiss buttons; focus pauses the timer |

The grid's keys are ignored inside the drawer, panel, mini calendar and toasts. Those widgets keep their own keys.

## Example

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  now: () => '2026-12-20T08:00',   // a fixed clock, so the example prints the same on any day
  resources: [{ id: 'R1', name: 'Dermatology', slotMinutes: 15 }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'A' }]
});

const v = cal.check('R1', '2026-12-20T09:00', '2026-12-20T09:15');
console.log(v.ok);                                            // false: the slot is full
console.log(cal.findFree('R1', '2026-12-20T09:00', 15));      // '2026-12-20T08:45' or '…T09:15', the nearest free start

await cal.events.update(1, { start: '2026-12-20T10:00', end: '2026-12-20T10:15' });
console.log(cal.events.get(1).start);                         // '2026-12-20T10:00'
await cal.setView('workweek');
console.log(cal.columns().length);                            // 5
```
