// @vitest-environment happy-dom
/**
 * R5: debug mode (`dev: true | 'trace'`) and the setup warnings (E_SETUP).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { create, createEngine, CODES } from '../../src/index.js';

const RES = [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }];
const DAY = '2026-12-14';
const mount = (/** @type {any} */ o = {}) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  return { host, cal: create(host, { date: DAY, view: 'day', resources: RES, ...o }) };
};
const warnings = (/** @type {any} */ cal) => { const out = /** @type {any[]} */ ([]); cal.on('warning', (/** @type {any} */ w) => out.push(w)); return out; };
const flushMicro = () => new Promise(r => setTimeout(r, 0));

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('E_SETUP', () => {
  it('is an exported code', () => expect(CODES.E_SETUP).toBe('E_SETUP'));

  it('a second calendar in an element that still holds one is reported, with or without dev', async () => {
    const { host, cal } = mount();
    const second = create(host, { resources: RES });
    const seen = warnings(second);
    await flushMicro();
    expect(seen.map(w => w.code)).toEqual(['E_SETUP']);
    expect(seen[0].message).toMatch(/already holds a calendar/);
    second.destroy(); cal.destroy();
  });

  it('a calendar created after destroy() is not reported', async () => {
    const { host, cal } = mount();
    cal.destroy();
    const next = create(host, { resources: RES });
    const seen = warnings(next);
    await flushMicro();
    expect(seen).toEqual([]);
    next.destroy();
  });

  it('appointments for resources the load did not ask for are reported, not silently dropped', async () => {
    const provider = { events: async () => [
      { id: 'a', resourceId: 1, start: `${DAY}T09:00`, end: `${DAY}T09:15` },
      { id: 'b', resource: 1, start: `${DAY}T10:00`, end: `${DAY}T10:15` },          // misnamed field
      { id: 'c', resource_id: '1', start: `${DAY}T11:00`, end: `${DAY}T11:15` }      // snake_case, a string id: fine
    ] };
    const engine = createEngine({ date: DAY, view: 'day', resources: RES, provider });
    const seen = warnings(engine);
    await engine.ready();
    expect(engine.events.query().map(e => e.id).sort()).toEqual(['a', 'c']);
    expect(seen.map(w => w.code)).toEqual(['E_SETUP']);
    expect(seen[0].message).toMatch(/returned 1 appointment for resources it was not asked for \(resourceId null; asked: 1\)/);
    expect(seen[0].stray.map((/** @type {any} */ e) => e.id)).toEqual(['b']);
    engine.destroy();
  });

  it('a correct provider gives no warning', async () => {
    const provider = { events: async (/** @type {any} */ q) => q.resourceIds.map((/** @type {any} */ r) => ({ id: 'e' + r, resourceId: r, start: `${DAY}T09:00`, end: `${DAY}T09:15` })) };
    const engine = createEngine({ date: DAY, view: 'day', resources: RES, provider });
    const seen = warnings(engine);
    await engine.ready();
    expect(seen).toEqual([]);
    engine.destroy();
  });
});

describe('dev: true', () => {
  it('writes warnings to the console with their code', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const engine = createEngine({ dev: true, colour: 'x' });
    expect(spy).toHaveBeenCalledWith(expect.stringMatching(/^\[mawid\] E_CONFIG_UNKNOWN: /));
    engine.destroy();
  });

  it('without dev the console stays quiet', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    createEngine({ colour: 'x' }).destroy();
    expect(spy).not.toHaveBeenCalled();
  });

  it('one second after create(): missing CSS is reported (happy-dom has no stylesheet)', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { cal } = mount({ dev: true });
    const seen = warnings(cal);
    vi.advanceTimersByTime(999);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(seen.map(w => w.code)).toEqual(['E_SETUP']);
    expect(seen[0].message).toMatch(/CSS is not loaded/);
    cal.destroy();
  });

  it('with the CSS present, a container without height is reported', () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const style = document.createElement('style');
    style.textContent = '.mawid { --mw-paper: #fff; }';
    document.head.appendChild(style);
    const { cal } = mount({ dev: true });
    const seen = warnings(cal);
    vi.advanceTimersByTime(1000);
    expect(seen.map(w => w.message)).toEqual([expect.stringMatching(/no height/)]);
    cal.destroy();
    style.remove();
  });

  it('a calendar destroyed within the second is not checked', () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { cal } = mount({ dev: true });
    cal.destroy();
    vi.advanceTimersByTime(2000);
    expect(spy).not.toHaveBeenCalled();
  });

  it('the layout checks need dev', () => {
    vi.useFakeTimers();
    const { cal } = mount();
    const seen = warnings(cal);
    vi.advanceTimersByTime(2000);
    expect(seen).toEqual([]);
    cal.destroy();
  });

  it('adds mawid:load and mawid:paint measures', async () => {
    performance.clearMeasures();
    const provider = { events: async () => [] };
    const { cal } = mount({ dev: true, provider });
    await cal.ready();
    cal.flush();
    const names = performance.getEntriesByType('measure').map(m => m.name);
    expect(names).toContain('mawid:load');
    expect(names).toContain('mawid:paint');
    cal.destroy();
  });

  it('without dev there are no measures', async () => {
    performance.clearMeasures();
    const { cal } = mount({ provider: { events: async () => [] } });
    await cal.ready();
    cal.flush();
    expect(performance.getEntriesByType('measure').filter(m => m.name.startsWith('mawid:'))).toEqual([]);
    cal.destroy();
  });
});

describe("dev: 'trace'", () => {
  it('is a valid value; anything else is refused as before', () => {
    const ok = createEngine({ dev: 'trace' });
    expect(ok.get('dev')).toBe('trace');
    ok.destroy();
    const bad = createEngine({ dev: 'loud' });
    expect(bad.get('dev')).toBe(false);
    bad.destroy();
  });

  it('logs notifications and before-events in order, and names the handler that vetoed', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const engine = createEngine({ dev: 'trace', date: DAY, resources: RES });
    engine.on('beforeDateChange', () => true);
    engine.on('beforeDateChange', function onlyThisWeek() { return false; });
    expect(await engine.next()).toBe(false);
    engine.off('beforeDateChange');
    await engine.next();
    const lines = debug.mock.calls.map(c => c[0]);
    expect(lines).toContain('[mawid] beforeDateChange?');
    expect(lines).toContain('[mawid] beforeDateChange: vetoed by handler 2 of 2 (onlyThisWeek)');
    expect(lines).toContain('[mawid] dateChange');
    expect(lines.indexOf('[mawid] beforeDateChange: vetoed by handler 2 of 2 (onlyThisWeek)')).toBeLessThan(lines.indexOf('[mawid] dateChange'));
    engine.destroy();
  });

  it('a handler that throws is named as the veto too', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const engine = createEngine({ dev: 'trace', date: DAY, resources: RES });
    engine.on('beforeViewChange', () => { throw new Error('boom'); });
    expect(await engine.setView('week')).toBe(false);
    expect(debug.mock.calls.map(c => c[0])).toContain('[mawid] beforeViewChange: vetoed by handler 1 of 1');
    engine.destroy();
  });

  it('dev: true does not trace', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const engine = createEngine({ dev: true, date: DAY, resources: RES });
    await engine.next();
    expect(debug).not.toHaveBeenCalled();
    engine.destroy();
  });
});
