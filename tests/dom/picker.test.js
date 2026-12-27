// @vitest-environment happy-dom
/**
 * Phase 4: the clinic panel (src/ui/resource-picker.js) on its own: search and scoring,
 * filters, favourites, recent, groups, the column limit, keyboard and stored state.
 * Its wiring to the engine is in shell.test.js.
 * @author Alaaldeen Hammad
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { create, norm, score, STRINGS } from '../../src/ui/resource-picker.js';

const RES = [
  { id: 1, name: 'Dermatology', short: 'Derm', keywords: 'skin', groups: ['out'], color: '#B23A48', meta: 'Floor 2' },
  { id: 2, name: 'Cardiology', alt: 'القلب', groups: ['out'], badges: [{ text: 'VIP', tone: 'warn' }] },
  { id: 3, name: 'Neurology', groups: ['out'], off: true, href: 'https://example.test/n' },
  { id: 4, name: 'Radiology CT', groups: ['rad'] },
  { id: 5, name: 'Radiology MRI', groups: ['rad'] }
];
const GROUPS = [{ id: 'out', name: 'Outpatient' }, { id: 'rad', name: 'Radiology' }];

/** @type {any[]} */
let live = [];
function make(o = {}, st = {}) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const cb = { onPick: vi.fn(), onToggle: vi.fn(), onSelect: vi.fn(), onFull: vi.fn(), onOpenChange: vi.fn(), onFavouritesChange: vi.fn() };
  const p = create(el, { storageKey: null, ...cb, ...o });
  p.update({ mode: 'single', resources: RES, groups: GROUPS, active: 1, selection: [1], limit: 3, ...st });
  live.push(p);
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (el.querySelector(s));
  const $$ = (/** @type {string} */ s) => /** @type {HTMLElement[]} */ ([...el.querySelectorAll(s)]);
  const type = (/** @type {string} */ q) => { const i = /** @type {HTMLInputElement} */ ($('.mwp-search input')); i.value = q; i.dispatchEvent(new window.Event('input', { bubbles: true })); };
  const key = (/** @type {Element} */ t, /** @type {string} */ k) => t.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  return { p, el, cb, $, $$, type, key, rows: () => $$('.mwp-row').map(r => r.dataset.id) };
}
afterEach(() => { live.forEach(p => p.destroy()); live = []; document.body.innerHTML = ''; localStorage.clear(); });

describe('search helpers', () => {
  it('norm folds case, accents and Arabic letter forms', () => {
    expect(norm('Ärzte')).toBe('arzte');
    expect(norm('أحمد')).toBe(norm('احمد'));
  });
  it('score ranks a name start above a word start above initials', () => {
    const ix = (/** @type {string} */ n) => { const w = norm(n).split(/\s+/); return { name: norm(n), words: w, ini: w.map(x => x[0]).join(''), hay: norm(n) }; };
    const a = score(ix('Cardiology'), ['card']), b = score(ix('Pediatric Cardiology'), ['card']), c = score(ix('Child Care'), ['cc']);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(0);
    expect(score(ix('Neurology'), ['xyz'])).toBe(0);
  });
});

describe('resource links', () => {
  it('only http(s) and relative links open in a new tab; other schemes are dropped', () => {
    const { $$, el } = make({}, { resources: [
      { id: 1, name: 'A', groups: ['out'], href: 'https://example.test/a' },
      { id: 2, name: 'B', groups: ['out'], href: '/clinics/b' },
      { id: 3, name: 'C', groups: ['out'], href: ' JavaScript:void(0)' },
      { id: 4, name: 'D', groups: ['out'], href: 'data:text/html,x' }
    ] });
    expect($$('a.mwp-act').map(a => a.getAttribute('href'))).toEqual(['https://example.test/a', '/clinics/b']);
    expect(el.innerHTML).not.toMatch(/javascript:|data:text/i);
  });
});

