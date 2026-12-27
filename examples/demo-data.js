/**
 * Mawid examples: synthetic demo data around today (no real patients; fixtures/synthetic.js).
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { generate, addDays } from '../fixtures/synthetic.js';
import { createFakeProvider, fromSynthetic } from '../fixtures/fake-provider.js';

const LABELS = {
  en: { new: 'New patient', follow: 'Follow-up', proc: 'Procedure' },
  ar: { new: 'مريض جديد', follow: 'مراجعة', proc: 'إجراء' }
};
const pad = n => String(n).padStart(2, '0');

/** Sunday of this week, as 'YYYY-MM-DD' (local) */
export function thisWeek() {
  const d = new Date(); d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * **A DEMO DATASET AND PROVIDER**
 * @param {{ seed?: number, resources?: number, events?: number, days?: number, latency?: number, lang?: 'en'|'ar', slotMinutes?: number }} [o]
 * @return {{ resources: any[], provider: any, server: any, start: string }}
 * @author Alaaldeen Hammad
 */
export function demo(o = {}) {
  const start = addDays(thisWeek(), -7);
  const ds = generate({ seed: o.seed ?? 7, resources: o.resources ?? 1, groups: 3, start, days: o.days ?? 21, events: o.events ?? 600, slotMinutes: o.slotMinutes ?? null });
  const data = fromSynthetic(ds);
  const labels = LABELS[o.lang || 'en'];
  data.timespans.forEach(t => { t.label = labels[t.type] || t.type; });
  // a lunch break on the first resource, to show blocked time
  ds.meta.days.forEach(day => data.timespans.push({ resourceId: 'R1', start: `${day}T13:00`, end: `${day}T13:30`, kind: 'blocked', label: 'Break' }));
  const fake = createFakeProvider({ events: data.events, timespans: data.timespans, latency: o.latency ?? 120, withTimespans: true });
  return { resources: data.resources, provider: fake.provider, server: fake.server, start };
}
