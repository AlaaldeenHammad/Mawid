/**
 * Mawid gallery: `sample`, the synthetic data every demo and the playground get.
 *
 * Deterministic (a seeded generator), around today, with made-up names only. It stands in for a
 * host's server so each demo stays short; nothing here is part of Mawid. In a demo, `sample` and
 * `container` (the element the demo draws into) are given; everything else is the public API.
 *
 * Kept free of imports: the playground inlines this file into its sandboxed preview.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
export const sample = (() => {
  const pad = n => String(n).padStart(2, '0');
  const dayOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)); };
  const time = mins => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
  /** a small seeded generator (mulberry32): the same data on every visit */
  const random = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const NAMES = ['Lina Haddad', 'Omar Saleh', 'Maya Chen', 'Sami Odeh', 'Ana Silva', 'Yusuf Kaya', 'Noor Aziz', 'Leo Martin', 'Hana Ito', 'Karim Nassar',
    'Sara Lind', 'Ravi Patel', 'Dana Khoury', 'Tom Becker', 'Aya Mansour', 'Ivan Petrov', 'Rania Fares', 'Elif Demir', 'Zaid Amin', 'Mila Novak'];
  const today = dayOf(new Date());

  /**
   * days starting at `from`
   * @param {string} from  'YYYY-MM-DD'
   * @param {number} n
   */
  const days = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));

  /**
   * opening hours for each resource and day
   * @param {{ resources: { id: any }[], from?: string, days?: number, open?: number, close?: number, extra?: (r: any, day: string) => any[] }} o
   */
  function hours({ resources, from = addDays(today, -7), days: n = 21, open = 8, close = 16, extra }) {
    const out = [];
    for (const day of days(from, n)) for (const r of resources) {
      out.push({ resourceId: r.id, start: `${day}T${pad(open)}:00`, end: `${day}T${pad(close)}:00` });
      if (extra) out.push(...extra(r, day));
    }
    return out;
  }

  /**
   * appointments that fill about `fill` of the slots
   * @param {{ resources: { id: any, slotMinutes?: number }[], from?: string, days?: number, open?: number, close?: number, fill?: number, seed?: number, titles?: string[], statuses?: string[] }} o
   */
  function events({ resources, from = addDays(today, -7), days: n = 21, open = 8, close = 16, fill = 0.45, seed = 7, titles = NAMES, statuses = ['scheduled'] }) {
    const rnd = random(seed);
    const out = [];
    let id = 1;
    for (const day of days(from, n)) for (const r of resources) {
      const step = r.slotMinutes || 15;
      for (let m = open * 60; m + step <= close * 60; m += step) {
        if (rnd() > fill) continue;
        const len = rnd() < 0.2 ? step * 2 : step;
        if (m + len > close * 60) continue;
        out.push({ id: id++, resourceId: r.id, start: `${day}T${time(m)}`, end: `${day}T${time(m + len)}`,
          title: titles[Math.floor(rnd() * titles.length)], status: statuses[Math.floor(rnd() * statuses.length)], ref: String(400100 + id) });
        if (len > step) m += step;
      }
    }
    return out;
  }

  /**
   * a provider on a fake network: delays, and failures when asked for
   * @param {{ events: any[], timespans?: any[], latency?: [number, number], failLoads?: number, refuse?: (change: any) => string|null }} o
   *   failLoads: every n-th load fails (0 = never); refuse: a message to refuse a save with, or null
   */
  function provider({ events: rows, timespans = [], latency = [300, 900], failLoads = 0, refuse }) {
    let loads = 0, nextId = 100000;
    const wait = signal => new Promise((resolve, reject) => {
      const t = setTimeout(resolve, latency[0] + Math.random() * (latency[1] - latency[0]));
      signal && signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); });
    });
    const inRange = (r, q) => q.resourceIds.map(String).includes(String(r.resourceId)) && r.start < q.to && r.end > q.from;
    return {
      async events(q) {
        await wait(q.signal);
        if (failLoads && ++loads % failLoads === 0) throw new Error('The server did not answer (a simulated failure)');
        return rows.filter(r => inRange(r, q));
      },
      async timespans(q) { await wait(q.signal); return timespans.filter(r => inRange(r, q)); },
      async save(change) {
        await wait();
        const message = refuse && refuse(change);
        if (message) throw Object.assign(new Error('refused'), { userMessage: message });
        const saved = { ...change.event, id: String(change.event.id).startsWith('mw-tmp') ? nextId++ : change.event.id };
        const i = rows.findIndex(r => r.id === change.event.id);
        if (i >= 0) rows[i] = saved; else rows.push(saved);
        return saved;
      },
      async remove(event) { await wait(); const i = rows.findIndex(r => r.id === event.id); if (i >= 0) rows.splice(i, 1); return true; }
    };
  }

  return { today, addDays, days, hours, events, provider, names: NAMES };
})();