describe('single mode', () => {
  it('lists the groups; a row click picks the clinic and records it in Recent', () => {
    const { $, $$, cb, rows } = make();
    expect($$('.mwp-group').map(g => g.textContent?.trim().split(/\s+/)[0])).toEqual(expect.arrayContaining(['Outpatient', 'Radiology']));
    expect(rows()).toEqual(['1', '2', '3', '4', '5']);
    $('.mwp-row[data-id="4"]').click();
    expect(cb.onPick).toHaveBeenCalledWith(4);   // the host's id type is kept
    expect($('.mwp-row[aria-current="true"]').dataset.id).toBe('1');   // the host decides; nothing changes until update()
  });
  it('search filters and marks hits; Enter picks the first; Escape clears', () => {
    const { $, $$, cb, type, key, rows } = make();
    type('radio');
    expect(rows()).toEqual(['4', '5']);
    expect($$('.mwp-row mark').length).toBeGreaterThan(0);
    expect($('.mwp-live').textContent).toContain('2');
    key($('.mwp-search input'), 'Enter');
    expect(cb.onPick).toHaveBeenCalledWith(4);
    key($('.mwp-search input'), 'Escape');
    expect(/** @type {HTMLInputElement} */ ($('.mwp-search input')).value).toBe('');
    expect(rows()).toEqual(['4', '1', '2', '3', '4', '5']);   // Recent (the clinic just picked) first
  });
  it('finds a clinic by short name, keywords and Arabic name; says when nothing matches', () => {
    const { $, type, rows } = make();
    type('skin'); expect(rows()).toEqual(['1']);
    type('القلب'); expect(rows()).toEqual(['2']);
    type('zzz'); expect(rows()).toEqual([]);
    expect($('.mwp-empty')).not.toBeNull();
  });
  it('rows show meta, badges, closed tag and the new-tab link', () => {
    const { $ } = make();
    expect($('.mwp-row[data-id="1"]').textContent).toContain('Floor 2');
    expect($('.mwp-row[data-id="2"]').textContent).toContain('VIP');
    expect($('.mwp-row[data-id="3"]').closest('li')?.classList.contains('off')).toBe(true);
    expect($('.mwp-row[data-id="3"]').closest('li')?.querySelector('a[target="_blank"]')).not.toBeNull();
  });
  it('arrow keys, Home and End move between the search box, group headers and rows', () => {
    const { $, key } = make();
    const input = $('.mwp-search input');
    input.focus();
    key(input, 'ArrowDown');
    expect(document.activeElement).not.toBe(input);
    key(document.activeElement, 'End');
    expect(/** @type {HTMLElement} */ (document.activeElement).dataset.id).toBe('5');
    key(document.activeElement, 'ArrowUp');
    expect(/** @type {HTMLElement} */ (document.activeElement).dataset.id).toBe('4');
    key(document.activeElement, 'Home');
    expect(document.activeElement).not.toBe(input);
  });
  it('a group header folds and unfolds its rows', () => {
    const { $, rows } = make();
    $('.mwp-group[data-fold="g:rad"]').click();
    expect(rows()).toEqual(['1', '2', '3']);
    $('.mwp-group[data-fold="g:rad"]').click();
    expect(rows().length).toBe(5);
  });
});

describe('favourites and filters', () => {
  it('a star adds a favourite, the Favourites filter lists it, and the state is stored', () => {
    const { $, $$, cb, rows } = make({ storageKey: 'test.picker' });
    $('[data-star="2"]').click();
    expect(cb.onFavouritesChange).toHaveBeenCalledWith([2]);
    $('[data-filter="fav"]').click();
    expect(rows()).toEqual(['2']);
    expect(JSON.parse(localStorage.getItem('test.picker') || '{}').fav).toEqual([2]);
    $$('[data-star="2"]')[0].click();
    expect(rows()).toEqual([]);
    expect($('.mwp-empty')).not.toBeNull();
  });
  it('stored favourites come back on a new panel; favourites given by the host win', () => {
    localStorage.setItem('test.p2', JSON.stringify({ fav: [5] }));
    const a = make({ storageKey: 'test.p2' });
    expect(a.p.favourites()).toEqual([5]);
    const b = make({ storageKey: null, favourites: [3] });
    expect(b.p.favourites()).toEqual([3]);
  });
  it('the Open-today filter hides closed clinics', () => {
    const { $, rows } = make({}, { openFilter: true });
    $('[data-filter="open"]').click();
    expect(rows()).not.toContain('3');
  });
});

