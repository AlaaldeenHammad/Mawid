/**
 * Mawid scheduler: tests for the synthetic data generator (benchmark inputs must be stable and valid).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { generate, scenario, SCENARIOS, addDays, weekday, wall } from '../../fixtures/synthetic.js';

const minutes = w => { const [, t] = w.split('T'); const [h, m] = t.split(':').map(Number); return h * 60 + m; };

describe('synthetic data', () => {
  it('is deterministic for the same options', () => {
    expect(JSON.stringify(generate({ seed: 7, resources: 3, events: 120 }))).toBe(JSON.stringify(generate({ seed: 7, resources: 3, events: 120 })));
    expect(JSON.stringify(generate({ seed: 7 }))).not.toBe(JSON.stringify(generate({ seed: 8 })));
  });

  it('creates exactly the requested number of events for every scenario', () => {
    for (const [name, o] of Object.entries(SCENARIOS)) expect(scenario(name).events.length, name).toBe(o.events);
  });

  it('never fills a slot past its capacity (overbooks excepted)', () => {
    const d = generate({ seed: 3, resources: 4, days: 5, events: 700 });
    const byRes = Object.fromEntries(d.resources.map(r => [r.id, r]));
    const use = new Map();
    for (const e of d.events) {
      if (e.status === 'overbook') continue;
      const r = byRes[e.resourceId]; const day = e.start.slice(0, 10);
      for (let m = minutes(e.start); m < minutes(e.end); m += r.slotMinutes) { const k = `${r.id}|${day}|${m}`; use.set(k, (use.get(k) || 0) + 1); }
    }
    for (const [k, n] of use) {
      const [rid, , m] = k.split('|'); const r = byRes[rid]; const block = r.hours.find(h => +m >= h.start && +m < h.end);
      expect(block, k).toBeTruthy();
      expect(n, k).toBeLessThanOrEqual(r.capacity[block.type]);
    }
  });

  it('keeps events inside opening hours unless they are overbooks', () => {
    const d = scenario('multi-8x600'); const byRes = Object.fromEntries(d.resources.map(r => [r.id, r]));
    for (const e of d.events.filter(x => x.status !== 'overbook')) {
      const r = byRes[e.resourceId];
      expect(r.hours.some(h => minutes(e.start) >= h.start && minutes(e.end) <= h.end), `${e.id}`).toBe(true);
    }
  });

  it('only books working days', () => {
    const d = generate({ days: 7, events: 200 });
    for (const e of d.events) expect([0, 1, 2, 3, 4]).toContain(weekday(e.start.slice(0, 10)));
  });

  it('date helpers', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(weekday('2026-12-20')).toBe(0);
    expect(wall('2026-12-20', 545)).toBe('2026-12-20T09:05');
  });
});
