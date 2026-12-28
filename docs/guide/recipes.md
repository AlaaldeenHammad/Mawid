# Recipes

Short answers to "how do I…". Every `js` block here runs in the tests against the built package.

- [Block a break or a holiday](#block-a-break-or-a-holiday)
- [Leave cancelled appointments out of the count](#leave-cancelled-appointments-out-of-the-count)
- [Make a clinic, or the whole calendar, read-only](#make-a-clinic-or-the-whole-calendar-read-only)
- [Ask before a cancellation](#ask-before-a-cancellation)
- [Show your own fields on appointments](#show-your-own-fields-on-appointments)
- [Add an item to the menu](#add-an-item-to-the-menu)
- [Undo a move](#undo-a-move)
- [Go to the next free slot](#go-to-the-next-free-slot)
- [Follow the system dark mode](#follow-the-system-dark-mode)
- [Show your own loading indicator](#show-your-own-loading-indicator)
- [Refresh when another user changes something](#refresh-when-another-user-changes-something)

## Block a break or a holiday

A timespan with `kind: 'blocked'` closes time inside the clinic's hours. Nothing can be booked or moved there.

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day', now: () => '2026-12-20T07:00',
  resources: [{ id: 'R1', name: 'Dermatology' }],
  timespans: [
    { resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T14:00' },                                   // hours
    { resourceId: 'R1', start: '2026-12-20T11:00', end: '2026-12-20T11:30', kind: 'blocked', label: 'Break' }  // break
  ],
  events: []
});
console.log(cal.check('R1', '2026-12-20T11:00', '2026-12-20T11:15').reason);   // 'blocked'
```

A holiday is the same: one blocked timespan over the whole day. With a provider, return these from `timespans()`.

## Leave cancelled appointments out of the count

By default every appointment takes a place. `countsTowardSlot` says which ones do:

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day', now: () => '2026-12-20T07:00',
  resources: [{ id: 'R1', capacity: { perSlot: 1 } }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T12:00' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', status: 'cancelled' }],
  countsTowardSlot: event => event.status !== 'cancelled'
});
console.log(cal.check('R1', '2026-12-20T09:00', '2026-12-20T09:15').ok);   // true: the cancelled one doesn't count
```

`isOverbook` works the same way for overbooks, which count against the day's overbook limit instead of the slot.

## Make a clinic, or the whole calendar, read-only

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  resources: [{ id: 'R1', name: 'Open' }, { id: 'R2', name: 'Archive', readOnly: true }],   // one clinic
  events: [],
  can: (action, ctx) => action !== 'remove'                                              // nobody removes here
});
cal.set({ readonly: true });                                                               // everything, e.g. while offline
```

`can` is a hint for the screen: the server still decides. It's asked for `'create'`, `'move'`, `'resize'`, `'remove'`, `'edit'` and `'bookPast'`.

## Ask before a cancellation

A `before…` listener can return a Promise. Mawid waits for it, and `false` stops the change.

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  resources: [{ id: 'R1' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'Patient A' }]
});
const askClerk = async question => false;           // your dialog; here the clerk says no

cal.on('beforeEventRemove', event => askClerk(`Cancel ${event.title}?`));
```

The Delete key and the menu's Remove both ask first. `cal.events.remove()` from your own code doesn't: the API is yours, so it isn't vetoed.

## Show your own fields on appointments

`templates.capsule` maps your data onto what an appointment shows: the title, the reference (`ref`), a second line (`exam`) and the status.

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  resources: [{ id: 'R1' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15', title: 'Patient A', data: { mrn: '400123', scan: 'MRI knee' } }],
  templates: {
    capsule: event => ({ ref: event.data.mrn, exam: event.data.scan })
  }
});
```

Change the label of the reference ("HRN" in English) with `locales.register('en', { ref: 'MRN' })` (`localisation.md`). An appointment without a reference shows no label. Values are escaped. For the hover card, `templates.hoverCard` returns markup that *you* escape (`security.md`).

## Add an item to the menu

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  resources: [{ id: 'R1' }], events: [],
  contextMenu: {
    items: (ctx, defaults) => ctx.event
      ? [...defaults, { id: 'print', label: 'Print slip', run: ctx => window.print() }]   // on an appointment
      : defaults                                                                            // on a free slot
  }
});
cal.on('menuClick', (item, ctx) => { /* every item, yours and Mawid's */ });
```

An item is `{ id, label, run(ctx), icon?, danger?, disabled?, hidden? }`. Mawid's own items (`defaults`) can be reordered or left out.

## Undo a move

`eventMove` gives the appointment and where it was before. A toast with an action puts it back:

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day',
  resources: [{ id: 'R1' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T09:00', end: '2026-12-20T09:15' }]
});
cal.on('eventMove', (event, previous) => {
  cal.toast('Moved', {
    action: { label: 'Undo', run: () => cal.events.update(event.id, { start: previous.start, end: previous.end, resourceId: previous.resourceId }) }
  });
});
```

## Go to the next free slot

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  date: '2026-12-20', view: 'day', now: () => '2026-12-20T07:00',
  resources: [{ id: 'R1' }],
  timespans: [{ resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T09:00' }],
  events: [{ id: 1, resourceId: 'R1', start: '2026-12-20T08:00', end: '2026-12-20T08:15' }]
});
const start = cal.findFree('R1', '2026-12-20T08:00', 15);
console.log(start);                       // '2026-12-20T08:15'
if (start) cal.scrollToTime(start.slice(11));
```

`cal.nextFree()` does the same for everything on screen and highlights the slot (the menu's *Find free slot*).

## Follow the system dark mode

```js
import { create } from '@alaaldeen.hammad/mawid';

const dark = window.matchMedia('(prefers-color-scheme: dark)');
const cal = create('#cal', { resources: [{ id: 'R1' }], events: [], theme: dark.matches ? 'dark' : 'light' });
dark.addEventListener('change', e => cal.set({ theme: e.matches ? 'dark' : 'light' }));
```

## Show your own loading indicator

```js
import { create } from '@alaaldeen.hammad/mawid';

const spinner = document.createElement('div');
const show = loading => { spinner.hidden = !loading; };
const cal = create('#cal', { resources: [{ id: 'R1' }], provider: { events: async () => [] } });
show(cal.isLoading);                      // the first load started inside create()
cal.on('loadingChange', show);
```

To replace Mawid's own failure message too, call `preventDefault()` in `loadError` (`events.md`).

## Refresh when another user changes something

When your server pushes a change (WebSocket, server-sent events, polling), reload only that clinic and day. The cache keeps everything else. A day that isn't on screen is dropped from the cache and loads fresh when the user goes there.

```js norun
const socket = new WebSocket('wss://example.org/appointments');
socket.onmessage = msg => {
  const { clinicId, day } = JSON.parse(msg.data);                    // e.g. { clinicId: 'R1', day: '2026-12-20' }
  cal.refresh({ resourceId: clinicId, from: day, to: `${day}T23:59` });   // `to` is exclusive: this covers the whole day
};
```
