/**
 * Mawid contract: the guides cover the public surface (Phase 6).
 *
 *   - options.md lists every option, and its default column equals the code's default;
 *   - api.md names every export and every instance member;
 *   - events.md names every event of MawidEventMap;
 *   - errors.md names every code in CODES and every warning code used in src/.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, read, built, typeKeys } from './helpers.js';
import { SCHEMA } from '../../src/core/config.js';
import { CODES } from '../../src/core/errors.js';

const options = read('docs/guide/options.md');
const api = read('docs/guide/api.md');
const events = read('docs/guide/events.md');
const errors = read('docs/guide/errors.md');
/** `name` as code in the text */
const mentions = (/** @type {string} */ text, /** @type {string} */ name) => new RegExp('`' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[`(.\\s]').test(text);

/** the default as the guide writes it, from the code's value */
function shown(/** @type {any} */ v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return `'${v}'`;
  if (Array.isArray(v)) return '[' + v.join(',') + ']';
  if (typeof v === 'object') return '{ ' + Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(', ') + ' }';
  return String(v);
}

describe('options.md', () => {
  /** option → default cell, from the tables */
  const rows = new Map([...options.matchAll(/^\| `([a-z_A-Z]+)` \| `?([^|]*?)`? \|/gm)].map(m => [m[1], m[2].trim()]));
  it('lists every option', () => {
    expect(Object.keys(SCHEMA).filter(k => !rows.has(k))).toEqual([]);
  });
  it('shows each default as the code has it', () => {
    const wrong = Object.entries(SCHEMA).filter(([k, s]) => rows.get(k) !== shown(s.def)).map(([k, s]) => `${k}: guide ${rows.get(k)}, code ${shown(s.def)}`);
    expect(wrong).toEqual([]);
  });
  it('marks every create-only option as such', () => {
    const initOnly = Object.entries(SCHEMA).filter(([, s]) => s.init).map(([k]) => k);
    const marked = [...options.matchAll(/^\| `([a-zA-Z_]+)` \| [^|]+ \| \*create\* \|/gm)].map(m => m[1]);
    expect(initOnly.filter(k => !marked.includes(k))).toEqual([]);
  });
});

describe('api.md', () => {
  it('names every export and every instance member', () => {
    if (!built()) throw new Error('Run npm run build first.');
    const exports = ['create', 'createEngine', 'version', 'MawidError', 'CODES', 'date', 'layout', 'modes', 'capsules', 'locales', 'h', 'esc'];
    const members = [...new Set([...typeKeys('MawidEngine'), ...typeKeys('MawidUi')])];
    const missing = [...exports, ...members].filter(n => !mentions(api, n));
    expect(missing).toEqual([]);
  });
});

describe('events.md', () => {
  it('names every event', () => {
    if (!built()) throw new Error('Run npm run build first.');
    expect(typeKeys('MawidEventMap').filter(n => !mentions(events, n))).toEqual([]);
  });
});

describe('errors.md', () => {
  it('names every error code and every warning code used in the source', () => {
    const walk = (/** @type {string} */ d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
    const used = new Set(Object.keys(CODES));
    for (const f of walk(join(ROOT, 'src'))) for (const m of readFileSync(f, 'utf8').matchAll(/'([EW]_[A-Z_]+)'/g)) used.add(m[1]);
    expect([...used].filter(c => !mentions(errors, c))).toEqual([]);
  });
  it('every code used in the source is in CODES or is a documented warning', () => {
    const walk = (/** @type {string} */ d) => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
    const used = new Set();
    for (const f of walk(join(ROOT, 'src'))) for (const m of readFileSync(f, 'utf8').matchAll(/'(E_[A-Z_]+)'/g)) used.add(m[1]);
    expect([...used].filter(c => !(c in CODES))).toEqual([]);
  });
});
