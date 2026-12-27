/**
 * Mawid scheduler: tests for core/events (bus), core/config and core/modes
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, vi } from 'vitest';
import { createBus } from '../../src/core/events.js';
import { createConfig, SCHEMA, ALIASES } from '../../src/core/config.js';
import { rulesFor } from '../../src/core/layout.js';
import { createController, normalizeConfig, axisUnit, toBool, MULTI, SINGLE } from '../../src/core/modes.js';
import { MawidError, isAbort } from '../../src/core/errors.js';

describe('bus', () => {
  it('on / once / off / emit, unsubscribe function', () => {
    const b = createBus(); const seen = [];
    const off = b.on('x', v => seen.push('a' + v));
    b.once('x', v => seen.push('once' + v));
    b.emit('x', 1); b.emit('x', 2);
    off(); b.emit('x', 3);
    expect(seen).toEqual(['a1', 'once1', 'a2']);
    expect(b.has('x')).toBe(false);
    b.off('nothing', () => {}); b.off('x', () => {});
    b.on('y', () => {}); b.off('y'); expect(b.has('y')).toBe(false);
    expect(() => b.on('z', 'no')).toThrow(TypeError);
  });
  it('a throwing or rejecting handler is isolated and reported', async () => {
    const onError = vi.fn(); const b = createBus({ onError }); const ok = vi.fn();
    b.on('x', () => { throw new Error('boom'); });
    b.on('x', () => Promise.reject(new Error('later')));
    b.on('x', ok);
    b.emit('x');
    await Promise.resolve();
    expect(ok).toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(2);
    expect(onError.mock.calls[0][1]).toBe('x');
  });
  it('subscribing during emit does not affect the current emit', () => {
    const b = createBus(); const seen = [];
    b.on('x', () => { seen.push(1); b.on('x', () => seen.push(2)); });
    b.emit('x'); expect(seen).toEqual([1]);
    b.emit('x'); expect(seen).toEqual([1, 1, 2]);
  });
  it('ask: no handlers allow; false, async false, rejection or throw veto; first veto stops', async () => {
    const onError = vi.fn(); const b = createBus({ onError });
    expect(await b.ask('none')).toBe(true);
    const later = vi.fn();
    b.on('a', () => true); b.on('a', async () => false); b.on('a', later);
    expect(await b.ask('a')).toBe(false);
    expect(later).not.toHaveBeenCalled();
    b.on('b', () => Promise.reject(new Error('no')));
    expect(await b.ask('b')).toBe(false);
    b.on('c', () => { throw new Error('bug'); });
    expect(await b.ask('c')).toBe(false);
    expect(onError).toHaveBeenCalledTimes(2);
    b.on('d', () => undefined); b.on('d', async () => 'yes');
    expect(await b.ask('d', 1, 2)).toBe(true);
    b.clear(); expect(b.has('a')).toBe(false);
  });
});

describe('config', () => {
  it('camelCase names, with the snake_case names accepted as aliases by create(), set() and get()', () => {
    const warn = vi.fn();
    const c = createConfig({ firstHour: 7, slot_height: 30, menuOnClick: false }, { warn });
    expect([c.get('firstHour'), c.get('first_hour'), c.get('slotHeight'), c.get('slot_height'), c.get('menu_on_click')]).toEqual([7, 7, 30, 30, false]);
    expect(c.set({ last_hour: 20, timeStep: 20 }).changed.sort()).toEqual(['lastHour', 'timeStep']);   // always the camelCase name
    expect(c.all()).toMatchObject({ lastHour: 20, timeStep: 20, slotHeight: 30 });
    expect(Object.keys(c.all()).some(k => k.includes('_'))).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    // both spellings in one object: the camelCase one wins, whatever the order
    expect(createConfig({ slotHeight: 40, slot_height: 50 }).get('slotHeight')).toBe(40);
    expect(createConfig({ slot_height: 50, slotHeight: 40 }).get('slotHeight')).toBe(40);
    expect(c.set({ week_start: 1, weekStart: 6 }).changed).toEqual(['weekStart']);
    expect(c.get('weekStart')).toBe(6);
  });
  it('every alias names a schema option and every snake_case schema name is gone', () => {
    for (const [alias, name] of Object.entries(ALIASES)) { expect(SCHEMA[name], alias).toBeDefined(); expect(SCHEMA[alias], alias).toBeUndefined(); }
    expect(Object.keys(SCHEMA).filter(k => k.includes('_'))).toEqual([]);
    expect(Object.keys(ALIASES)).toHaveLength(17);
  });
  it('layout.rulesFor takes timeStep and capacityMode, and the old names', () => {
    expect(rulesFor(null, { timeStep: 20, capacityMode: 'hint' })).toMatchObject({ step: 20, hint: true });
    expect(rulesFor(null, { time_step: 30, capacity_mode: 'hint' })).toMatchObject({ step: 30, hint: true });
  });
  it('defaults, coercion from strings, unknown keys warn once', () => {
    const warn = vi.fn();
    const c = createConfig({ view: 'week', time_step: '30', enable_multi_mode: 'yes', foo: 1, bar: 2 }, { warn });
    expect(c.get('view')).toBe('week');
    expect(c.get('time_step')).toBe(30);
    expect(c.get('enable_multi_mode')).toBe(true);
    expect(c.get('max_columns')).toBe(8);
    expect(warn.mock.calls.filter(([code]) => code === 'E_CONFIG_UNKNOWN')).toHaveLength(2);
    c.set({ foo: 3 }); expect(warn.mock.calls.filter(([, m]) => /"foo"/.test(m))).toHaveLength(1);
    expect(c.all()).toMatchObject({ view: 'week', locale: 'en' });
  });
  it('invalid values keep the previous value and warn', () => {
    const warn = vi.fn();
    const c = createConfig({ time_step: 3, view: 'month', work_days: [9], max_columns: 1.5, can: 'x' }, { warn });
    expect(c.get('time_step')).toBe(15);
    expect(c.get('view')).toBe('workweek');
    expect(c.get('work_days')).toEqual([0, 1, 2, 3, 4]);
    expect(c.get('can')).toBe(null);
    expect(warn.mock.calls.every(([code]) => code === 'E_CONFIG_INVALID')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(5);
  });
  it('first_hour must be before last_hour', () => {
    const warn = vi.fn();
    const c = createConfig({ first_hour: 18, last_hour: 8 }, { warn });
    expect([c.get('first_hour'), c.get('last_hour')]).toEqual([0, 24]);
    c.set({ first_hour: 7, last_hour: 17 });
    expect(c.set({ first_hour: 20 }).changed).toEqual([]);
    expect(c.get('first_hour')).toBe(7);
  });
  it('set() reports changed keys and their effects; unchanged values are not changes', () => {
    const c = createConfig({});
    expect(c.set({ view: 'workweek' }).changed).toEqual([]);
    const r = c.set({ view: 'day', capsule_theme: 'patient-coin', work_days: [6, 0, 1, 1], drag: { resize: 'true' } });
    expect(r.changed.sort()).toEqual(['capsuleTheme', 'drag', 'view', 'workDays']);
    expect([...r.effects].sort()).toEqual(['none', 'range', 'render']);
    expect(c.get('work_days')).toEqual([0, 1, 6]);
    expect(c.get('drag')).toEqual({ move: true, resize: true, create: true });
    expect(c.set({ drag: { move: true, resize: true, create: true } }).changed).toEqual([]);
    expect(c.set({ work_days: [0, 1, 6] }).changed).toEqual([]);
  });
  it('init-only options are refused at runtime with a pointer', () => {
    const warn = vi.fn();
    const c = createConfig({ provider: { events() {} } }, { warn });
    expect(c.get('provider')).toBeTruthy();
    expect(c.set({ provider: null, events: [] }).changed).toEqual([]);
    expect(warn.mock.calls[0][0]).toBe('E_CONFIG_INIT_ONLY');
    expect(warn.mock.calls[0][1]).toMatch(/create a new instance/);
  });
  it('every option has a valid default', () => {
    for (const [k, s] of Object.entries(SCHEMA)) if (s.def !== null) expect(s.check(s.def), k).toEqual(s.def);
  });
});

describe('modes', () => {
  it('helpers', () => {
    expect(toBool('ON', false)).toBe(true); expect(toBool('0', true)).toBe(false); expect(toBool('', true)).toBe(true); expect(toBool(1, false)).toBe(true);
    expect(normalizeConfig({ maxColumns: '12' })).toEqual({ enableMultiMode: false, maxColumns: 12 });
    expect(normalizeConfig({ maxColumns: 99 }).maxColumns).toBe(50);
    expect(normalizeConfig({ maxColumns: 1 }).maxColumns).toBe(8);
    expect(normalizeConfig().maxColumns).toBe(8);
    expect(axisUnit([15, 10, 30])).toBe(10);
    expect(axisUnit([2])).toBe(5);
    expect(axisUnit([])).toBe(15);
  });
  it('single mode always at start; multi only when enabled', () => {
    const m = createController({ config: { enableMultiMode: false }, active: 'A' });
    expect(m.mode).toBe(SINGLE);
    expect(m.setMode(MULTI)).toBe(false);
    expect(m.setEnabled(true)).toBe(true);
    expect(m.setEnabled('yes')).toBe(false);
    expect(m.setMode(MULTI)).toBe(true);
    expect(m.isMulti()).toBe(true);
    expect(m.setEnabled(false)).toBe(true);
    expect(m.mode).toBe(SINGLE);
  });
  it('first switch seeds from defaultSelection; active stays first and can\'t be removed; limit holds', () => {
    const onChange = vi.fn();
    const m = createController({ config: { enableMultiMode: true, maxColumns: 3 }, active: 'A', defaultSelection: () => ['B', 'A', 'B', 'C', 'D'], onChange });
    expect(m.toggle()).toBe(true);
    expect(m.selection()).toEqual(['A', 'B', 'C']);
    expect(m.isFull()).toBe(true);
    expect(m.toggleResource('D')).toBe(false);
    expect(m.toggleResource('A')).toBe(false);
    expect(m.toggleResource('B')).toBe(true);
    expect(m.toggleResource('D')).toBe(true);
    expect(m.selection()).toEqual(['A', 'C', 'D']);
    expect(m.setActive('C')).toBe(true);
    expect(m.selection()).toEqual(['C', 'A', 'D']);
    expect(m.setActive('C')).toBe(false);
    expect(m.setActive(null)).toBe(false);
    expect(m.select(['X', 'Y', 'Z', 'W'])).toBe(true);
    expect(m.selection()).toEqual(['C', 'X', 'Y']);
    expect(m.select(['C', 'X', 'Y'])).toBe(false);
    expect(m.setLimit(2)).toBe(true);
    expect(m.selection()).toEqual(['C', 'X']);
    expect(m.setLimit('2')).toBe(false);
    expect(m.state()).toMatchObject({ mode: MULTI, enabled: true, active: 'C', limit: 2 });
    expect(m.limit).toBe(2);
    expect(onChange.mock.calls.length).toBeGreaterThan(5);
    expect(m.toggleResource(null)).toBe(false);
  });
  it('columns: days × active in single mode, selection × day in multi mode', () => {
    const m = createController({ config: { enableMultiMode: true }, active: 'A' });
    expect(m.columns(['2026-12-20', '2026-12-21'], '2026-12-20')).toEqual([
      { key: '2026-12-20~A', day: '2026-12-20', resourceId: 'A' }, { key: '2026-12-21~A', day: '2026-12-21', resourceId: 'A' }]);
    m.setMode(MULTI); m.toggleResource('B');
    expect(m.columns(['2026-12-20', '2026-12-21'], '2026-12-21').map(c => c.key)).toEqual(['2026-12-21~A', '2026-12-21~B']);
    expect(createController({}).columns(['2026-12-20'], '2026-12-20')).toEqual([]);
    expect(createController({ config: { enableMultiMode: true } }).setMode(MULTI)).toBe(true);
  });
  it('without defaultSelection the first multi selection is the active resource only', () => {
    const m = createController({ config: { enableMultiMode: true }, active: 'A' });
    m.setMode(MULTI); expect(m.selection()).toEqual(['A']);
  });
});

describe('errors', () => {
  it('MawidError carries a code; isAbort recognises aborts', () => {
    const e = new MawidError('E_DESTROYED', 'gone', { x: 1 });
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe('E_DESTROYED');
    expect(e.message).toMatch(/\[mawid\] E_DESTROYED: gone/);
    expect(e.details).toEqual({ x: 1 });
    expect(isAbort(Object.assign(new Error(), { name: 'AbortError' }))).toBe(true);
    expect(isAbort({ code: 'ABORT_ERR' })).toBe(true);
    expect(isAbort(new Error('x'))).toBe(false);
    expect(isAbort(null)).toBe(false);
  });
});
