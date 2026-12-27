/**
 * Mawid gallery demo: rooms (docs/gallery/rooms.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create, locales } from '@alaaldeen.hammad/mawid';

// meeting rooms: the same calendar, with its own words. A private language code (en-x-rooms)
// keeps this wording to this calendar; other calendars on the page keep theirs.
locales.register('en-x-rooms', {
  ref: 'Host', patients: n => `${n} meetings`, expand: 'Press to show each meeting.',
  noHours: 'Room closed', home: 'Your room', openSingle: n => `Open ${n} alone`,
  status: { scheduled: 'Booked', checkedin: 'In progress' },
  reasons: { full: 'That room is taken then. Pick another time or room.', noHours: 'The room is closed on this day.', readonly: 'This room can’t be booked here.' },
  shell: { modeSingle: 'One room', modeMulti: 'All rooms', changeClinic: 'Change room', addClinic: 'Add room', trayLabel: 'Rooms on screen',
    homeTip: 'The room you look after. It stays on screen in both modes.', full: m => `Up to ${m} rooms side by side.`,
    dayOnly: 'All rooms shows one day. Your view comes back when you switch to one room.' },
  picker: { title: 'Rooms', search: 'Search rooms', searchPh: n => `Search ${n} rooms`, none: 'No room matches', home: 'Your room',
    results: n => (n === 1 ? '1 room found' : `${n} rooms found`), collapse: 'Hide room list', expand: 'Show room list' }
});

const resources = [
  { id: 'atlas', name: 'Atlas (12 seats)', slotMinutes: 30 },
  { id: 'nile', name: 'Nile (6 seats)', slotMinutes: 30 },
  { id: 'petra', name: 'Petra (4 seats)', slotMinutes: 30 },
  { id: 'focus', name: 'Focus booth', slotMinutes: 30 }
];
const cal = create(container, {
  resources, locale: 'en-x-rooms', enableMultiMode: true, firstHour: 8, lastHour: 19,
  workDays: [1, 2, 3, 4, 5], weekStart: 1,
  timespans: sample.hours({ resources, open: 8, close: 19 }),
  events: sample.events({ resources, open: 8, close: 19, fill: 0.35, seed: 21,
    titles: ['Weekly sync', 'Design review', 'Interview', '1:1', 'Budget planning', 'Customer call', 'Retro', 'Onboarding'] })
});
cal.setMode('multi');
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New meeting' }));
// #endregion demo
