// @ts-check
/**
 * Mawid resource picker: the clinic panel (Phase 4: ES module, wired to the engine by the shell)
 *
 * A collapsible side panel for choosing resources (clinics) when there are many of them.
 * Works the way a classic clinic drawer works (groups that fold, names in order,
 * the current clinic marked, "open in a new tab"), and adds what the drawer lacks at 50+:
 *   - search as you type (English and Arabic, ignores hamza/taa marbuta/diacritics,
 *     matches initials such as "gs" for General surgery)
 *   - quick filters: All, Favourites, Open on the selected date (when the host knows)
 *   - favourites and recently used clinics at the top
 *   - single mode: one click changes the clinic; multi mode: rows become checkboxes, an
 *     "On screen" list with remove buttons, add or remove a whole group, maxColumns aware
 *   - a slim rail when collapsed, so the grid gets the width back
 *   - full keyboard use: "/" to search, arrows to move, Enter to choose
 *
 * Generic on purpose: it knows "resources" and "groups", not a particular backend, radiology or
 * appointment rules. The host (or the shell, from the engine) passes labels, colours,
 * badges and availability in update(), and reacts to the callbacks.
 * Styles: src/styles/resource-picker.css (mw- tokens). The mockups keep a frozen classic copy.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { setHTML } from '../render/dom.js';
/**
 * @typedef {{ id: any, name: string, short?: string, alt?: string, keywords?: string, groups?: any[],
 *   color?: string, meta?: string, badges?: Array<{text: string, tone?: string}>, off?: boolean, offLabel?: string, href?: string }} PickerResource
 * @typedef {{ mode: string, resources: PickerResource[], groups: Array<{id: any, name: string}>, active: any,
 *   selection: any[], limit: number, openFilter: boolean, strings: Record<string, any> }} PickerState
 */
