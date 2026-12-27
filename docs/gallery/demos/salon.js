/**
 * Mawid gallery demo: salon (docs/gallery/salon.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create, locales } from '@alaaldeen.hammad/mawid';

// a hair salon: stylists are the resources, services have their own lengths
locales.register('en-x-salon', {
  ref: 'Phone', patients: n => `${n} clients`, expand: 'Press to show each client.',
  noHours: 'Day off', home: 'Your chair', openSingle: n => `Open ${n} alone`,
  status: { scheduled: 'Booked', checkedin: 'In the chair', noshow: 'Didn’t come' },
  reasons: { full: 'That stylist is busy then.', noHours: 'The stylist is off this day.' },
  shell: { modeSingle: 'One stylist', modeMulti: 'All stylists', changeClinic: 'Change stylist', addClinic: 'Add stylist', trayLabel: 'Stylists on screen',
    homeTip: 'Your own chair. It stays on screen in both modes.', full: m => `Up to ${m} stylists side by side.`,
    dayOnly: 'All stylists shows one day.' }
});

const resources = [
  { id: 'rana', name: 'Rana', slotMinutes: 15, color: '#B5517A' },
  { id: 'tariq', name: 'Tariq', slotMinutes: 15, color: '#2E7D6B' },
  { id: 'mei', name: 'Mei', slotMinutes: 15, color: '#6A5ACD' }
];
const services = ['Cut', 'Cut and blow-dry', 'Colour', 'Beard trim', 'Highlights'];
const cal = create(container, {
  resources, locale: 'en-x-salon', enableMultiMode: true, firstHour: 9, lastHour: 20,
  capsuleTheme: 'classic-card',
  timespans: sample.hours({ resources, open: 10, close: 20,
    extra: (r, day) => [{ resourceId: r.id, start: `${day}T14:00`, end: `${day}T14:30`, kind: 'blocked', label: 'Lunch' }] }),
  events: sample.events({ resources, open: 10, close: 20, fill: 0.4, seed: 5, titles: sample.names, statuses: ['scheduled', 'scheduled', 'checkedin'] })
    .map((ev, i) => ({ ...ev, exam: services[i % services.length] })),
  templates: { capsule: ev => ({ ref: `07${String(ev.id).padStart(8, '0').slice(-8)}` }) }
});
cal.setMode('multi');
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Walk-in', exam: 'Cut' }));
// #endregion demo
