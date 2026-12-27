/**
 * Mawid gallery demo: home (docs/gallery/home.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// two clinics, a work week of synthetic appointments; drag one, or stretch over free slots
const resources = [
  { id: 'derm', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 3, allowOverbook: true } },
  { id: 'xray', name: 'Radiology', slotMinutes: 20 }
];
const cal = create(container, {
  resources, enableMultiMode: true, firstHour: 7, lastHour: 17, view: 'workweek',
  timespans: sample.hours({ resources }),
  events: sample.events({ resources })
});
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New booking' }));
// #endregion demo
