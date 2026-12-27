// @vitest-environment happy-dom
/**
 * Mawid contract: the public surface of the built package (Phase 6).
 *
 *   - the exports are exactly the documented set, the same in the ESM and UMD builds;
 *   - the runtime version equals package.json;
 *   - an instance has exactly the members the types declare (MawidEngine & MawidUi), no more,
 *     no fewer, and a headless engine exactly MawidEngine;
 *   - every option in the schema is in MawidOptions, and every event the code emits is in
 *     MawidEventMap.
 *
 * A change here is a change of the public API: update the types, the guides and the CHANGELOG.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, pkg, built, typeKeys } from './helpers.js';
import { SCHEMA, ALIASES } from '../../src/core/config.js';

const EXPORTS = ['CODES', 'MawidError', 'capsules', 'create', 'createEngine', 'date', 'esc', 'h', 'layout', 'locales', 'modes', 'version'];
/** the members of each namespace: the frozen public surface (docs/guide/api.md); anything else is internal */
const MEMBERS = {
  date: ['add', 'dayKey', 'diff', 'format', 'hijri', 'isSameDay', 'minutesOfDay', 'parse', 'startOf', 'toWall', 'toWallString', 'weekday'],
  layout: ['check', 'nearestFree', 'pack', 'rulesFor', 'slotAt', 'usageAt'],
  modes: ['MULTI', 'SINGLE'],
  capsules: ['THEMES', 'applyStyles', 'model', 'render', 'renderStack'],
  locales: ['codes', 'pack', 'register']
};

/** @type {any} */ let M;
/** @type {any} */ let U;
beforeAll(async () => {
  if (!built()) throw new Error('Run npm run build first (npm run contract does).');
  M = await import('../../dist/mawid.esm.js');
  // the UMD build as a plain <script> would run it: it sets window.Mawid
  const code = readFileSync(join(ROOT, 'dist/mawid.umd.min.js'), 'utf8');
  new Function('self', 'globalThis', code).call(window, window, window);
  U = /** @type {any} */ (window).Mawid;
});

describe('package exports', () => {
  it('ESM exports exactly the documented names', () => {
    expect(Object.keys(M).sort()).toEqual(EXPORTS);
  });
  it('the UMD build sets window.Mawid with the same names and version', () => {
    expect(Object.keys(U).filter(k => k !== Symbol.toStringTag.toString()).sort()).toEqual(EXPORTS);
    expect(U.version).toBe(M.version);
  });
  it('each namespace holds exactly its documented members, frozen, the same in ESM and UMD', () => {
    for (const [ns, names] of Object.entries(MEMBERS)) {
      expect(Object.keys(M[ns]).sort(), ns).toEqual(names);
      expect(Object.keys(U[ns]).filter(k => k !== Symbol.toStringTag.toString()).sort(), ns + ' (UMD)').toEqual(names);
      if (ns !== 'locales') expect(Object.isFrozen(M[ns]), ns).toBe(true);
    }
  });
  it('the runtime version is the package version', () => {
    expect(M.version).toBe(pkg.version);
  });
  it('package.json points at files the build made', () => {
    const files = [pkg.main, pkg.module, pkg.types, pkg.unpkg, ...Object.values(pkg.exports).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v)))]
      .filter(f => !f.includes('*'));
    for (const f of files) expect(() => statSync(join(ROOT, f)), f).not.toThrow();
  });
});

describe('instance members match the types', () => {
  it('create() returns exactly MawidEngine & MawidUi', () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    const cal = M.create(el, { resources: [{ id: 1 }], events: [] });
    const runtime = Object.getOwnPropertyNames(cal).sort();
    cal.destroy();
    const typed = [...new Set([...typeKeys('MawidEngine'), ...typeKeys('MawidUi')])].sort();
    expect(runtime).toEqual(typed);
  });
  it('createEngine() returns exactly MawidEngine', () => {
    const eng = M.createEngine({ resources: [{ id: 1 }] });
    const runtime = Object.getOwnPropertyNames(eng).sort();
    eng.destroy();
    expect(runtime).toEqual(typeKeys('MawidEngine').sort());
  });
});

describe('options and events match the types', () => {
  it('every option in the schema (plus create()-only label) and every snake_case alias is in MawidOptions', () => {
    expect(typeKeys('MawidOptions').sort()).toEqual([...Object.keys(SCHEMA), 'label', ...Object.keys(ALIASES)].sort());
  });
  it('every event the source emits is in MawidEventMap, and the map has no extra names', () => {
    const emitted = new Set(['eventCreate', 'eventMove', 'eventResize', 'eventUpdate', 'eventRemove']);   // AFTER[change.type]
    const walk = (/** @type {string} */ d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
    for (const f of walk(join(ROOT, 'src'))) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\b(?:bus|engine|api|env)\.(?:emit|ask)\('([A-Za-z]+)'/g)) emitted.add(m[1]);
      for (const m of src.matchAll(/\bemit\('([A-Za-z]+)'/g)) emitted.add(m[1]);
      // pointer.js picks the click event names from a table
      for (const m of src.matchAll(/'((?:event|slot)(?:Dbl)?Click)'/g)) emitted.add(m[1]);
    }
    expect([...emitted].sort()).toEqual(typeKeys('MawidEventMap').sort());
  });
});
