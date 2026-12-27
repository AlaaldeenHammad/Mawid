# Migrating from dhtmlxScheduler

Mawid is a clean-room successor: it does not copy dhtmlx code or its API shape. The concepts map closely, so a host port is mostly renaming and moving logic into a provider. This page maps the dhtmlxScheduler 5 API (public documentation) to Mawid.

## The main differences

- **One instance per container, no global.** `create(el, options)` returns the instance; there is no `window.scheduler`. Several calendars can share a page.
- **Wall strings, not `Date`s.** Times are `'YYYY-MM-DDTHH:mm'` in clinic time. `Date` and epoch input are accepted.
- **The provider owns data.** No `scheduler.load(url)` plus `dataProcessor`: the provider's `events()` and `save()` are called per resource-day, with caching, cancelling and ordering handled by Mawid (`providers.md`).
- **Optimistic changes with revert.** A refused save puts the appointment back and tells the clerk why. There is no full reload after each action.
- **The host opens its own forms** (`createRequest`, `editRequest`, `cal.drawer`); there is no lightbox.
- **Rules are data.** Slot length, capacity per slot and overbook limits live on the resource and in timespans; the same verdict (`cal.check()`) drives clicks, drags, resizes and the keyboard.

## API map

Option names are camelCase. The dhtmlx-style spellings (`first_hour`, `time_step`, `week_start`, …) are accepted as aliases, so a configuration ported from dhtmlx keeps working (`options.md`, Snake-case names).

| dhtmlxScheduler | Mawid |
|---|---|
| `scheduler.init(el, date, mode)` | `create(el, { date, view })` |
| `scheduler.config.first_hour` / `last_hour` | `firstHour` / `lastHour` |
| `scheduler.config.time_step` | `timeStep` (default slot length; per resource: `slotMinutes`) |
| `scheduler.config.hour_size_px` | `slotHeight` (px per slot, not per hour) |
| `scheduler.config.readonly` | `readonly`, per resource `readOnly`, per event `readonly` |
| `scheduler.config.drag_move` / `drag_resize` / `drag_create` | `drag: { move, resize, create }` |
| `scheduler.config.start_on_monday` | `weekStart` (0 = Sunday) |
| `scheduler.parse(data)` | `events` option, or `cal.events.add()` |
| `scheduler.load(url)` + `dataProcessor` | `provider: { events, timespans, save, remove }` |
| `scheduler.getEvent(id)` | `cal.events.get(id)` |
| `scheduler.getEvents(from, to)` | `cal.events.query({ from, to, resourceId })` |
| `scheduler.addEvent(ev)` | `cal.events.add(ev)` (a Promise) |
| `scheduler.updateEvent(id)` / `setEvent` | `cal.events.update(id, patch)` |
| `scheduler.deleteEvent(id)` | `cal.events.remove(id)` |
| `scheduler.clearAll()` + reload | `cal.reload()` |
| `scheduler.setCurrentView(date, mode)` | `cal.setDate(date)`, `cal.setView(view)` |
| `scheduler.getState()` | `cal.getState()` |
| `scheduler.updateView()` | `cal.render()` (rarely needed: changes redraw themselves) |
| `scheduler.getActionData(e)` | `cal.getActionData(e)` |
| `scheduler.addMarkedTimespan` / `blockTime` | `timespans` with `kind: 'available'` / `'blocked'` / `'highlight'` |
| `scheduler.templates.event_text`, `event_class` | `templates.capsule(event, ctx)` returns fields |
| `scheduler.templates.tooltip_text` | `templates.hoverCard(event, h, ctx)` |
| `scheduler.locale` | `locale`, `locales.register()` |
| Mini calendar extension | built in: the date title and `cal.openDatePicker()` |
| Units / timeline views | multi-clinic mode: `enableMultiMode`, `cal.setMode('multi')` |

## Events map