describe('multi mode', () => {
  it('rows are checkboxes; a click toggles; the home clinic cannot be removed', () => {
    const { $, cb } = make({}, { mode: 'multi', selection: [1, 2] });
    expect($('.mwp-row[data-id="2"]').getAttribute('role')).toBe('checkbox');
    expect($('.mwp-row[data-id="2"]').getAttribute('aria-checked')).toBe('true');
    $('.mwp-row[data-id="4"]').click();
    expect(cb.onToggle).toHaveBeenCalledWith(4);
    $('.mwp-row[data-id="1"]').click();
    expect(cb.onToggle).not.toHaveBeenCalledWith(1);
  });
  it('at the column limit a new clinic is refused with a message', () => {
    const { $, cb } = make({}, { mode: 'multi', selection: [1, 2, 4] });
    $('.mwp-row[data-id="5"]').click();
    expect(cb.onFull).toHaveBeenCalledWith(3);
    expect(cb.onToggle).not.toHaveBeenCalled();
    expect($('.mwp-live').textContent).toContain('3');
  });
  it('on-screen chips remove one clinic; Clear keeps the home clinic; add all / remove all per group', () => {
    const { $, cb } = make({}, { mode: 'multi', selection: [1, 2], limit: 5 });
    $('[data-remove="2"]').click();
    expect(cb.onToggle).toHaveBeenCalledWith(2);
    $('[data-clear]').click();
    expect(cb.onSelect).toHaveBeenLastCalledWith([1]);
    $('[data-gall="rad"][data-on="1"]').click();
    expect(cb.onSelect).toHaveBeenLastCalledWith([1, 2, 4, 5]);
  });
});

describe('panel state', () => {
  it('the toggle collapses to the rail and back; the rail search button opens and focuses', () => {
    const { p, el, $, cb } = make();
    expect(p.isOpen()).toBe(true);
    $('[data-act="toggle"]').click();
    expect(p.isOpen()).toBe(false);
    expect(el.classList.contains('collapsed')).toBe(true);
    expect(cb.onOpenChange).toHaveBeenLastCalledWith(false);
    $('[data-act="search"]').click();
    expect(p.isOpen()).toBe(true);
    p.toggle(); p.focusSearch();
    expect(document.activeElement).toBe($('.mwp-search input'));
  });
  it('strings can be replaced by the host (Arabic pack)', () => {
    const { p, $ } = make();
    p.update({ strings: { title: 'العيادات' } });
    expect($('.mwp-title').textContent).toContain('العيادات');
    expect(STRINGS.title).not.toBe('العيادات');
  });
});

describe('long lists', () => {
  const MANY = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: `Clinic ${String(i + 1).padStart(3, '0')}`, groups: [i < 100 ? 'out' : 'rad'] }));
  it('draws one page of rows; "Show more" draws the next page and focuses its first new row', () => {
    const { $, $$ } = make({}, { resources: MANY, active: 1 });
    expect($$('.mwp-row').length).toBe(60);
    expect($('.mwp-group[data-fold="g:out"]').closest('section')?.querySelector('.mwp-gcount')?.textContent).toBe('100');   // the full count
    expect($('[data-more]').textContent).toContain('140');
    $('[data-more]').click();
    expect($$('.mwp-row').length).toBe(200);
    expect(/** @type {HTMLElement} */ (document.activeElement).dataset.id).toBe('61');
    expect($('[data-more]')).toBeNull();
  });
  it('ArrowDown on the last drawn row draws more; End draws everything and goes to the last row', () => {
    const a = make({}, { resources: MANY, active: 1 });
    const rows = a.$$('.mwp-row');
    rows[59].focus();
    a.key(rows[59], 'ArrowDown');
    expect(/** @type {HTMLElement} */ (document.activeElement).dataset.id).toBe('61');
    const b = make({}, { resources: MANY, active: 1 });
    b.$$('.mwp-row')[0].focus();
    b.key(b.$$('.mwp-row')[0], 'End');
    expect(/** @type {HTMLElement} */ (document.activeElement).dataset.id).toBe('200');
  });
  it('a search over many clinics counts every match while drawing one page', () => {
    const { $, $$, type } = make({}, { resources: MANY, active: 1 });
    type('clinic');
    expect($$('.mwp-row').length).toBe(60);
    expect($('.mwp-live').textContent).toContain('200');
    type('clinic 19');
    // word starts (190–199) rank above matches inside a word (019, 119)
    expect($$('.mwp-row').map(r => r.dataset.id)).toEqual(['190', '191', '192', '193', '194', '195', '196', '197', '198', '199', '19', '119']);
  });
});
