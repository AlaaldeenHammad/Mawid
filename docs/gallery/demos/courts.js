/**
 * Mawid gallery demo: courts (docs/gallery/courts.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create, locales } from '@alaaldeen.hammad/mawid';

// sports courts: hourly slots, a doubles court that takes two groups, maintenance blocks
locales.register('en-x-courts', {
  ref: 'Member', patients: n => `${n} bookings`, expand: 'Press to show each booking.',
  noHours: 'Court closed', home: 'Your court', openSingle: n => `Open ${n} alone`,
  status: { scheduled: 'Booked', checkedin: 'Playing' },
  reasons: { full: 'That court is taken then.', blocked: 'The court is closed for maintenance then.', noHours: 'The court is closed on this day.' },
  shell: { modeSingle: 'One court', modeMulti: 'All courts', changeClinic: 'Change court', addClinic: 'Add court', trayLabel: 'Courts on screen',
    homeTip: 'The court you manage.', full: m => `Up to ${m} courts side by side.`, dayOnly: 'All courts shows one day.' }
});

const resources = [
  { id: 'c1', name: 'Court 1 · tennis', slotMinutes: 60 },
  { id: 'c2', name: 'Court 2 · tennis', slotMinutes: 60 },
  { id: 'p1', name: 'Padel', slotMinutes: 60, capacity: { perSlot: 2 } },
  { id: 'b1', name: 'Basketball', slotMinutes: 60 }
];
const cal = create(container, {
  resources, locale: 'en-x-courts', enableMultiMode: true, firstHour: 6, lastHour: 23, slotHeight: 40,
  timespans: sample.hours({ resources, open: 6, close: 23,
    extra: (r, day) => r.id === 'c2' ? [{ resourceId: 'c2', start: `${day}T07:00`, end: `${day}T09:00`, kind: 'blocked', label: 'Resurfacing' }] : [] }),
  events: sample.events({ resources, open: 6, close: 23, fill: 0.4, seed: 11,
    titles: ['Club training', 'Singles', 'Doubles', 'Junior lesson', 'League match', 'Open play'] })
});
cal.setMode('multi');
cal.scrollToTime('16:00');
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Booked' }));
// #endregion demo