| dhtmlxScheduler | Mawid |
|---|---|
| `onBeforeEventChanged` (drag) | `beforeEventMove`, `beforeEventResize` |
| `onBeforeDrag` | `beforeEventMove` / `beforeEventCreate` |
| `onEventChanged` | `eventMove`, `eventResize`, `eventUpdate` |
| `onEventAdded` | `eventCreate` |
| `onBeforeEventDelete` / `onEventDeleted` | `beforeEventRemove` / `eventRemove` |
| `onClick` / `onDblClick` | `eventClick` / `eventDblClick` (and `editRequest`) |
| `onEmptyClick` | `slotClick` (and `createRequest` for a booking) |
| `onContextMenu` | `contextMenu`, or `contextMenu.items(ctx, defaults)` to change the menu |
| `onBeforeViewChange` / `onViewChange` | `beforeDateChange`, `beforeViewChange` / `dateChange`, `viewChange` |
| `onXLE` (loaded) | `load`, `loadingChange`, or `await cal.ready()` |
| `onLoadError` | `loadError` |

## Event fields

| dhtmlx | Mawid | |
|---|---|---|
| `start_date`, `end_date` | `start`, `end` | dhtmlx names accepted on input |
| `text` | `title` | accepted on input |
| `section_id` / custom unit field | `resourceId` (`resource_id` accepted) | |
| custom fields | the same names | kept on the event as they are (`ev.mrn`); `data` is free for an object of your own |

## Templates and the lightbox

| dhtmlxScheduler | Mawid |
|---|---|
| `templates.event_text`, `event_header` | `templates.capsule(event, ctx)` returns fields: `title`, `ref`, `exam`, `status` (escaped for you) |
| `templates.event_class` | `status` on the event, and `templates.capsule` returning `status` or `kind`. Colours come from the timespan or `legend`, not from classes |
| `templates.tooltip_text` | `templates.hoverCard(event, h, ctx)`: build it with the `h` tag, which escapes values (`security.md`) |
| `templates.hour_scale`, `day_date`, `week_date` | The language pack (`localisation.md`) |
| Lightbox (`showLightbox`, `lightbox.sections`) | Your own form, in `ctx.open()` from `createRequest` or in `cal.drawer.open()` from `editRequest` |
| `scheduler.config.icons_select` | `contextMenu.items(ctx, defaults)` and `quickActions` |

## Before and after

A typical dhtmlx setup:

```js norun
scheduler.config.first_hour = 7;
scheduler.config.last_hour = 17;
scheduler.config.time_step = 15;
scheduler.init('scheduler_here', new Date(2026, 11, 20), 'week');
scheduler.load('/api/events');
const dp = new dataProcessor('/api/events');
dp.init(scheduler);
scheduler.templates.event_text = (start, end, ev) => `${ev.text} ${ev.mrn}`;
scheduler.attachEvent('onBeforeEventDelete', (id, ev) => confirm(`Delete ${ev.text}?`));
scheduler.attachEvent('onEmptyClick', date => openBookingForm(date));
```

The same in Mawid. An in-memory `server` stands in for the backend:

```js
import { create, date } from '@alaaldeen.hammad/mawid';

const server = { rows: [{ id: 1, resource_id: 'R1', start_date: '2026-12-20 09:00', end_date: '2026-12-20 09:15', text: 'Patient A', mrn: '400123' }] };

const cal = create('#cal', {
  first_hour: 7, last_hour: 17, time_step: 15,                     // the dhtmlx names still work
  date: '2026-12-20', view: 'week',
  resources: [{ id: 'R1', name: 'Dermatology' }],
  provider: {
    // the backend's rows as they are: dhtmlx field names are read, other fields are kept as they are
    // from/to are wall strings ('2026-12-20T00:00'); date.toWall() reads the backend's '2026-12-20 09:00' too
    events: async ({ from, to }) => server.rows.filter(r => date.toWall(r.start_date) < date.toWall(to) && date.toWall(r.end_date) > date.toWall(from)),
    timespans: async () => [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T16:00' }],
    save: async change => change.event,                            // POST it; return the saved row
    remove: async event => true
  },
  templates: { capsule: ev => ({ ref: ev.mrn }) }
});
cal.on('beforeEventRemove', ev => confirm(`Delete ${ev.title}?`));
cal.on('createRequest', ctx => openBookingForm(ctx));             // ctx.start, ctx.end, ctx.resourceId, ctx.open()

const confirm = () => true, openBookingForm = () => {};
await cal.ready();
console.log(cal.events.get(1).title, cal.events.get(1).mrn);        // 'Patient A' '400123'
```

