# Getting started

Mawid (موعد) is a scheduling component for appointment desks: day, work week and week time grids, one clinic or several side by side, capacity-aware slots, drag to move, Arabic and right-to-left, and a keyboard map for every action. It has no runtime dependencies and works with plain JavaScript.

> **Examples in these guides run.** Every `js` code block in `docs/guide/` is executed by `tests/contract/docs-examples.test.js` against the built package. Blocks marked `js norun` show host code that needs a server.

## 1. Install

```bash
npm install @alaaldeen.hammad/mawid      # before it is on npm: a tarball, see installation.md
```

```js norun
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';
```

No bundler? Load `dist/mawid.min.css` and `dist/mawid.esm.min.js` (or the `window.Mawid` script) straight from a page: `installation.md`.

Give the calendar a container **with a height**. The grid scrolls inside it:

```html
<div id="cal" style="height: 720px"></div>
```

## 2. Create a calendar

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  view: 'workweek',
  date: '2026-12-20',
  firstHour: 7, lastHour: 17,
  resources: [{ id: 'R1', name: 'Dermatology', slotMinutes: 15 }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }],
  events: [
    { id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'Patient A', status: 'scheduled' }
  ]
});

cal.on('eventMove', (event, previous) => console.log(`moved ${event.id} from ${previous.start} to ${event.start}`));
```

- **Times** are wall strings, `'YYYY-MM-DDTHH:mm'`: the clinic's local time, with no time zone. Mawid also accepts a `Date` (its local fields are read) and always gives wall strings back. Strings with a zone (`Z`, `+03:00`) are refused: convert them first (`troubleshooting.md`).
- **Timespans** are the clinic's hours. A slot inside them is bookable; outside them, a booking is an overbook. Without capacity information each slot takes one appointment.
- **`create()` returns the instance.** Everything else is a method or an event on it (`api.md`, `events.md`).

## 3. Let the host book

Mawid never invents an appointment. A click or a stretch on free slots asks the host with `createRequest`; the host shows its own form and adds the event when it is saved.

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  resources: [{ id: 'R1', name: 'Dermatology' }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }],
  events: []
});

cal.on('createRequest', ctx => {
  // ctx: { resourceId, start, end, slots, overbook, open(form), close(), … }
  // ctx.open() shows the form in the creation surface: the side drawer, or a centred modal
  // with appointmentCreationMode: 'modal'. Closing the form removes the draft.
  ctx.open({
    title: 'Book appointment',
    content: body => { body.innerHTML = '<label>Patient <input name="name"></label>'; },
    actions: [
      { id: 'cancel', label: 'Cancel' },
      { id: 'save', label: 'Book', primary: true, run: async h => {
        const name = h.body.querySelector('input').value || 'Walk-in';
        await cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: name });
        h.close('saved');
      } }
    ]
  });
});
```

Typing in the form marks it changed: closing it then by Esc, the close button, the scrim or a `cancel` action asks "Discard changes?" first. Saving (`h.close('saved')`) never asks. A host with its own dialog can still call `ctx.close()` itself when its form closes.

## 4. Load data from a server

A real host gives a **provider** instead of static arrays. Mawid asks for the days on screen, caches them, cancels what leaves the screen, and saves changes optimistically. See `providers.md`.

```js norun
const cal = create('#cal', {
  resources: { groups: [{ id: 'out', name: 'Outpatient' }], items: clinics },
  provider: {
    events: ({ resourceIds, from, to, signal }) => fetchJson(`/api/appointments?${q(resourceIds, from, to)}`, { signal }),
    timespans: ({ resourceIds, from, to, signal }) => fetchJson(`/api/hours?${q(resourceIds, from, to)}`, { signal }),
    save: change => postJson('/api/appointments', change),
    remove: event => del(`/api/appointments/${event.id}`)
  }
});
```

## 5. Arabic, right to left, dark

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  locale: 'ar', digits: 'arab', hijri: 'secondary', theme: 'dark',
  date: '2026-12-20',
  resources: [{ id: 'R1', name: 'الجلدية' }], events: []
});
cal.set({ locale: 'en', digits: 'latn', theme: 'light' });   // switches in place, no reload
```

## 6. Clean up

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { resources: [{ id: 'R1' }], events: [] });
cal.destroy();   // removes the DOM, listeners and timers; cancels requests; safe to call twice
```

## Next

- `recipes.md`: short answers to "how do I…".
- `lifecycle.md`: what happens from `create()` to `destroy()`, and using Mawid inside React or Vue.
- `options.md`: every option, its default, and whether `set()` can change it.
- `api.md`: the instance methods.
- `events.md`: every event and its arguments.
- `providers.md`: loading, caching, saving, failures.
- `theming.md`: themes, brand colours, capsule themes.
- `migration.md`: from dhtmlxScheduler.
- `errors.md`: error and warning codes; `troubleshooting.md` when something looks wrong.
- `plugins.md`, `localisation.md`, `accessibility.md`, `security.md`, `browser-support.md`, `stability.md`.
- Live pages: `examples/index.html` (the full demo) and `examples/custom-provider.html` (a provider on a fake network).