/** @type {Record<string, any>} */
export const STRINGS = /** @type {Record<string, string | ((...a: any[]) => string)>} */ ({
  title: 'Clinics', search: 'Search clinics', searchPh: n => `Search ${n} clinics`,
  all: 'All', fav: 'Favourites', open: 'Open today', recent: 'Recent',
  onScreen: (n, max) => `On screen · ${n} of ${max}`, clear: 'Clear', results: n => `${n} found`, more: n => `Show ${n} more`,
  none: 'No clinic matches', noneHint: 'Check the spelling, or clear the filter.',
  noFav: 'No favourites yet. Use the star on a clinic to keep it here.',
  full: max => `Up to ${max} clinics side by side. Remove one first.`,
  home: 'Your clinic', star: 'Add to favourites', unstar: 'Remove from favourites', newTab: 'Open in a new tab',
  addAll: 'Add all', removeAll: 'Remove all', remove: n => `Remove ${n}`,
  collapse: 'Hide clinic list', expand: 'Show clinic list', closed: 'Closed'
});
/** @type {Record<string, string>} */
const ICON = {
  panel: '<path d="M4 5h16v14H4z M9 5v14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  star: '<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/>',
  tab: '<path d="M14 5h5v5 M19 5l-8 8 M17 14v5H5V7h5"/>',
  x: '<path d="m7 7 10 10M17 7 7 17"/>',
  fold: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m6 12 4 4 8-9"/>'
};
const svg = (/** @type {string} */ n, /** @type {string} */ cls = '') => `<svg class="${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
/** a resource's link, or '' unless it is http(s) or relative: never javascript:, data: or another scheme */
const safeHref = (/** @type {any} */ u) => {
  const s = typeof u === 'string' ? u.trim() : '';
  return s && (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^https?:/i.test(s)) ? s : '';
};
const esc = (/** @type {any} */ s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => (/** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));

/**
 * **NORMALISE TEXT FOR SEARCH**
 * @description Lower case; drops Latin accents, Arabic diacritics and tatweel; folds
 *   أ إ آ ٱ to ا, ة to ه, ى to ي; turns Arabic-Indic digits into 0-9.
 *   So "الجلديه", "الجلدية" and "الجِلدية" all find the same clinic.
 * @param {string} s
 * @return {string}
 */
export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFKD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const initials = (/** @type {any} */ s) => s.split(' ').filter(Boolean).map((/** @type {any} */ w) => w[0]).join('');

/**
 * **SCORE ONE RESOURCE AGAINST THE QUERY**
 * @description Every word of the query must match somewhere (name, other-language name,
 *   keywords, group names or the name's initials). Matches at the start of the name
 *   rank highest. Returns 0 when it doesn't match.
 * @param {Object} ix   precomputed { name, hay, words, ini }
 * @param {string[]} toks  normalised query words
 * @return {number}
 */
export function score(/** @type {{name: string, words: string[], ini: string, hay: string}} */ ix, /** @type {string[]} */ toks) {
  let total = 0;
  for (const t of toks) {
    let s = 0;
    if (ix.name.startsWith(t)) s = 40;
    else if (ix.words.some((/** @type {any} */ w) => w.startsWith(t))) s = 25;
    else if (t.length >= 2 && ix.ini.startsWith(t)) s = 22;
    else if (ix.name.includes(t)) s = 12;
    else if (ix.hay.includes(t)) s = 4;
    if (!s) return 0;
    total += s;
  }
  return total;
}

/**
 * **CREATE A RESOURCE PICKER**
 * @description Mounts the panel into `rootEl` once. Call update() whenever the host's
 *   state changes (mode, selection, language, date); the picker keeps its own UI state
 *   (query, filter, folded groups, favourites, recent, open/collapsed).
 *
 * @param {HTMLElement} rootEl
 * @param {any} opts  options:
 *   - storageKey (string|null, default 'mawid.resourcePicker') localStorage key; null = don't persist
 *   - open (boolean, default true)        expanded at first use (the user's last choice wins)
 *   - favourites (string[], default [)]    starting favourites when nothing is stored
 *   - recentMax (number, default 5)
 *   - overlayBelow (number, default 960) narrower than this (px), the open panel floats over the grid
 *   - onPick (Function)     (id) single mode: make this the clinic
 *   - onToggle (Function)   (id) multi mode: add or remove one clinic
 *   - onSelect (Function)   (ids) multi mode: new full selection (group add/remove, clear)
 *   - onOpenChange (Function)       (open)
 *   - onFavouritesChange (Function) (ids) e.g. to save them server-side
 * @return {{ update(next: any): void, setOpen(on: boolean, focus?: boolean): void, toggle(): void, isOpen(): boolean, focusSearch(): void, favourites(): any[], destroy(): void }}
 */
export function create(rootEl, opts) {
  opts = opts || {};
  const storageKey = opts.storageKey === undefined ? 'mawid.resourcePicker' : opts.storageKey;
  const stored = load();
  const ui = {
    open: typeof stored.open === 'boolean' ? stored.open : opts.open !== false,
    fav: Array.isArray(stored.fav) ? stored.fav : (opts.favourites || []).slice(),
    recent: Array.isArray(stored.recent) ? stored.recent : [],
    folded: new Set(Array.isArray(stored.folded) ? stored.folded : []),
    q: '', filter: 'all'
  };
  /** @type {PickerState} */
  let st = { mode: 'single', resources: [], groups: [], active: null, selection: [], limit: 8, openFilter: false, strings: STRINGS };
  /** @type {Map<any, any>} */
  let byId = new Map();
  /** @type {Map<string, any>} */
  let keyId = new Map();
  /** @type {Map<string, any>} */
  let keyGroup = new Map();
  const idOf = (/** @type {string} */ k) => (keyId.has(k) ? keyId.get(k) : k);
  /** @type {Map<any, any>} */
  let index = new Map();
  /** @type {PickerResource[]|null} */
  let lastRes = null;
  // The list is drawn in pages: PAGE rows at first, more on scroll, "Show more", End or ArrowDown
  // at the end. Every keystroke still scores all clinics; only the drawing is limited, so a search
  // over 2,000 clinics stays within one frame (S5: <= 8 ms per keystroke).
  const PAGE = 60;   // about two screens of rows
  /** @type {{ pre: string, secs: Array<{ key: string, title: string, items: any[], rowOf: (r: any) => string, o: any }>, empty: string }} */
  let plan = { pre: '', secs: [], empty: '' };
  let budget = PAGE;
  /** @type {Map<any, any[]>} resources per group, rebuilt with the index */
  let byGroup = new Map();
  /** @type {Map<any, number>} */
  let rank = new Map();
  const mq = window.matchMedia ? window.matchMedia(`(max-width: ${opts.overlayBelow || 960}px)`) : null;
  const overlay = () => !!(mq && mq.matches);

  function load() { try { return storageKey ? JSON.parse(localStorage.getItem(storageKey) || 'null') || {} : {}; } catch (e) { return {}; } }
  function save() {
    if (!storageKey) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ open: ui.open, fav: ui.fav, recent: ui.recent, folded: [...ui.folded] })); } catch (e) { /* private mode */ }
  }
  const L = () => st.strings;
  const call = (/** @type {string} */ name, /** @type {any[]} */ ...a) => typeof opts[name] === 'function' && opts[name](...a);

  // ---- shell: built once, so the search box keeps focus and caret while the list changes
  rootEl.classList.add('mwp');
  rootEl.innerHTML = `
    <div class="mwp-rail">
      <button type="button" class="mwp-railbtn" data-act="toggle">${svg('panel')}</button>
      <button type="button" class="mwp-railbtn" data-act="search">${svg('search')}</button>
      <div class="mwp-dots" role="list"></div>
    </div>
    <div class="mwp-pane">
      <div class="mwp-top">
        <b class="mwp-title"></b><span class="mwp-count"></span>
        <button type="button" class="mwp-railbtn mwp-hide" data-act="toggle">${svg('panel')}</button>
      </div>
      <label class="mwp-search">${svg('search')}<input type="search" autocomplete="off" spellcheck="false" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label>
      <div class="mwp-filters" role="radiogroup"></div>
      <div class="mwp-list"></div>
      <p class="mwp-live" aria-live="polite"></p>
    </div>`;
  const $ = (/** @type {any} */ sel) => rootEl.querySelector(sel);
  const input = $('.mwp-search input'), listEl = $('.mwp-list'), live = $('.mwp-live');

  // ---- index for search, rebuilt only when the resource list object changes
  function reindex() {
    if (lastRes === st.resources) return;
    lastRes = st.resources;
    byId = new Map(st.resources.map(r => [r.id, r]));
    // data-* attributes are strings: map them back to the host's ids (numbers stay numbers)
    keyId = new Map(st.resources.map(r => [String(r.id), r.id]));
    keyGroup = new Map(st.groups.map((/** @type {any} */ g) => [String(g.id), g.id]));
    // alphabetical rank, once: ties in a search sort on it (localeCompare per comparison costs ms at 2,000)
    const coll = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
    rank = new Map(st.resources.slice().sort((a, b) => coll.compare(a.name, b.name)).map((r, i) => [r.id, i]));
    byGroup = new Map();
    for (const r of st.resources) for (const g of r.groups || []) { const a = byGroup.get(g); if (a) a.push(r); else byGroup.set(g, [r]); }
    const gName = new Map(st.groups.map(g => [g.id, g.name]));
    index = new Map(st.resources.map(r => {
      const name = norm(r.name);
      const hay = norm([r.name, r.short, r.alt, r.keywords, (r.groups || []).map(g => gName.get(g)).join(' ')].join(' '));
      return [r.id, { name, hay, words: name.split(' '), ini: initials(name) }];
    }));
  }

  // ---- rendering
  function chrome() {
    const S = L(), multi = st.mode === 'multi';
    rootEl.classList.toggle('open', ui.open); rootEl.classList.toggle('collapsed', !ui.open);
    rootEl.classList.toggle('overlay', overlay()); rootEl.dataset.mode = st.mode;
    rootEl.setAttribute('aria-label', S.title);
    $('.mwp-title').textContent = S.title;
    $('.mwp-count').textContent = multi ? `${st.selection.length}/${st.limit}` : st.resources.length;
    rootEl.querySelectorAll('[data-act="toggle"]').forEach((/** @type {any} */ b) => { b.title = ui.open ? S.collapse : S.expand; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', ui.open); });
    const sb = $('[data-act="search"]'); sb.title = S.search; sb.setAttribute('aria-label', S.search);
    input.placeholder = S.searchPh(st.resources.length); input.setAttribute('aria-label', S.search);
    if (input.value !== ui.q) input.value = ui.q;
    // "Open today" only when the host says which resources are open (`off` on the rows)
    const f = [['all', S.all], ['fav', S.fav]].concat(st.openFilter ? [['open', S.open]] : []);
    $('.mwp-filters').innerHTML = f.map(([k, l]) => `<button type="button" role="radio" data-filter="${k}" aria-checked="${ui.filter === k}">${k === 'fav' ? svg('star') : ''}${esc(l)}${k === 'fav' && ui.fav.length ? `<small>${ui.fav.length}</small>` : ''}</button>`).join('');
    $('.mwp-filters').setAttribute('aria-label', S.title);
    // collapsed rail: what is on screen, in column order (or the one clinic in single mode)
    const ids = multi ? st.selection : (st.active ? [st.active] : []);
    setHTML($('.mwp-dots'), ids.map(id => byId.get(id)).filter(Boolean).map(r =>
      `<button type="button" role="listitem" class="mwp-dot" data-act="toggle" data-s="--rc:${esc(r.color || 'var(--mw-accent)')}" title="${esc(r.name)}">${esc(initials(norm(r.short || r.name)).slice(0, 2).toUpperCase() || '·')}</button>`).join(''));
  }

  function row(/** @type {any} */ r, /** @type {any} */ opts2 = null) {
    const S = L(), multi = st.mode === 'multi';
    const sel = multi ? st.selection.includes(r.id) : r.id === st.active;
    const home = r.id === st.active;
    const locked = multi && home;
    const blocked = multi && !sel && st.selection.length >= st.limit;
    const fav = ui.fav.includes(r.id);
    const name = opts2 && opts2.toks ? mark(r.name, opts2.toks) : esc(r.name);
    const tags = (r.badges || []).map((/** @type {any} */ b) => `<span class="mwp-tag ${esc(b.tone || '')}">${esc(b.text)}</span>`).join('')
      + (r.off ? `<span class="mwp-tag off">${esc(r.offLabel || S.closed)}</span>` : '')
      + (home && multi ? `<span class="mwp-tag home">${esc(S.home)}</span>` : '');
    const sub = [r.meta, opts2 && opts2.where].filter(Boolean).map(esc).join(' · ');
    return `<li class="mwp-item${sel ? ' sel' : ''}${home ? ' active' : ''}${r.off ? ' off' : ''}${blocked ? ' blocked' : ''}">
      <button type="button" class="mwp-row" data-id="${esc(r.id)}" ${multi ? `role="checkbox" aria-checked="${sel}"` : `aria-current="${sel ? 'true' : 'false'}"`}
        ${locked ? `aria-disabled="true" title="${esc(S.home)}"` : blocked ? `aria-disabled="true" title="${esc(S.full(st.limit))}"` : ''} data-s="--rc:${esc(r.color || 'var(--mw-accent)')}">
        <span class="mwp-mark" aria-hidden="true">${multi ? svg('check') : ''}</span>
        <span class="mwp-name"><span>${name}</span>${sub ? `<small>${sub}</small>` : ''}</span>
        ${tags ? `<span class="mwp-tags">${tags}</span>` : ''}
      </button>
      <button type="button" class="mwp-act mwp-star${fav ? ' on' : ''}" data-star="${esc(r.id)}" aria-pressed="${fav}" title="${esc(fav ? S.unstar : S.star)}" aria-label="${esc((fav ? S.unstar : S.star) + ': ' + r.name)}">${svg('star')}</button>
      ${safeHref(r.href) ? `<a class="mwp-act" href="${esc(safeHref(r.href))}" target="_blank" rel="noopener" title="${esc(S.newTab)}" aria-label="${esc(S.newTab + ': ' + r.name)}">${svg('tab', 'flip')}</a>` : ''}
    </li>`;
  }
  // highlight the query words inside a name (plain case-insensitive match on the shown text)
  function mark(/** @type {any} */ text, /** @type {any} */ toks) {
    const raw = String(text); const lower = raw.toLowerCase();
    /** @type {number[][]} */
    const hits = [];
    toks.forEach((/** @type {any} */ t) => { const i = lower.indexOf(t); if (i >= 0 && t) hits.push([i, i + t.length]); });
    if (!hits.length) return esc(raw);
    hits.sort((a, b) => a[0] - b[0]);
    let out = '', at = 0;
    for (const [a, b] of hits) { if (a < at) continue; out += esc(raw.slice(at, a)) + '<mark>' + esc(raw.slice(a, b)) + '</mark>'; at = b; }
    return out + esc(raw.slice(at));
  }
  const isFolded = (/** @type {string} */ key, /** @type {any} */ o) => !o.noFold && ui.folded.has(key) && !ui.q;
  function section(/** @type {any} */ key, /** @type {any} */ title, /** @type {string[]} */ items, /** @type {any} */ o) {
    const folded = isFolded(key, o);
    const extra = o.extra || '';
    return `<section class="mwp-sec${o.cls ? ' ' + o.cls : ''}" data-sec="${esc(key)}">
      <div class="mwp-sechead">${o.noFold ? `<span class="mwp-group static">${esc(title)}</span>`
        : `<button type="button" class="mwp-group" data-fold="${esc(key)}" aria-expanded="${!folded}">${svg('fold', 'mwp-chev flip')}<span>${esc(title)}</span></button>`}
        ${o.count != null ? `<span class="mwp-gcount">${esc(o.count)}</span>` : ''}${extra}</div>
      ${folded ? '' : `<ul role="list">${items.join('')}</ul>`}
    </section>`;
  }

  /** what the list shows now (sections and their clinics), without drawing it */
  function renderList() {
    reindex();
    const S = L(), multi = st.mode === 'multi';
    const keep = (/** @type {any} */ r) => r && (ui.filter !== 'open' || !r.off) && (ui.filter !== 'fav' || ui.fav.includes(r.id));
    /** @type {typeof plan.secs} */
    const secs = [];
    const add = (/** @type {string} */ key, /** @type {string} */ title, /** @type {any[]} */ items, /** @type {any} */ o, rowOf = (/** @type {any} */ r) => row(r)) => {
      if (items.length) secs.push({ key, title, items, rowOf, o });
    };
    let pre = '', shown = 0;
    if (ui.q) {
      const toks = norm(ui.q).split(' ').filter(Boolean);
      const gName = new Map(st.groups.map(g => [g.id, g.name]));
      const hits = /** @type {Array<[PickerResource, number]>} */ (st.resources.filter(keep).map(r => [r, score(index.get(r.id), toks)])).filter(x => x[1] > 0)
        .sort((a, b) => b[1] - a[1] || /** @type {number} */ (rank.get(a[0].id)) - /** @type {number} */ (rank.get(b[0].id)));
      shown = hits.length;
      const rawToks = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
      add('results', S.results(hits.length), hits.map(h => h[0]), { noFold: true },
        r => row(r, { toks: rawToks, where: (r.groups || []).map((/** @type {any} */ g) => gName.get(g)).filter(Boolean)[0] }));
    } else {
      if (multi && ui.filter === 'all') {
        const on = st.selection.map(id => byId.get(id)).filter(Boolean);
        pre = `<section class="mwp-sec mwp-onscreen"><div class="mwp-sechead"><span class="mwp-group static">${esc(S.onScreen(on.length, st.limit))}</span>
          ${on.length > 1 ? `<button type="button" class="mwp-link" data-clear>${esc(S.clear)}</button>` : ''}</div>
          <ul role="list">${on.map(r => `<li class="mwp-chip${r.id === st.active ? ' home' : ''}" data-s="--rc:${esc(r.color || 'var(--mw-accent)')}"><i aria-hidden="true"></i><span>${esc(r.short || r.name)}</span>
            ${r.id === st.active ? `<small>${esc(S.home)}</small>` : `<button type="button" data-remove="${esc(r.id)}" title="${esc(S.remove(r.name))}" aria-label="${esc(S.remove(r.name))}">${svg('x')}</button>`}</li>`).join('')}</ul></section>`;
      }
      const favs = ui.fav.map((/** @type {any} */ id) => byId.get(id)).filter(keep);
      if (ui.filter === 'fav') { shown = favs.length; add('fav', S.fav, favs, { noFold: true, count: favs.length }); }
      else {
        if (favs.length) add('fav', S.fav, favs, { count: favs.length });
        if (ui.filter === 'all' && !multi) {
          const rec = ui.recent.filter((/** @type {any} */ id) => id !== st.active && !ui.fav.includes(id)).map((/** @type {any} */ id) => byId.get(id)).filter(Boolean);
          add('recent', S.recent, rec, {});
        }
        for (const g of st.groups) {
          const items = (byGroup.get(g.id) || []).filter(keep);
          if (!items.length) continue;
          shown += items.length;
          let extra = '', /** @type {number|string} */ count = items.length;
          if (multi) {
            const n = items.filter(r => st.selection.includes(r.id)).length;
            count = `${n}/${items.length}`;
            const removable = items.some(r => st.selection.includes(r.id) && r.id !== st.active);
            const addable = items.some(r => !st.selection.includes(r.id)) && st.selection.length < st.limit;
            extra = removable ? `<button type="button" class="mwp-link" data-gall="${esc(g.id)}" data-on="0">${esc(S.removeAll)}</button>`
              : addable ? `<button type="button" class="mwp-link" data-gall="${esc(g.id)}" data-on="1">${esc(S.addAll)}</button>` : '';
          }
          add('g:' + g.id, g.name, items, { count, extra });
        }
      }
    }
    const empty = shown ? '' : `<div class="mwp-empty"><b>${esc(ui.filter === 'fav' && !ui.q ? S.noFav : S.none)}</b>${ui.filter === 'fav' && !ui.q ? '' : `<span>${esc(S.noneHint)}</span>`}</div>`;
    plan = { pre, secs, empty };
    budget = PAGE;
    paintList();
    if (ui.q) live.textContent = S.results(shown);
  }
  /** draw the plan, at most `budget` clinic rows; a "Show more" button ends a cut list */
  function paintList() {
    let left = budget, html = plan.pre, rest = 0;
    for (const sec of plan.secs) {
      const folded = isFolded(sec.key, sec.o);
      if (left <= 0) { if (!folded) rest += sec.items.length; continue; }
      const take = folded ? [] : sec.items.slice(0, left);
      left -= take.length;
      if (!folded) rest += sec.items.length - take.length;
      html += section(sec.key, sec.title, take.map(sec.rowOf), sec.o);
    }
    if (rest) html += `<div class="mwp-more"><button type="button" class="mwp-link" data-more>${esc(L().more(rest))}</button></div>`;
    setHTML(listEl, html + plan.empty);
  }
  /** draw the next page; keeps the scroll position, focus moves with the caller */
  function more() {
    if (!listEl.querySelector('[data-more]')) return false;
    const top = listEl.scrollTop;
    budget += PAGE * 4;
    paintList();
    listEl.scrollTop = top;
    return true;
  }
  function render() { reindex(); chrome(); renderList(); }

  // ---- state changes
  function setOpen(/** @type {any} */ on, /** @type {any} */ focus = false) {
    on = !!on; if (on === ui.open) { if (on && focus) input.focus(); return; }
    ui.open = on; save(); chrome();
    if (on && focus) input.focus();
    call('onOpenChange', on);
  }
  function pick(/** @type {any} */ id) {
    const r = byId.get(id); if (!r) return;
    if (st.mode === 'multi') {
      if (id === st.active) return;
      if (!st.selection.includes(id) && st.selection.length >= st.limit) { live.textContent = L().full(st.limit); call('onFull', st.limit); return; }
      call('onToggle', id);
    } else {
      // the clinic being left goes to Recent too, so one click brings it back
      const prevId = st.active && st.active !== id ? [st.active] : [];
      ui.recent = [id].concat(prevId, ui.recent.filter((/** @type {any} */ x) => x !== id && prevId.indexOf(x) < 0)).slice(0, opts.recentMax || 5); save();
      if (id !== st.active) call('onPick', id);
      if (overlay()) setOpen(false);
    }
  }
  function groupAll(/** @type {any} */ gid, /** @type {any} */ on) {
    const ids = st.resources.filter(r => (r.groups || []).includes(gid) && (ui.filter !== 'open' || !r.off)).map(r => r.id);
    let next;
    if (on) { next = st.selection.slice(); for (const id of ids) if (!next.includes(id) && next.length < st.limit) next.push(id); }
    else next = st.selection.filter(id => id === st.active || !ids.includes(id));
    call('onSelect', next);
  }
  function star(/** @type {any} */ id) {
    ui.fav = ui.fav.includes(id) ? ui.fav.filter((/** @type {any} */ x) => x !== id) : ui.fav.concat(id);
    save(); call('onFavouritesChange', ui.fav.slice()); chrome(); renderList();
    const b = listEl.querySelector(`[data-star="${CSS.escape(id)}"]`); if (b) b.focus();
  }

  // ---- events: delegated on the root, registered once
  // a list of a few hundred rows re-renders in about a millisecond, so search runs on every key
  function onInput() { ui.q = input.value.trim(); renderList(); }
  function onClick(/** @type {any} */ e) {
    const t = e.target.closest('button, a'); if (!t || !rootEl.contains(t)) return;
    if (t.dataset.act === 'toggle') return setOpen(!ui.open);
    if (t.dataset.act === 'search') return setOpen(true, true);
    if (t.dataset.filter) { ui.filter = t.dataset.filter; chrome(); renderList(); return; }
    if (t.dataset.fold) { const k = t.dataset.fold; ui.folded.has(k) ? ui.folded.delete(k) : ui.folded.add(k); save(); renderList(); const b = listEl.querySelector(`[data-fold="${CSS.escape(k)}"]`); if (b) b.focus(); return; }
    if (t.dataset.star) return star(idOf(t.dataset.star));
    if (t.dataset.remove) return call('onToggle', idOf(t.dataset.remove));
    if (t.dataset.gall) return groupAll(keyGroup.has(t.dataset.gall) ? keyGroup.get(t.dataset.gall) : t.dataset.gall, t.dataset.on === '1');
    if (t.hasAttribute('data-clear')) return call('onSelect', st.active ? [st.active] : []);
    if (t.hasAttribute('data-more')) { const n = listEl.querySelectorAll('.mwp-row').length; more(); const r = /** @type {HTMLElement|undefined} */ (listEl.querySelectorAll('.mwp-row')[n]); if (r) r.focus(); return; }
    if (t.dataset.id) return pick(idOf(t.dataset.id));
  }
  // arrow keys move between rows and group headers; Escape clears the search, then closes
  function onKey(/** @type {any} */ e) {
    const focusables = () => [input, ...listEl.querySelectorAll('.mwp-row, .mwp-group[data-fold]')];
    if (e.key === 'Escape') {
      if (ui.q) { ui.q = ''; input.value = ''; renderList(); input.focus(); e.stopPropagation(); return; }
      if (overlay() && ui.open) { setOpen(false); e.stopPropagation(); }
      return;
    }
    if (e.target === input && e.key === 'Enter') { const first = listEl.querySelector('.mwp-row'); if (first) { e.preventDefault(); pick(idOf(/** @type {string} */ (first.dataset.id))); } return; }
    if (!/^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return;
    if (e.target === input && (e.key === 'Home' || e.key === 'End')) return;
    let f = focusables(); const i = f.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault();
    // End, or ArrowDown on the last drawn row: draw the rest first (End) or the next page
    if ((e.key === 'End' && listEl.querySelector('[data-more]')) || (e.key === 'ArrowDown' && i === f.length - 1 && more())) {
      if (e.key === 'End') { budget = Infinity; paintList(); }
      f = focusables();
    }
    const j = e.key === 'Home' ? 1 : e.key === 'End' ? f.length - 1 : Math.max(0, Math.min(f.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    f[j].focus(); if (f[j].scrollIntoView) f[j].scrollIntoView({ block: 'nearest' });
  }
  // overlay mode: a click outside closes the panel, as the old drawer did
  function onDocDown(/** @type {any} */ e) { if (overlay() && ui.open && !rootEl.contains(e.target)) setOpen(false); }
  const onMq = () => chrome();
  // near the end of the drawn rows: draw the next page (one check per frame)
  let scrollQueued = false;
  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; if (listEl.scrollTop + listEl.clientHeight > listEl.scrollHeight - 300) more(); });
  }
  listEl.addEventListener('scroll', onScroll, { passive: true });
  input.addEventListener('input', onInput);
  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onDocDown, true);
  if (mq) (mq.addEventListener ? mq.addEventListener('change', onMq) : mq.addListener(onMq));

  return {
    /**
     * **UPDATE FROM THE HOST**
     * @param {any} next  any of:
     *   mode ('single'|'multi'), active (id), selection (ids, multi), limit (max columns),
     *   resources [{ id, name, short?, alt?, keywords?, groups:[gid], color?, meta?,
     *                badges?:[{text,tone}], off?, offLabel?, href? }],
     *   groups [{ id, name }], strings (partial, merged over the defaults)
     */
    update(next) {
      next = next || {};
      st = Object.assign({}, st, next, { strings: Object.assign({}, STRINGS, next.strings || {}) });
      render();
    },
    setOpen, toggle: () => setOpen(!ui.open), isOpen: () => ui.open,
    focusSearch() { setOpen(true, true); input.focus(); input.select(); },
    favourites: () => ui.fav.slice(),
    destroy() {
      input.removeEventListener('input', onInput); rootEl.removeEventListener('click', onClick); rootEl.removeEventListener('keydown', onKey);
      listEl.removeEventListener('scroll', onScroll);
      document.removeEventListener('pointerdown', onDocDown, true);
      if (mq) (mq.removeEventListener ? mq.removeEventListener('change', onMq) : mq.removeListener(onMq));
      rootEl.innerHTML = ''; rootEl.classList.remove('mwp', 'open', 'collapsed', 'overlay');
    }
  };
}