What changed:
- **Clinics are explicit.** dhtmlx's week view shows one calendar. Mawid shows one clinic, or several side by side in multi mode.
- **Loading is per day and cancelled when it leaves the screen.** There's no `load()` of a whole range.
- **Saving is the provider's job.** There's no data processor, and no full reload after a save.
- **Booking is a request.** A click on a free slot doesn't make an event: it asks your form.

## Pitfalls

- **`slotHeight` is per slot, not per hour.** dhtmlx's `hour_size_px: 88` at 15-minute steps is `slotHeight: 22`.
- **`end` is exclusive.** A 09:00–09:15 appointment ends at `'…T09:15'`, the same as dhtmlx.
- **The default work week is Sunday to Thursday.** For Monday to Friday: `workDays: [1, 2, 3, 4, 5], weekStart: 1`.
- **Times are wall strings.** Strings with `Z` or an offset are refused, and epoch numbers are read as a UTC clock (`troubleshooting.md`).
- **`events.add()` / `update()` / `remove()` return Promises.** They reject when the server refuses, after the change has been put back on screen. Don't treat the first redraw as saved.
- **Temporary ids.** An event added without an id gets `mw-tmp-N` until the server's answer gives its real id.
- **Compare dates as dates.** The provider gets `from` and `to` as `'YYYY-MM-DDTHH:mm'`. A backend's `'YYYY-MM-DD HH:mm'` doesn't compare with them as text; read both with `date.toWall()`, or filter in SQL.
- **No `updateView()` after a change.** Every change redraws by itself.
- **One instance per container.** Code that reached for `window.scheduler` needs the instance passed to it.
- **Distinct change events.** dhtmlx's `onEventChanged` covers every edit; Mawid has `eventMove`, `eventResize` and `eventUpdate`.

## Porting a host app

1. **Write the provider** around the existing endpoints. Map the backend's refusal codes to `userMessage` texts.
2. **Move rules into data:** slot length and capacity onto the resources, clinic hours and blocks into timespans, the app's counting rules into `countsTowardSlot` / `isOverbook`, rights into `can`.
3. **Move the forms** to `createRequest` / `editRequest`, in `cal.drawer` or the app's own dialogs.
4. **Replace the context menu** with `contextMenu.items(ctx, defaults)`, keeping the app's item order and labels.
5. **Run both side by side** behind a feature flag. Compare slot and overbook counts on the same data with an automated test in the host app, and keep the old screen as the fallback until clerks have used the new one.

## Checklist

- [ ] Every `scheduler.config.*` is mapped (the snake_case names are accepted as they are).
- [ ] The provider reads, saves and removes, and gives `userMessage` for every refusal code.
- [ ] Clinic hours and blocks come from `timespans`. Capacity and slot length are on the resources.
- [ ] `countsTowardSlot`, `isOverbook` and `can` hold the app's rules.
- [ ] `createRequest` and `editRequest` open the app's forms.
- [ ] Before-events replace every `onBefore…` veto.
- [ ] The context menu has the app's items, in the app's order.
- [ ] Dates are wall strings end to end.
- [ ] The language pack has the app's wording (`localisation.md`).
- [ ] The calendar has a `label`, and the forms label their fields (`accessibility.md`).
- [ ] Slot and overbook counts match the old screen on the same data.
