/**
 * Mawid scheduler: synthetic scheduling data for tests and benchmarks
 *
 * Deterministic: the same options always give the same data, so a benchmark run
 * on the legacy scheduler and a run on Mawid see identical inputs.
 * All names and numbers are made up. Never put real patient data in fixtures.
 *
 * Neutral format (what any engine adapter converts from):
 *   groups     [{ id, name }]
 *   resources  [{ id, groupId, name, slotMinutes, hours:[{start,end,type}], workDays, capacity:{type:n}, overbookLimit, color }]
 *   events     [{ id, resourceId, start:'YYYY-MM-DDTHH:mm', end, title, status, data:{ ref, note } }]
 *   timespans  [{ resourceId, start, end, type, color:{r,g,b} }]   one per opening block
 *
 * @module mawid/fixtures/synthetic
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

/**
 * **SEEDED RANDOM NUMBERS**
 * @description Small, fast PRNG (mulberry32). Returns a function giving numbers in [0, 1).
 * @param {number} seed
 * @return {() => number}
 * @author Alaaldeen Hammad
 */
export function rng(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const ACCESS_TYPES = {
  new: { color: { r: 46, g: 134, b: 171 }, capacity: 3 },
  follow: { color: { r: 110, g: 160, b: 64 }, capacity: 2 },
  proc: { color: { r: 196, g: 140, b: 40 }, capacity: 1 }
};
const HOURS = [
  [{ start: 480, end: 720, type: 'new' }, { start: 720, end: 900, type: 'follow' }, { start: 900, end: 960, type: 'proc' }],
  [{ start: 480, end: 720, type: 'new' }, { start: 720, end: 900, type: 'follow' }],
  [{ start: 540, end: 780, type: 'new' }, { start: 780, end: 900, type: 'proc' }],
  [{ start: 600, end: 960, type: 'new' }]
];
const STEPS = [10, 15, 15, 20, 30];
const FIRST = ['Ahmad', 'Lina', 'Omar', 'Rania', 'Yousef', 'Hala', 'Khaled', 'Noor', 'Sami', 'Dana', 'Faris', 'Maha', 'Tareq', 'Salma', 'Ziad', 'Reem'];
const LAST = ['Khatib', 'Haddad', 'Nasser', 'Saleh', 'Odeh', 'Masri', 'Zoubi', 'Abbadi', 'Tarawneh', 'Qasem', 'Momani', 'Shami'];
const NOTES = ['', '', '', 'Bring previous results', 'Needs interpreter', 'Wheelchair access'];

const pad = n => String(n).padStart(2, '0');

/**
 * **ADD DAYS TO A YYYY-MM-DD DATE**
 * @param {string} ymd
 * @param {number} n
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
/** Day of week (0 = Sunday) of a YYYY-MM-DD date. */
export function weekday(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
/** Wall-clock string 'YYYY-MM-DDTHH:mm' from a date and minutes after midnight. */
export const wall = (ymd, min) => `${ymd}T${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/**
 * **GENERATE A DATASET**
 * @description Builds resources in groups, their opening blocks, and exactly `events`
 *   appointments spread over the resource-days. Slots fill up to their capacity; some
 *   appointments span 2–3 slots. If the opening hours can't hold them all, the rest
 *   become overbooks after closing time (as the clinic workflow allows).
 *
 * @param {Object} [o]
 * @param {number} [o.seed=1]
 * @param {number} [o.resources=1]      number of resources (clinics)
 * @param {number} [o.groups=8]         number of groups they are spread over
 * @param {string} [o.start='2026-12-20'] first day (a Sunday)
 * @param {number} [o.days=5]           days from `start`
 * @param {number} [o.events=300]       total appointments to create
 * @param {number|null} [o.slotMinutes=null] force one slot length (null = varied per resource)
 * @param {number[]} [o.workDays=[0,1,2,3,4]]
 * @return {{groups:Object[], resources:Object[], events:Object[], timespans:Object[], meta:Object}}
 * @author Alaaldeen Hammad
 */
export function generate(o = {}) {
  const opt = Object.assign({ seed: 1, resources: 1, groups: 8, start: '2026-12-20', days: 5, events: 300, slotMinutes: null, workDays: [0, 1, 2, 3, 4] }, o);
  const r = rng(opt.seed);
  const pick = a => a[Math.floor(r() * a.length)];
  const nGroups = Math.max(1, Math.min(opt.groups, opt.resources));
  const groups = Array.from({ length: nGroups }, (_, i) => ({ id: `G${i + 1}`, name: `Group ${i + 1}` }));
  const resources = Array.from({ length: opt.resources }, (_, i) => ({
    id: `R${i + 1}`, groupId: groups[i % nGroups].id, name: `Resource ${String(i + 1).padStart(4, '0')}`,
    slotMinutes: opt.slotMinutes || STEPS[i % STEPS.length], hours: HOURS[i % HOURS.length], workDays: opt.workDays.slice(),
    capacity: Object.fromEntries(Object.entries(ACCESS_TYPES).map(([k, v]) => [k, v.capacity])),
    overbookLimit: i % 3, color: `hsl(${(i * 47) % 360} 45% 45%)`
  }));
  const days = Array.from({ length: opt.days }, (_, i) => addDays(opt.start, i));

  // every slot that can take an appointment, with its free places
  const timespans = [], slots = [];
  for (const res of resources) for (const day of days) {
    if (!res.workDays.includes(weekday(day))) continue;
    for (const b of res.hours) {
      timespans.push({ resourceId: res.id, start: wall(day, b.start), end: wall(day, b.end), type: b.type, color: ACCESS_TYPES[b.type].color });
      for (let m = b.start; m < b.end; m += res.slotMinutes) slots.push({ res, day, m, end: b.end, type: b.type, used: 0, cap: res.capacity[b.type] });
    }
  }
  const index = new Map(slots.map(s => [`${s.res.id}|${s.day}|${s.m}`, s]));

  // fill in random order, one place per pass, until the total is reached
  const order = slots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const events = []; let id = 1;
  const person = () => `${pick(FIRST)} ${pick(LAST)}`;
  const statusOf = () => { const x = r(); return x < .70 ? 'scheduled' : x < .80 ? 'checkedin' : x < .84 ? 'noshow' : x < .90 ? 'walkin' : x < .95 ? 'referral' : 'scheduled'; };
  let progress = true;
  while (events.length < opt.events && progress) {
    progress = false;
    for (const i of order) {
      if (events.length >= opt.events) break;
      const s = slots[i]; if (s.used >= s.cap) continue;
      // 15% of appointments span 2 or 3 slots when the next slots have room
      let len = r() < .15 ? (r() < .6 ? 2 : 3) : 1;
      while (len > 1) {
        const ok = Array.from({ length: len - 1 }, (_, k) => index.get(`${s.res.id}|${s.day}|${s.m + (k + 1) * s.res.slotMinutes}`))
          .every(n => n && n.m < s.end && n.used < n.cap);
        if (ok) break; len--;
      }
      for (let k = 0; k < len; k++) index.get(`${s.res.id}|${s.day}|${s.m + k * s.res.slotMinutes}`).used++;
      events.push({ id: id++, resourceId: s.res.id, start: wall(s.day, s.m), end: wall(s.day, s.m + len * s.res.slotMinutes),
        title: person(), status: statusOf(), data: { ref: String(100000 + Math.floor(r() * 899999)), note: pick(NOTES), type: s.type } });
      progress = true;
    }
  }
  // no room left: overbooks after closing time, spread over resource-days
  const rds = []; for (const res of resources) for (const day of days) if (res.workDays.includes(weekday(day))) rds.push([res, day]);
  for (let k = 0; events.length < opt.events && rds.length; k++) {
    const [res, day] = rds[k % rds.length]; const close = Math.max(...res.hours.map(h => h.end)); const m = close + Math.floor(k / rds.length) * res.slotMinutes;
    events.push({ id: id++, resourceId: res.id, start: wall(day, m), end: wall(day, m + res.slotMinutes), title: person(), status: 'overbook', data: { ref: String(100000 + Math.floor(r() * 899999)), note: '', type: 'overbook' } });
  }
  return { groups, resources, events, timespans, meta: { seed: opt.seed, days, counts: { resources: resources.length, events: events.length, timespans: timespans.length, slots: slots.length } } };
}

/**
 * Datasets used by the benchmarks. Same names in every harness.
 */
export const SCENARIOS = {
  'workweek-1x300': { resources: 1, days: 5, events: 300, slotMinutes: 15 },
  'multi-8x600': { resources: 8, days: 1, events: 600 },
  'picker-2000': { resources: 2000, groups: 40, days: 1, events: 0 },
  'nextweek-1x300': { resources: 1, days: 5, events: 300, slotMinutes: 15, start: '2026-12-27', seed: 2 }
};

/**
 * **DATASET FOR A NAMED SCENARIO**
 * @param {keyof typeof SCENARIOS} name
 * @return {ReturnType<typeof generate>}
 * @author Alaaldeen Hammad
 */
export function scenario(name) {
  if (!SCENARIOS[name]) throw new Error(`Unknown scenario: ${name}`);
  return generate(SCENARIOS[name]);
}
