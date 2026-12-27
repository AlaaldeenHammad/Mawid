/**
 * Mawid framework examples: a pretend clinic server, shared by the React, Vue and Angular
 * examples (each imports it from here). Synthetic data only.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

/** two clinics; a real app gets these from its server */
export const resources = [
  { id: 'derm', name: 'Dermatology', slotMinutes: 15 },
  { id: 'ent', name: 'Ear, nose and throat', slotMinutes: 20 }
];

const NAMES = ['Lina Haddad', 'Omar Saleh', 'Rania Masri', 'Sami Odeh', 'Hala Nasser', 'Ziad Khatib', 'Noor Shami', 'Faris Qasem'];
const pad = n => String(n).padStart(2, '0');
const at = (day, minutes) => `${day}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const wait = (ms, signal) => new Promise((done, fail) => {
  const t = setTimeout(done, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); fail(new DOMException('Aborted', 'AbortError')); }, { once: true });
});
/** the days in [from, to) as 'YYYY-MM-DD' */
function daysIn(from, to) {
  const out = [];
  for (let d = new Date(from.slice(0, 10) + 'T00:00Z'); d.toISOString().slice(0, 16) < to; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** the server's appointments, made up the first time a day is asked for (the same every time) */
const db = new Map();
const seen = new Set();
let nextId = 1;
function fill(rid, day) {
  const key = rid + '|' + day;
  if (seen.has(key)) return;
  seen.add(key);
  const r = resources.find(x => x.id === rid);
  const seed = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = 0, m = 8 * 60; m < 15 * 60; i++, m += r.slotMinutes) {
    if ((seed >> (i % 24)) & 1 && i % 3 !== 2) {
      const id = nextId++;
      db.set(id, { id, resourceId: rid, start: at(day, m), end: at(day, m + r.slotMinutes), title: NAMES[(seed + i) % NAMES.length], status: i % 5 === 0 ? 'checkedin' : 'scheduled' });
    }
  }
}

/** the provider Mawid calls: load, save, remove (docs/guide/providers.md) */
export const provider = {
  async events({ resourceIds, from, to, signal }) {
    await wait(60, signal);
    for (const rid of resourceIds) for (const day of daysIn(from, to)) fill(rid, day);
    const ids = new Set(resourceIds.map(String));
    return [...db.values()].filter(e => ids.has(String(e.resourceId)) && e.start < to && e.end > from);
  },
  async timespans({ resourceIds, from, to, signal }) {
    await wait(60, signal);
    return resourceIds.flatMap(rid => daysIn(from, to).map(day => ({ resourceId: rid, start: day + 'T08:00', end: day + 'T15:00' })));
  },
  async save(change) {
    await wait(80);
    const saved = { ...change.event, id: change.type === 'create' ? nextId++ : change.event.id };
    db.set(saved.id, saved);
    return saved;
  },
  async remove(event) { await wait(80); db.delete(event.id); return true; }
};
