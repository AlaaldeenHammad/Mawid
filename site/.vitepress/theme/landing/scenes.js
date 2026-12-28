// @ts-check
/**
 * Mawid home page: the live calendars. Each scene is what a host writes, on the built package and the
 * public API only. All names are made up; the day shown is always in the coming week, so the page
 * looks the same on any day, at any hour.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
const keyOf = (/** @type {Date} */ d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Monday of the next week (weeks start on Sunday): no day on screen is past, whatever today is */
export function comingDay(from = new Date()) {
  return keyOf(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 8 - from.getDay()));
}
const plus = (/** @type {string} */ day, /** @type {number} */ n) => { const [y, m, d] = day.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n)); };
const at = (/** @type {string} */ time, /** @type {number} */ mins) => { const [h, m] = time.split(':').map(Number); const t = h * 60 + m + mins; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

/**
 * appointments from short rows: [resource, start, minutes, title, extra]
 * @param {string} day
 * @param {any[][]} rows
 */
const book = (day, rows) => rows.map(([resourceId, start, mins, title, extra], i) => ({ id: `${day}-${i}`, resourceId, start: `${day}T${start}`, end: `${day}T${at(start, mins)}`, title, status: 'scheduled', ...extra }));
const hours = (/** @type {{id: string}[]} */ resources, /** @type {string} */ day, /** @type {string} */ open, /** @type {string} */ close) => resources.map(r => ({ resourceId: r.id, start: `${day}T${open}`, end: `${day}T${close}` }));
const blocked = (/** @type {string} */ resourceId, /** @type {string} */ day, /** @type {string} */ from, /** @type {string} */ to, /** @type {string} */ label) => ({ resourceId, start: `${day}T${from}`, end: `${day}T${to}`, kind: 'blocked', label });

/** what each desk books: the first scene is the default */
export const DESKS = [
  {
    id: 'clinic', name: 'Clinic', demo: 'multi', one: 'clinic', added: 'New patient', locale: 'en-x-home-clinic', words: {},
    resources: [
      { id: 'a', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 2 } }, { id: 'b', name: 'Cardiology', slotMinutes: 30, color: '#A33A24' },
      { id: 'c', name: 'Physiotherapy', slotMinutes: 30, color: '#436B23' }, { id: 'd', name: 'X-ray', slotMinutes: 15, color: '#1D56B0' }
    ],
    hours: ['09:00', '16:00'],
    rows: [['a', '09:00', 15, 'Lina H.'], ['a', '09:00', 15, 'Omar S.'], ['a', '09:30', 30, 'Maya Chen'], ['a', '10:15', 15, 'Leo Martin'], ['a', '11:00', 30, 'Hana Ito'],
      ['b', '09:00', 60, 'Sami Odeh'], ['b', '10:30', 30, 'Ana Silva'], ['c', '09:30', 60, 'Yusuf Kaya'], ['c', '11:00', 30, 'Noor Aziz'],
      ['d', '09:15', 15, 'Karim Nassar'], ['d', '09:45', 15, 'Sara Lind'], ['d', '10:30', 30, 'Ravi Patel']],
    blocks: [['d', '10:00', '10:30', 'Service']]
  },
  {
    id: 'rooms', name: 'Meeting rooms', demo: 'rooms', one: 'meeting room', added: 'New meeting', locale: 'en-x-home-rooms',
    words: { patients: (/** @type {number} */ n) => `${n} meetings`, noHours: 'Room closed', home: 'Your room', reasons: { full: 'That room is taken then.', noHours: 'The room is closed then.' }, status: { scheduled: 'Booked' } },
    resources: [{ id: 'a', name: 'Atlas, 12 seats', slotMinutes: 30 }, { id: 'b', name: 'Nile, 6 seats', slotMinutes: 30, color: '#1D56B0' }, { id: 'c', name: 'Petra, 4 seats', slotMinutes: 30, color: '#A33A24' }, { id: 'd', name: 'Focus booth', slotMinutes: 30, color: '#436B23' }],
    hours: ['09:00', '19:00'],
    rows: [['a', '09:00', 60, 'Budget planning'], ['a', '11:00', 60, 'Customer call'], ['b', '09:30', 30, 'Weekly sync'], ['b', '10:30', 60, 'Design review'], ['c', '09:00', 30, 'Interview'], ['c', '10:00', 90, 'Onboarding'], ['d', '09:30', 90, 'Writing'], ['d', '11:30', 30, 'One to one']]
  },
  {
    id: 'salon', name: 'Hair salon', demo: 'salon', one: 'hair salon', added: 'Walk-in', locale: 'en-x-home-salon',
    words: { patients: (/** @type {number} */ n) => `${n} clients`, noHours: 'Day off', home: 'Your chair', reasons: { full: 'That stylist is busy then.', noHours: 'The stylist is off then.' }, status: { scheduled: 'Booked' } },
    resources: [{ id: 'a', name: 'Rana', slotMinutes: 15 }, { id: 'b', name: 'Tariq', slotMinutes: 15, color: '#436B23' }, { id: 'c', name: 'Mei', slotMinutes: 15, color: '#A33A24' }, { id: 'd', name: 'Jonas', slotMinutes: 15, color: '#1D56B0' }],
    hours: ['09:00', '18:00'],
    rows: [['a', '09:00', 45, 'Elif, cut'], ['a', '10:00', 60, 'Dana, colour'], ['b', '09:15', 30, 'Tom, beard trim'], ['b', '10:15', 45, 'Zaid, cut'], ['c', '09:30', 75, 'Mila, highlights'], ['c', '11:00', 30, 'Aya, blow-dry'], ['d', '09:00', 30, 'Ivan, cut'], ['d', '10:30', 45, 'Sara, cut']],
    blocks: [['d', '09:45', '10:15', 'Break']]
  },
  {
    id: 'courts', name: 'Sports courts', demo: 'courts', one: 'sports court', added: 'New booking', locale: 'en-x-home-courts',
    words: { patients: (/** @type {number} */ n) => `${n} bookings`, noHours: 'Court closed', home: 'Your court', reasons: { full: 'That court is taken then.', noHours: 'The court is closed then.' }, status: { scheduled: 'Booked' } },
    resources: [{ id: 'a', name: 'Tennis 1', slotMinutes: 60 }, { id: 'b', name: 'Tennis 2', slotMinutes: 60, color: '#436B23' }, { id: 'c', name: 'Padel, two groups', slotMinutes: 60, color: '#1D56B0', capacity: { perSlot: 2 } }, { id: 'd', name: 'Basketball', slotMinutes: 60, color: '#A33A24' }],
    hours: ['09:00', '22:00'],
    rows: [['a', '09:00', 60, 'Singles'], ['a', '11:00', 120, 'Club training'], ['b', '10:00', 60, 'Junior lesson'], ['b', '13:00', 60, 'Doubles'], ['c', '09:00', 60, 'Team A'], ['c', '09:00', 60, 'Team B'], ['c', '12:00', 60, 'Open play'], ['d', '10:00', 120, 'League match'], ['d', '14:00', 60, 'Juniors']],
    blocks: [['b', '11:00', '13:00', 'Resurfacing']]
  }
];

