// @vitest-environment happy-dom
/**
 * The example plugin examples/plugins/remember-view.js (docs/guide/plugins.md): restores view,
 * mode, clinic and selection; keeps the date only on request; ignores stale or broken state;
 * stops saving after destroy(); does nothing without storage.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, afterEach } from 'vitest';
import { create } from '../../src/index.js';
import { rememberView } from '../../examples/plugins/remember-view.js';

/** an in-memory Storage */
function memory() {
  /** @type {Map<string, string>} */
  const m = new Map();
  return { getItem: (/** @type {string} */ k) => (m.has(k) ? /** @type {string} */ (m.get(k)) : null), setItem: (/** @type {string} */ k, /** @type {string} */ v) => { m.set(k, String(v)); }, m };
}
const RES = [{ id: 'R1', name: 'One' }, { id: 'R2', name: 'Two' }, { id: 'R3', name: 'Three' }];
/** @type {any[]} */ let live = [];
function make(/** @type {any} */ extra = {}) {
  document.body.innerHTML = '<div id="cal" style="height:600px"></div>';
  const cal = create('#cal', { date: '2026-12-20', view: 'workweek', resources: RES, events: [], enableMultiMode: true, ...extra });
  live.push(cal);
  return cal;
}
afterEach(() => { live.forEach(c => c.destroy()); live = []; document.body.innerHTML = ''; });

describe('remember-view example plugin', () => {
  it('saves what the user changes and restores it on the next visit', async () => {
    const storage = memory();
    const a = make();
    a.use(rememberView, { storage, key: 'k' });
    await a.setView('day');
    a.resources.setActive('R2');
    a.setMode('multi');
    a.resources.select(['R1', 'R3']);
    await a.setDate('2026-12-24');
    const before = a.getState();
    a.destroy();

    const b = make();
    b.use(rememberView, { storage, key: 'k' });
    const st = b.getState();
    expect([st.view, st.mode, st.active, st.selection]).toEqual(['day', 'multi', 'R2', before.selection]);
    expect(st.selection).toEqual(expect.arrayContaining(['R1', 'R3']));
    expect(st.date).toBe('2026-12-20');                        // the date is not restored by default
  });

  it('keepDate restores the date too', async () => {
    const storage = memory();
    const a = make();
    a.use(rememberView, { storage, keepDate: true });
    await a.setDate('2026-12-24');
    a.destroy();
    const b = make();
    b.use(rememberView, { storage, keepDate: true });
    expect(b.getState().date).toBe('2026-12-24');
  });

  it('skips values that are no longer valid, and broken JSON', () => {
    const storage = memory();
    storage.setItem('mawid.view', JSON.stringify({ view: 'month', mode: 'multi', active: 'GONE', selection: ['GONE'] }));
    const a = make({ enableMultiMode: false });
    a.use(rememberView, { storage });
    expect([a.getState().view, a.getState().mode, a.getState().active]).toEqual(['workweek', 'single', 'R1']);
    a.destroy();
    storage.setItem('mawid.view', '{not json');
    const b = make();
    expect(() => b.use(rememberView, { storage })).not.toThrow();
    expect(b.getState().view).toBe('workweek');
  });

  it('stops saving after destroy(), and works without storage', async () => {
    const storage = memory();
    const a = make();
    a.use(rememberView, { storage });
    await a.setView('week');
    const saved = storage.getItem('mawid.view');
    a.destroy();
    expect(storage.getItem('mawid.view')).toBe(saved);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const b = make();
    expect(() => b.use(rememberView, { storage: blocked })).not.toThrow();
    await expect(b.setView('day')).resolves.toBe(true);
  });
});
