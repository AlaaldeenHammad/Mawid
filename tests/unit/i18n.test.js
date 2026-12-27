/**
 * Language packs (docs/guide/localisation.md): every pack Mawid ships has every English entry,
 * with the same kind of value (text, function, group, list), and lists of the right length.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { pack, codes } from '../../src/i18n/index.js';

/** path → kind of value, groups flattened one level */
function shape(/** @type {any} */ p) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (Array.isArray(v)) out[k] = 'list:' + v.length;
    else if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v)) out[k + '.' + k2] = typeof v2;
    else out[k] = typeof v;
  }
  return out;
}

describe('shipped language packs', () => {
  it('ships English and Arabic', () => {
    expect(codes()).toEqual(expect.arrayContaining(['en', 'ar']));
  });
  it('Arabic has every English entry, of the same kind', () => {
    const en = shape(pack('en')), ar = shape(pack('ar'));
    const diff = Object.keys(en).filter(k => ar[k] !== en[k]).map(k => `${k}: en ${en[k]}, ar ${ar[k]}`);
    expect(diff).toEqual([]);
    expect(Object.keys(ar).filter(k => !(k in en))).toEqual([]);   // and nothing English lacks
  });
  it('the name lists are complete and Sunday/January first', () => {
    for (const code of ['en', 'ar']) {
      const p = pack(code);
      expect([p.days?.length, p.daysLong?.length, p.months?.length], code).toEqual([7, 7, 12]);
    }
    expect([pack('en').daysLong?.[0], pack('en').months?.[0]]).toEqual(['Sunday', 'January']);
  });
});