/**
 * the first screen: four resources side by side, one on a phone. Drag to move, stretch to book.
 * @param {any} M        the package
 * @param {HTMLElement} el
 * @param {any} desk     one of DESKS
 * @param {any} look     { theme, tokens }
 * @param {boolean} narrow
 */
export function desk(M, el, desk, look, narrow) {
  const day = comingDay();
  M.locales.register(desk.locale, { ref: '', ...desk.words });     // no record number; 0.10.0 shows its label even so (fixed after it), and the site may run on 0.10.0
  const cal = M.create(el, {
    ...look, resources: desk.resources, enableMultiMode: true, defaultSelection: () => desk.resources.map((/** @type {any} */ r) => r.id),
    locale: desk.locale, view: 'day', date: day, firstHour: 9, lastHour: Number(desk.hours[1].slice(0, 2)), toolbar: false, slotHeight: desk.id === 'courts' ? 56 : desk.id === 'rooms' ? 44 : 36,
    label: `${desk.name}: live example`, drag: { move: true, resize: true, create: true },
    timespans: [...hours(desk.resources, day, desk.hours[0], desk.hours[1]), ...(desk.blocks || []).map((/** @type {[string, string, string, string]} */ [r, a, b, l]) => blocked(r, day, a, b, l))],
    events: book(day, desk.rows)
  });
  if (!narrow) cal.setMode('multi');
  cal.on('createRequest', (/** @type {any} */ ctx) => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: desk.added, status: ctx.overbook ? 'overbook' : 'scheduled' }));
  return cal;
}

/** the times the capacity section asks about */
export const ASKED = ['09:00', '09:30', '11:00', '13:00'];

