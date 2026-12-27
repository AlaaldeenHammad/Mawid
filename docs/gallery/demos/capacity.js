/**
 * Mawid gallery demo: capacity (docs/gallery/capacity.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// two places per slot, three overbooks a day, a blocked break, and a cancelled visit that doesn't count
const day = sample.today;
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 3, allowOverbook: true } }];
const cal = create(container, {
  resources, view: 'day', date: day, firstHour: 7, lastHour: 15,
  countsTowardSlot: ev => ev.status !== 'cancelled',
  timespans: [
    { resourceId: 'derm', start: `${day}T08:00`, end: `${day}T14:00` },
    { resourceId: 'derm', start: `${day}T11:00`, end: `${day}T11:30`, kind: 'blocked', label: 'Staff meeting' }
  ],
  events: [
    { id: 1, resourceId: 'derm', start: `${day}T09:00`, end: `${day}T09:15`, title: 'Lina Haddad' },
    { id: 2, resourceId: 'derm', start: `${day}T09:00`, end: `${day}T09:15`, title: 'Omar Saleh' },       // the 09:00 slot is now full
    { id: 3, resourceId: 'derm', start: `${day}T09:15`, end: `${day}T09:30`, title: 'Maya Chen', status: 'cancelled' },
    { id: 4, resourceId: 'derm', start: `${day}T14:30`, end: `${day}T14:45`, title: 'Sami Odeh', status: 'overbook' }
  ]
});
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Walk-in', status: ctx.overbook ? 'overbook' : 'scheduled' }));
// #endregion demo