/** one clinic whose places per slot the visitor sets (@param {any} M @param {HTMLElement} el @param {any} look @param {number} perSlot) */
export function capacity(M, el, look, perSlot) {
  M.locales.register('en-x-home', { ref: '' });
  const day = comingDay();
  const cal = M.create(el, {
    ...look, locale: 'en-x-home', resources: [{ id: 'derm', name: 'Dermatology', slotMinutes: 30, capacity: { perSlot, overbookPerDay: 2, allowOverbook: true } }],
    view: 'day', date: day, firstHour: 9, lastHour: 15, toolbar: false, slotHeight: 46, label: 'Capacity: live example',
    timespans: [{ resourceId: 'derm', start: `${day}T09:00`, end: `${day}T13:00` }, blocked('derm', day, '11:00', '11:30', 'Staff meeting')],
    events: book(day, [['derm', '09:00', 30, 'Lina Haddad'], ['derm', '09:00', 30, 'Omar Saleh'], ['derm', '09:30', 30, 'Maya Chen'], ['derm', '10:30', 30, 'Sami Odeh'], ['derm', '12:00', 30, 'Ana Silva']])
  });
  cal.on('createRequest', (/** @type {any} */ ctx) => cal.events.add({ resourceId: 'derm', start: ctx.start, end: ctx.end, title: 'Walk-in', status: ctx.overbook ? 'overbook' : 'scheduled' }));
  return cal;
}

/**
 * what the rules say about each asked time, in words
 * @param {any} cal
 * @return {{ time: string, ok: boolean, says: string }[]}
 */
export function verdicts(cal) {
  const day = cal.getState().date.slice(0, 10);
  return ASKED.map(time => {
    const from = `${day}T${time}`;
    const v = cal.check('derm', from, `${day}T${at(time, 30)}`);
    const c = cal.capacity('derm', from);
    const says = v.ok ? (v.overbook ? 'Goes in as an overbook' : `${c.free} of ${c.perSlot} places free`)
      : v.reason === 'full' ? 'Refused, the slot is full' : v.reason === 'blocked' ? 'Refused, the time is blocked' : 'Refused, the overbook limit is reached';
    return { time, ok: v.ok, says };
  });
}

const PEOPLE = {
  ar: ['لينا حداد', 'عمر صالح', 'سامي عودة', 'نور عزيز', 'رانيا فارس', 'زيد أمين', 'هناء ناصر', 'كريم منصور'],
  en: ['Lina', 'Omar', 'Sami', 'Noor', 'Rania', 'Zaid', 'Hana', 'Karim']
};
const WEEK = [[0, '09:00', 30], [0, '10:30', 60], [1, '09:30', 60], [1, '11:30', 30], [2, '09:00', 60], [2, '10:30', 30], [3, '10:00', 30], [3, '11:00', 60], [4, '09:30', 30], [4, '10:30', 60], [0, '12:00', 30], [2, '12:00', 60]];
/** a work week of appointments, Sunday to Thursday, around the coming day */
function week(/** @type {'ar'|'en'} */ lang, /** @type {string[]} */ statuses) {
  const day = comingDay();
  const [y, m, d] = day.split('-').map(Number);
  const sunday = plus(day, -new Date(y, m - 1, d).getDay());
  const days = [0, 1, 2, 3, 4].map(n => plus(sunday, n));
  return {
    date: day, timespans: days.flatMap(x => hours([{ id: 'one' }], x, '09:00', '14:00')),
    events: WEEK.map(([n, start, mins], i) => ({ ...book(days[/** @type {number} */ (n)], [['one', start, mins, PEOPLE[lang][i % 8]]])[0], id: i + 1, status: statuses[i % statuses.length] }))
  };
}

/** a work week in Arabic or English (@param {any} M @param {HTMLElement} el @param {any} look @param {any} words @param {boolean} narrow) */
export function arabic(M, el, look, { lang, digits, hijri }, narrow) {
  const code = lang === 'ar' ? 'ar-jo' : 'en-gb';      // a region code: in 0.10.0 a private one (ar-x-…) writes Gregorian dates for Hijri ones
  M.locales.register(code, { ...M.locales.pack(lang), ref: '' });
  const cal = M.create(el, {
    ...look, locale: code, digits, hijri: hijri ? 'secondary' : false, ...week(lang, ['scheduled']), view: narrow ? 'day' : 'workweek',
    resources: [{ id: 'one', name: lang === 'ar' ? 'الجلدية' : 'Dermatology', slotMinutes: 30 }], firstHour: 9, lastHour: 14, slotHeight: 46, toolbar: !narrow,
    label: 'Arabic and English: live example'
  });
  return cal;
}

/** a work week that shows the appointment styles (@param {any} M @param {HTMLElement} el @param {any} look @param {string} capsuleTheme @param {boolean} narrow) */
export function themed(M, el, look, capsuleTheme, narrow) {
  M.locales.register('en-x-home', { ref: '' });
  const cal = M.create(el, {
    ...look, locale: 'en-x-home', capsuleTheme, ...week('en', ['scheduled', 'checkedin', 'scheduled', 'noshow']), view: narrow ? 'day' : 'workweek',
    resources: [{ id: 'one', name: 'Dermatology', slotMinutes: 30 }], firstHour: 9, lastHour: 14, slotHeight: 46, toolbar: false, label: 'Themes: live example'
  });
  return cal;
}
