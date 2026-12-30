// @ts-check
/**
 * Mawid scheduler: time-grid view (day, work week, week, multi-clinic day)
 *
 * Draws what the headless engine knows: a time scale, one header cell and one column per
 * engine column (a day in single mode, a clinic in multi mode), availability and blocked
 * time as one element per block (colour as a CSS variable, never an injected <style>),
 * seat pips per slot, capsules (src/render/capsules.js) with overlap lanes and +N stacks,
 * and the now line / past veil. Ported from the approved design prototype.
 *
 * How it stays fast:
 *   - every change is batched into one animation frame (render/dom createScheduler);
 *   - store changes name the resource-days they touched, so only those columns are redrawn;
 *   - capsule elements are kept by id and replaced only when their markup changed, so an
 *     unchanged appointment keeps its node (and focus) across reloads;
 *   - the skeleton (scale, column shells) is rebuilt only when its signature changes
 *     (columns, hours, slot size, language, theme).
 *
 * The interaction layer (src/interaction) uses `view.ui`: a layout snapshot taken once per
 * gesture for hit-testing, the scroll position, element lookup, per-appointment marks
 * (dragging, pinned) and the live region. Gestures draw their own overlays inside columns.
 *
 * @module mawid/views/timegrid
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { axisUnit } from '../core/modes.js';
import { pack, stacks, slotAt, usageAt } from '../core/layout.js';
import { esc, createScheduler, fromHTML, setHTML } from '../render/dom.js';
import * as Capsules from '../render/capsules.js';
import * as Debug from '../core/debug.js';
import { icon } from '../render/icons.js';
import { pack as langPack } from '../i18n/index.js';

/** @typedef {import('../core/store.js').EventRecord} EventRecord */
/** @typedef {{ rec: any, s: number, e: number }} Item */
/** @typedef {{ key: string, day: string, resourceId: any }} Column */

/** @typedef {{ key: string, html: string, open: string, inner: string, top: number, bot: number }} Want */
/**
 * one column in a layout snapshot (client coordinates at snapshot time)
 * @typedef {{ key: string, day: string, resourceId: any, d0: number, step: number, left: number, right: number, el: HTMLElement }} SnapCol
 * @typedef {{ cols: SnapCol[], top: number, scrollTop: number, scrollLeft: number, body: DOMRect, g: Geometry }} Snapshot
 *   top: the grid's client top at snapshot time; with the scroll since then, y = clientY - top + (scroll now - scrollTop)
 * @typedef {{ cs: Column[], unit: number, H: number, first: number, last: number, multi: boolean, y: (m: number) => number }} Geometry
 * @typedef {{
 *   snapshot(): Snapshot, scroll(): {top: number, left: number}, scrollBy(dy: number): number,
 *   body: HTMLElement, grid: HTMLElement, colEl(key: string): HTMLElement|null, capEl(id: any): HTMLElement|null,
 *   mark(id: any, cls: string|null): void, collapse(): boolean, announce(text: string): void,
 *   geometry(): Geometry, fmt(): any, L(): any, capsuleCtx(rid: any, height: number): any, stepOf(rid: any): number,
 *   onSkeleton: (() => void)|null, scrollToMinutes(m: number): void, capsuleOf(rec: any): any, loc(hij: boolean): string
 * }} ViewUI
 */

const CAP_PIPS_MAX = 3;      // up to three places: one dot each; more: "2/5" (mockup)

/**
 * **A COLOUR FOR CSS**
 * @description Accepts a CSS string, or a `{ r, g, b }` object (as some backends send colours),
 *   and returns '' for anything else, so a bad value never breaks the inline style.
 * @param {*} c
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function cssColor(c) {
  if (typeof c === 'string') return /^[#a-z0-9(),.%\s/-]+$/i.test(c) ? c : '';
  if (c && typeof c === 'object' && [c.r, c.g, c.b].every(v => Number.isFinite(+v))) return `rgb(${+c.r},${+c.g},${+c.b})`;
  return '';
}

/**
 * **CREATE THE TIME-GRID VIEW**
 * @description Mounts into `root` and follows the engine through its events. The engine
 *   stays the single source of truth; the view keeps only DOM bookkeeping.
 * @param {HTMLElement} root  the instance element (.mawid): attributes, tokens, state classes
 * @param {any} engine        a createEngine() instance
 * @param {HTMLElement} [mount=root]  where the grid is drawn (the shell gives `.mw-view`)
 * @return {{ render(): void, flush(): void, invalidate(keys?: string[]): void, destroy(): void, readonly stats: {frames: number, columns: number, capsules: number}, ui: ViewUI }}
 * @author Alaaldeen Hammad
 */
export function createTimeGrid(root, engine, mount = root) {
  const doc = root.ownerDocument;
  mount.innerHTML = '<div class="mw-loading" aria-hidden="true"></div><div class="mw-head"></div><div class="mw-body" tabindex="-1"><div class="mw-grid"></div></div><div class="mw-sr" aria-live="polite"></div>';
  const head = /** @type {HTMLElement} */ (mount.querySelector('.mw-head'));
  const body = /** @type {HTMLElement} */ (mount.querySelector('.mw-body'));
  const grid = /** @type {HTMLElement} */ (mount.querySelector('.mw-grid'));

  /** column key → DOM bookkeeping */
  /** @type {Map<string, {col: Column, el: HTMLElement, bg: HTMLElement, evs: HTMLElement, now: HTMLElement, headEl: HTMLElement, bgHtml: string, headHtml: string, nowHtml: string, caps: Map<string, {el: Element, html: string, inner: string, top: number, bot: number, full: boolean}>}>} */
  const cols = new Map();
  /** @type {Set<string>} */
  const dirty = new Set();
  /** expanded +N stacks (keys carry the resource, so they survive a mode switch) */
  const expanded = new Set();
  let skeleton = '';
  let allDirty = true;
  let scrolled = false;
  let scaleNow = /** @type {HTMLElement|null} */ (null);
  const stats = { frames: 0, columns: 0, capsules: 0 };

  /** @type {{top: number, bot: number}|null} */
  let win = null;
  /** viewport height and scroll position, from the ResizeObserver and scroll events (0 = unknown) */
  let viewH = 0, viewTop = 0, viewLeft = 0;
  /** extra classes per appointment id, set by the interaction layer (dragging, pinned) */
  /** @type {Map<any, string>} */
  const marks = new Map();
  /** @type {(() => void)|null} */
  let onSkeleton = null;
  const frame = createScheduler(paint);
  const filler = createScheduler(fillNear);
  const schedule = () => frame.schedule();
  const all = () => { allDirty = true; epoch++; schedule(); };
  /**
   * capsule markup memo: id → markup, reused while the record (frozen, replaced on every change),
   * its timespan, its geometry and the render epoch (options, language…) are the same.
   * A one-event change then renders one capsule, not the whole column (target S3).
   * @type {Map<any, {rec: any, ts: any, sig: string, epoch: number, html: string, open: string, inner: string}>}
   */
  const memo = new Map();
  let epoch = 0;

  // ---------- engine → view ----------
  const offs = [
    engine.on('dataChange', (/** @type {any} */ c) => {
      if (c.resources) { allDirty = true; }
      for (const k of c.days) { const i = k.lastIndexOf('|'); dirty.add(k.slice(i + 1) + '~' + k.slice(0, i)); }
      schedule();
    }),
    engine.on('configChange', all),
    engine.on('modeChange', all),
    engine.on('selectionChange', all),
    engine.on('resourceChange', all),
    engine.on('resourcesChange', all),
    engine.on('dateChange', all),
    engine.on('viewChange', all),
    engine.on('loadingChange', (/** @type {boolean} */ on) => root.classList.toggle('is-loading', on)),
    // Phase 5: columns whose data failed to load are marked in place (class toggle, no repaint)
    engine.on('loadError', (/** @type {{keys?: string[]}} */ p) => markLoad(p.keys)),
    engine.on('load', (/** @type {{keys?: string[]}} */ p) => markLoad(p.keys)),
    // a change waiting for the server shows as pending; redraw its column when that changes
    engine.on('pendingChange', (/** @type {{id: any}} */ p) => touch(p.id))
  ];
  /**
   * set the `failed` class of the on-screen columns of these resource-days from their load state
   * @param {string[]|undefined} keys  'rid|YYYY-MM-DD'
   */
  function markLoad(keys) {
    if (!keys) return;
    for (const k of keys) {
      const i = k.lastIndexOf('|');
      const ck = k.slice(i + 1) + '~' + k.slice(0, i);
      const st = cols.get(ck);
      if (st) { setFailed(st); dirty.add(ck); }         // the header chip depends on the state too
    }
    schedule();
  }
  /** @param {any} st */
  function setFailed(st) {
    const f = engine.dayState(st.col.resourceId, st.col.day) === 'failed';
    if (st.el.classList.contains('failed') !== f) st.el.classList.toggle('failed', f);
  }
  /** mark the column of one appointment for redraw */
  function touch(/** @type {any} */ id) {
    const r = engine.events.get(id);
    if (!r) return;
    dirty.add(D.dayKey(D.toWall(r.start)) + '~' + r.resourceId);
    schedule();
  }

  // stacks open in place on click, Enter or Space
  const onStack = (/** @type {Event} */ ev) => {
    const t = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest('[data-stack]'));
    if (!t) return;
    if (ev.type === 'keydown') { const k = /** @type {KeyboardEvent} */ (ev).key; if (k !== 'Enter' && k !== ' ') return; ev.preventDefault(); }
    expanded.add(/** @type {string} */ (t.dataset.stack));
    const ck = /** @type {HTMLElement} */ (t.closest('.mw-col')).dataset.key;
    if (ck) { dirty.add(ck); schedule(); frame.flush(); }
    const first = grid.querySelector(`.mw-col[data-key="${cssEsc(ck || '')}"] .mw-ev`);
    if (first) /** @type {HTMLElement} */ (first).focus();
  };
  grid.addEventListener('click', onStack);
  grid.addEventListener('keydown', onStack);
  // the header follows the body when columns overflow sideways
  const onScroll = () => { head.scrollLeft = viewLeft = body.scrollLeft; viewTop = body.scrollTop; filler.schedule(); };
  body.addEventListener('scroll', onScroll, { passive: true });
  /** @type {ResizeObserver|null} */
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(en => { viewH = en[0] ? en[0].contentRect.height : body.clientHeight; gutterDone = false; syncGutter(); gutterDone = true; filler.schedule(); }) : null;
  if (ro) ro.observe(body);
  // now line: once a minute, only the now layers (a new day redraws everything)
  let lastDay = '';
  const tick = setInterval(() => { const d = D.dayKey(now()); if (d !== lastDay) all(); else paintNow(); }, 30000);

  // ---------- helpers ----------
  const now = () => { const f = engine.get('now'); return D.toWall(f ? f() : new Date()); };
  const locBase = () => String(engine.get('locale')).split('-u-')[0];
  /** a locale tag with the digit system (and the Hijri calendar when asked) */
  const loc = (/** @type {boolean} */ hij) => D.intlTag(locBase(), `${hij ? 'ca-islamic-umalqura-' : ''}nu-${engine.get('digits')}`);
  const L = () => langPack(locBase());
  /** formatters for the current language and digits, rebuilt only when those change */
  let fmtKey = '';
  /**
   * @typedef {{ time(w: number): string, parts(w: number): {hh: string, mm: string}, num(n: number): string,
   *   dow(w: number): string, dayNum(w: number): string, dayLabel(w: number, year?: boolean): string,
   *   month(w: number, year?: boolean): string, dayMonth(w: number, year?: boolean): string }} Fmt
   */
  /** @type {Fmt} */
  let fmt = /** @type {any} */ (null);
  /**
   * **FORMATTERS FOR THE CURRENT LANGUAGE AND DIGITS**
   * @description Packs with name tables (en, ar) are written directly: no Intl on the first
   *   paint (the first Intl.DateTimeFormat costs ~26 ms on a slow PC). Other languages use Intl.
   *   Rebuilt only when the language or digits change.
   * @return {Fmt}
   * @author Alaaldeen Hammad
   */
  function formatters() {
    const k = loc(false);
    if (k === fmtKey) return fmt;
    fmtKey = k;
    const lp = L();
    const arab = engine.get('digits') === 'arab';
    const dg = (/** @type {string} */ x) => (arab ? D.digits(x, 'arab') : x);
    const p2 = (/** @type {number} */ x) => (x < 10 ? '0' : '') + x;
    if (lp.days && lp.daysLong && lp.months) {
      const days = lp.days, long = lp.daysLong, months = lp.months;
      const at = (/** @type {number} */ w) => new Date(w);
      fmt = {
        time: w => { const d = at(w); return dg(p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes())); },
        parts: w => { const d = at(w); return { hh: dg(p2(d.getUTCHours())), mm: dg(p2(d.getUTCMinutes())) }; },
        num: n => (Math.abs(n) < 1000 ? dg(String(n)) : new Intl.NumberFormat(k).format(n)),
        dow: w => days[at(w).getUTCDay()],
        dayNum: w => dg(String(at(w).getUTCDate())),
        dayLabel: (w, year) => { const d = at(w); return `${long[d.getUTCDay()]}${lp.dir === 'rtl' ? '' : ','} ${dg(String(d.getUTCDate()))} ${months[d.getUTCMonth()]}${year ? ' ' + dg(String(d.getUTCFullYear())) : ''}`; },
        // shell: titles and the mini calendar
        month: (w, year) => { const d = at(w); return months[d.getUTCMonth()] + (year ? ' ' + dg(String(d.getUTCFullYear())) : ''); },
        dayMonth: (w, year) => { const d = at(w); return `${dg(String(d.getUTCDate()))} ${months[d.getUTCMonth()]}${year ? ' ' + dg(String(d.getUTCFullYear())) : ''}`; }
      };
      return fmt;
    }
    const tf = D.intl(k, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const nf = new Intl.NumberFormat(k);
    fmt = {
      time: w => tf.format(w),
      parts: w => {
        const p = tf.formatToParts(w);
        return { hh: (p.find(x => x.type === 'hour') || { value: '' }).value, mm: (p.find(x => x.type === 'minute') || { value: '' }).value };
      },
      num: n => nf.format(n),
      dow: w => D.intl(k, { weekday: 'short' }).format(w),
      dayNum: w => D.intl(k, { day: 'numeric' }).format(w),
      dayLabel: (w, year) => D.intl(k, year ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long' }).format(w),
      month: (w, year) => D.intl(k, year ? { month: 'long', year: 'numeric' } : { month: 'long' }).format(w),
      dayMonth: (w, year) => D.intl(k, year ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' }).format(w)
    };
    return fmt;
  }
  const stepOf = (/** @type {any} */ rid) => { const r = engine.resources.get(rid); return (r && r.slotMinutes) || engine.get('timeStep'); };
  const theme = () => Capsules.resolveTheme(engine.get('capsuleTheme'), msg => engine.get('dev') && console.warn('[mawid] ' + msg));

  /** the shared clock: one slot length for the axis (multi mode: the finest that fits every clinic) */
  function unitFor(/** @type {Column[]} */ cs) {
    if (engine.mode === 'multi') return axisUnit(cs.map(c => stepOf(c.resourceId)));
    return stepOf(engine.resources.active ?? (cs[0] && cs[0].resourceId));
  }

  /** current geometry, read once per frame
   * @return {Geometry} */
  function geometry() {
    const cs = /** @type {Column[]} */ (engine.columns());
    const unit = unitFor(cs);
    const H = engine.get('slotHeight');
    const first = engine.get('firstHour') * 60, last = engine.get('lastHour') * 60;
    return { cs, unit, H, first, last, multi: engine.mode === 'multi', y: (/** @type {number} */ m) => (m - first) / unit * H };
  }

  // ---------- paint ----------
  function paint() {
    if (engine.isDestroyed) return;
    const t0 = engine.get('dev') ? Debug.now() : -1;
    stats.frames++;
    formatters();
    const g = geometry();
    const n = now();
    lastDay = D.dayKey(n);
    applyRoot();
    const sig = JSON.stringify([g.cs.map(c => c.key), g.unit, g.H, g.first, g.last, engine.get('locale'), engine.get('digits'), engine.get('hijri'), engine.get('hijriAdjust'), engine.get('view'), engine.mode, lastDay, engine.resources.active]);
    if (sig !== skeleton) { buildSkeleton(g); skeleton = sig; allDirty = true; epoch++; memo.clear(); }
    // first view: scroll to the opening hours before the columns are filled, so the layout this
    // forces covers only the empty skeleton and the first picture already shows the right hours
    if (!scrolled) scrollToStart(g);
    readWindow();
    const todo = allDirty ? Array.from(cols.keys()) : Array.from(dirty).filter(k => cols.has(k));
    allDirty = false; dirty.clear();
    for (const k of todo) paintColumn(/** @type {any} */ (cols.get(k)), g, n);
    paintNow(g, n);
    stats.columns += todo.length;
    if (t0 >= 0) Debug.mark('', 'mawid:paint', t0);
    // the gutter read waits for the next frame, so painting never forces a second layout
    if (!gutterDone) afterFrame(() => { if (!gutterDone) { syncGutter(); gutterDone = true; } });
  }
  let gutterDone = false;
  /** run after the browser has drawn the current frame */
  const afterFrame = (/** @type {() => void} */ fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(() => { if (!engine.isDestroyed) fn(); }, 0)) : setTimeout(fn, 0));

  /**
   * root attributes: language, direction, theme, brand tokens. Runs on every paint, so it writes
   * only what changed: rewriting `dir`/`lang` or a custom property on the root, even with the same
   * value, can make the browser restyle the whole grid (a 25 ms+ long task on a busy week).
   */
  /** custom properties set from the `tokens` option, to remove the ones a later value drops */
  let tokenSet = new Set();
  function applyRoot() {
    const lp = L();
    const dir = engine.get('dir') === 'auto' ? lp.dir : engine.get('dir');
    const attr = (/** @type {string} */ n, /** @type {string} */ v) => { if (root.getAttribute(n) !== v) root.setAttribute(n, v); };
    const prop = (/** @type {string} */ n, /** @type {string} */ v) => { if (root.style.getPropertyValue(n) !== v) root.style.setProperty(n, v); };
    attr('dir', dir);
    attr('lang', locBase());
    attr('data-theme', String(engine.get('theme')));
    attr('data-capsule', theme());
    attr('data-mode', engine.mode);
    prop('--mw-slot-h', engine.get('slotHeight') + 'px');
    const tk = engine.get('tokens') || {};
    /** @type {Set<string>} */
    const now = new Set();
    for (const k of Object.keys(tk)) { const n = '--mw-' + k.replace(/^--mw-/, ''); now.add(n); prop(n, String(tk[k])); }
    // a token the new set leaves out goes back to the stylesheet value (brand switch)
    for (const n of tokenSet) if (!now.has(n)) root.style.removeProperty(n);
    tokenSet = now;
  }

  function template(/** @type {number} */ n, /** @type {boolean} */ multi) {
    const min = multi ? (n > 5 ? 150 : 190) : engine.get('view') === 'day' ? 260 : 120;
    return `var(--mw-scale-w) repeat(${n}, minmax(${min}px, 1fr))`;
  }

  /** scale, header cells and empty column shells */
  function buildSkeleton(/** @type {ReturnType<typeof geometry>} */ g) {
    const { cs, unit, H, first, last, multi, y } = g;
    head.style.gridTemplateColumns = grid.style.gridTemplateColumns = template(cs.length, multi);
    grid.style.height = (last - first) / unit * H + 'px';
    grid.style.setProperty('--mw-hour-h', H * 60 / unit + 'px');
    const day0 = cs.length ? D.toWall(cs[0].day) : D.dayStart(now());
    let scale = '';
    for (let m = first + unit; m <= last; m += unit) {
      const isHour = m % 60 === 0;
      if (!isHour && H < 30 && unit < 30) continue;
      if (multi && m % 30) continue;   // mixed slot lengths: the clock reads in half hours
      scale += `<span class="${isHour ? 'hour' : ''}" data-s="top:${y(m)}px">${esc(fmt.time(day0 + m * D.MINUTE))}</span>`;
    }
    const wd = engine.get('workDays');
    const active = engine.resources.active;
    const today = D.dayKey(now());
    let html = `<div class="mw-scale" aria-hidden="true">${scale}<span class="mw-scale-now"></span></div>`;
    let headHtml = '<div class="mw-head-cell"></div>';
    for (const c of cs) {
      const w = D.toWall(c.day);
      const res = engine.resources.get(c.resourceId);
      const step = stepOf(c.resourceId);
      const cls = ['mw-col', wd.includes(D.weekday(w)) ? '' : 'weekend', !multi && c.day === today ? 'today' : '', multi ? 'clinic-col' : '', multi && c.resourceId === active ? 'home' : '', engine.dayState(c.resourceId, c.day) === 'failed' ? 'failed' : ''].filter(Boolean).join(' ');
      const style = multi ? ` data-s="--cc:${esc(cssColor(res && res.color) || 'var(--mw-accent)')}"` : '';
      // today is only a tint and a bar on screen; a screen reader hears it in the day's name (R5)
      const label = multi ? (res ? res.name : String(c.resourceId)) : fmt.dayLabel(w) + (c.day === today ? `, ${L().shell.today}` : '');
      html += `<div class="${cls}" role="group" aria-label="${esc(label)}" data-key="${esc(c.key)}" data-day="${esc(c.day)}" data-rid="${esc(c.resourceId)}"${style}>`
        + `<div class="mw-lines"${multi ? ` data-s="--mw-slot-h:${step / unit * H}px"` : ''}></div><div class="mw-layer mw-bg"></div><div class="mw-layer mw-evs"></div><div class="mw-layer mw-nowlayer"></div></div>`;
      headHtml += `<div class="mw-head-cell" data-key="${esc(c.key)}"></div>`;
    }
    setHTML(grid, html);
    setHTML(head, headHtml);
    scaleNow = /** @type {HTMLElement} */ (grid.querySelector('.mw-scale-now'));
    cols.clear();
    gutterDone = false;
    const colEls = grid.querySelectorAll('.mw-col');
    const headEls = head.querySelectorAll('.mw-head-cell[data-key]');
    cs.forEach((c, i) => {
      const el = /** @type {HTMLElement} */ (colEls[i]);
      cols.set(c.key, {
        col: c, el, headEl: /** @type {HTMLElement} */ (headEls[i]),
        bg: /** @type {HTMLElement} */ (el.querySelector('.mw-bg')),
        evs: /** @type {HTMLElement} */ (el.querySelector('.mw-evs')),
        now: /** @type {HTMLElement} */ (el.querySelector('.mw-nowlayer')),
        bgHtml: '', headHtml: '', nowHtml: '', caps: new Map()
      });
    });
    /** @type {HTMLElement} */ (root.querySelector('.mw-sr')).textContent = cs.length ? label(cs, multi) : '';
    if (onSkeleton) onSkeleton();
  }

  /** what the live region reads after navigation */
  function label(/** @type {Column[]} */ cs, /** @type {boolean} */ multi) {
    const a = fmt.dayLabel(D.toWall(cs[0].day), true);
    return multi || cs.length === 1 ? a : `${a} – ${fmt.dayLabel(D.toWall(cs[cs.length - 1].day), true)}`;
  }

  /**
   * **DRAW ONE COLUMN**
   * @description Background (availability, blocked time, full slots, pips) as one string,
   *   capsules kept by id, header meter.
   */
  function paintColumn(/** @type {any} */ st, /** @type {ReturnType<typeof geometry>} */ g, /** @type {number} */ n) {
    const { unit, H, y, multi } = g;
    const c = st.col, rid = c.resourceId, d0 = D.toWall(c.day);
    const lp = L();
    const step = stepOf(rid), Hs = step / unit * H;
    const din = engine.dayInput(rid, d0);
    const rules = din.rules;
    const res = engine.resources.get(rid);
    const mins = (/** @type {number} */ w) => (w - d0) / D.MINUTE;

    // background
    let bg = '';
    let capacity = 0;
    const avail = din.timespans.filter((/** @type {Item} */ t) => t.rec.kind !== 'blocked').sort((/** @type {Item} */ a, /** @type {Item} */ b) => a.s - b.s);
    for (const t of avail) {
      const color = cssColor(t.rec.color) || cssColor(res && res.color) || 'var(--mw-accent)';
      const top = y(mins(t.s)), bot = y(mins(t.e));
      bg += `<div class="mw-avail${t.rec.kind === 'highlight' ? ' hl' : ''}" data-s="--c:${esc(color)};top:${top}px;height:${bot - top}px"${t.rec.label ? ` title="${esc(t.rec.label)}"` : ''}></div>`;
      if (t.rec.kind !== 'available') continue;
      for (let s = t.s; s < t.e; s += step * D.MINUTE) {
        const u = usageAt(s, din);
        const per = u.perSlot;
        capacity += per;
        const full = u.free === 0;
        const sy = y(mins(u.start)), sh = Math.min(Hs, y(mins(u.end)) - sy);
        if (full) bg += `<div class="mw-full" data-s="--c:${esc(color)};top:${sy}px;height:${sh}px"></div>`;
        if (per <= 0) continue;
        const pips = per <= CAP_PIPS_MAX
          ? Array.from({ length: per }, (_, i) => `<i class="${i < u.booked ? 'on' : ''}"></i>`).join('')
          : `<b>${esc(fmt.num(u.booked))}/${esc(fmt.num(per))}</b>`;
        bg += `<div class="mw-pips${full ? ' full' : ''}${per > CAP_PIPS_MAX ? ' wide' : ''}" data-s="--c:${esc(color)};top:${sy}px;height:${sh}px">${pips}</div>`;
      }
    }
    for (const t of din.timespans) {
      if (t.rec.kind !== 'blocked') continue;
      const top = y(mins(Math.max(t.s, d0))), bot = y(mins(Math.min(t.e, d0 + D.DAY)));
      bg += `<div class="mw-blocked" data-s="top:${top}px;height:${bot - top}px"${t.rec.label ? ` title="${esc(t.rec.label)}"` : ''}></div>`;
    }
    if (bg !== st.bgHtml) { setHTML(st.bg, bg); st.bgHtml = bg; }

    // capsules
    const th = theme();
    const items = /** @type {Item[]} */ (din.events.filter((/** @type {Item} */ it) => it.s >= d0 && it.s < d0 + D.DAY));
    const groups = stacks(items, { min: Capsules.THEMES[th].stack, step, dayKey: c.key, expanded });
    const flat = groups.map(x => (x.type === 'event' ? { rec: x.item.rec, s: x.item.s, e: x.item.e, g: x } : { rec: { id: 'stack:' + x.key }, s: x.s, e: x.e, g: x }));
    const lanes = pack(flat);
    const tpl = (engine.get('templates') || {}).capsule;
    const ctxBase = { theme: th, step, fmt, icon, L: { status: lp.status, ref: lp.ref, min: lp.min, patients: lp.patients, expand: lp.expand } };
    /** @type {Want[]} */
    const want = [];
    for (const it of flat) {
      const l = /** @type {{col: number, cols: number}} */ (lanes.get(it.rec.id));
      const top = y(mins(it.s));
      const h = (it.e - it.s) / D.MINUTE / unit * H;
      const wpct = `((100% - var(--mw-gutter)) / ${l.cols})`;
      const style = `top:${top + 1}px;height:${h - 2}px;inset-inline-start:calc(${wpct} * ${l.col} + 2px);width:calc(${wpct} - 4px)`;
      const ctx = { ...ctxBase, height: h - 2, style };
      if (it.g.type === 'stack') {
        const st2 = it.g;
        const input = { key: st2.key, start_date: st2.s, stack: st2.items.map(x => toCapsule(x, din, rules, n, tpl, res)) };
        want.push({ key: 's:' + st2.key, html: Capsules.renderStack(input, ctx), open: '', inner: '', top, bot: top + h });
        continue;
      }
      const fill = fillOf(it, n);
      const ts = slotAt(it.s, rules.step, din.timespans).timespan;
      const extra = (marks.get(it.rec.id) || '') + (engine.events.isPending(it.rec.id) ? ' is-pending' : '');
      const sig = `${style}|${fill}|${c.key}|${extra}`;
      const key = 'e:' + String(it.rec.id);
      const m = memo.get(it.rec.id);
      if (m && m.rec === it.rec && m.ts === ts && m.sig === sig && m.epoch === epoch) { want.push({ key, html: m.html, open: m.open, inner: m.inner, top, bot: top + h }); continue; }
      const p = Capsules.renderParts(toCapsule(it, din, rules, n, tpl, res, ts), { ...ctx, fill, extraClass: extra.trim() });
      const html = p.open + p.inner + '</div>';
      memo.set(it.rec.id, { rec: it.rec, ts, sig, epoch, html, open: p.open, inner: p.inner });
      want.push({ key, html, open: p.open, inner: p.inner, top, bot: top + h });
    }
    patchCapsules(st, want);

    // header cell
    const hh = headCell(c, din, rules, capacity, multi, n, lp, step, res);
    const hk = hh.cls + '\u0000' + hh.style + '\u0000' + hh.html;
    if (hk !== st.headHtml) { st.headEl.className = hh.cls; st.headEl.style.cssText = hh.style; setHTML(st.headEl, hh.html); st.headHtml = hk; }
  }

  /**
   * **KEYED PATCH OF ONE COLUMN'S CAPSULES**
   * @description Keeps elements whose markup did not change, inserts or replaces the rest in
   *   order. Capsules far from the visible window are drawn as their shell only (see `near`);
   *   fillNear() adds their content when they scroll close.
   * @param {any} st
   * @param {Want[]} want
   * @author Alaaldeen Hammad
   */
  function patchCapsules(st, want) {
    const caps = st.caps;
    const dom = (/** @type {Want} */ w) => (!w.open || near(w) ? w.html : w.open + '</div>');
    const entry = (/** @type {Element} */ el, /** @type {Want} */ w) => ({ el, html: w.html, inner: w.inner, top: w.top, bot: w.bot, full: !w.open || near(w) });
    // a column drawn for the first time: one parse for all its capsules
    if (!caps.size) {
      setHTML(st.evs, want.map(dom).join(''));
      const kids = st.evs.children;
      want.forEach((w, i) => caps.set(w.key, entry(kids[i], w)));
      stats.capsules += want.length;
      return;
    }
    const keep = new Set(want.map(w => w.key));
    for (const [k, v] of caps) if (!keep.has(k)) { v.el.remove(); caps.delete(k); }
    let prev = /** @type {Element|null} */ (null);
    for (const w of want) {
      let cur = caps.get(w.key);
      if (!cur || cur.html !== w.html) {
        const el = fromHTML(dom(w));
        const hadFocus = cur && doc.activeElement === cur.el;
        if (cur) cur.el.replaceWith(el);
        cur = entry(el, w);
        caps.set(w.key, cur);
        if (hadFocus) /** @type {HTMLElement} */ (el).focus();
        stats.capsules++;
      } else if (!cur.full && near(cur)) fill(cur);
      const at = prev ? prev.nextElementSibling : st.evs.firstElementChild;
      if (at !== cur.el) st.evs.insertBefore(cur.el, at);
      prev = cur.el;
    }
  }

  /**
   * the part of the grid worth drawing in full: the visible rows plus a quarter screen each way.
   * Uses the size the ResizeObserver reported and the position scroll events reported, so
   * painting never reads layout; without a size yet (first frame, tests) everything is drawn.
   */
  function readWindow() {
    const vh = viewH;
    win = vh ? { top: viewTop - vh / 4, bot: viewTop + vh * 1.25 } : null;
  }
  const near = (/** @type {{top: number, bot: number}} */ r) => !win || (r.bot >= win.top && r.top <= win.bot);
  /** add a shell's content in place: same element, so focus and listeners stay */
  function fill(/** @type {any} */ cur) { setHTML(cur.el, cur.inner); cur.full = true; }
  /** after scrolling or resizing: fill the shells that came near */
  function fillNear() {
    if (engine.isDestroyed) return;
    readWindow();
    for (const st of cols.values()) for (const cur of st.caps.values()) if (!cur.full && near(cur)) fill(cur);
  }

  /**
   * engine event → capsule input. Generic by default; a host maps its own fields with
   * templates.capsule(event, { timespan, resource }) returning any capsule fields.
   */
  function toCapsule(/** @type {Item} */ it, /** @type {any} */ din, /** @type {any} */ rules, /** @type {number} */ n, /** @type {any} */ tpl, /** @type {any} */ res, /** @type {any} */ ts = slotAt(it.s, rules.step, din.timespans).timespan) {
    const r = it.rec;
    const ob = rules.isOverbook(r);
    /** @type {import('../render/capsules.js').CapsuleInput} */
    const cap = {
      id: r.id, start_date: it.s, end_date: it.e, text: r.title,
      ref: r.ref ?? (r.data && r.data.ref) ?? '',
      status: ob && r.status === 'scheduled' ? 'overbook' : r.status,
      accessLabel: ts && ts.rec.label ? ts.rec.label : '',
      color: ts && !ob ? cssColor(ts.rec.color) : '',
      readonly: !!r.readonly || !!engine.get('readonly'), movable: r.movable, exam: r.exam, kind: r.kind
    };
    return tpl ? Object.assign(cap, tpl(r, { timespan: ts ? ts.rec : null, resource: res, now: n })) : cap;
  }
  /** share of today's visit already elapsed (coin theme) */
  function fillOf(/** @type {Item} */ it, /** @type {number} */ n) {
    if (!D.isSameDay(it.s, n) || it.rec.status === 'noshow') return 0;
    return Math.round(Math.max(0, Math.min(1, (n - it.s) / (it.e - it.s))) * 100);
  }

  /** header cell for a column: day (single) or clinic (multi), then the day's meter */
  function headCell(/** @type {Column} */ c, /** @type {any} */ din, /** @type {any} */ rules, /** @type {number} */ capacity, /** @type {boolean} */ multi, /** @type {number} */ n, /** @type {any} */ lp, /** @type {number} */ step, /** @type {any} */ res) {
    const w = D.toWall(c.day);
    const today = D.dayStart(n);
    let booked = 0, ob = 0;
    for (const it of din.events) {
      if (it.s < w || it.s >= w + D.DAY) continue;
      if (rules.isOverbook(it.rec)) ob++;
      else if (rules.countsTowardSlot(it.rec)) booked++;
    }
    const hasHours = din.timespans.some((/** @type {Item} */ t) => t.rec.kind === 'available');
    let meta;
    if (hasHours) {
      const pct = capacity ? Math.min(100, Math.round(booked / capacity * 100)) : 0;
      const showOb = rules.allowOverbook || rules.overbookPerDay > 0 || ob > 0;
      meta = `<span class="mw-meter ${w < today ? 'done' : pct >= 85 ? 'hot' : ''}" role="meter" aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${booked}" aria-label="${esc(lp.booked(fmt.num(booked), fmt.num(capacity)))}"><i data-s="width:${pct}%"></i></span>`
        + `<span class="mw-count"><b>${esc(fmt.num(booked))}</b>/${esc(fmt.num(capacity))}</span>`
        + (showOb ? `<span class="chip ob ${ob >= rules.overbookPerDay ? 'full' : ''}">${esc(lp.ob(fmt.num(ob), Number.isFinite(rules.overbookPerDay) ? fmt.num(rules.overbookPerDay) : undefined))}</span>` : '');   // Infinity: no limit shown
    } else {
      // Phase 5: "no hours" only on data that was seen; a failed day says so, a loading day says nothing yet
      const ds = engine.dayState(c.resourceId, c.day);
      meta = ds === 'failed' ? `<span class="chip off failed">${esc(lp.notLoaded)}</span>`
        : ds === 'loaded' ? `<span class="chip off">${esc(multi ? lp.notOpen : lp.noHours)}</span>` : '';
    }
    meta = `<div class="mw-daymeta">${meta}</div>`;
    if (multi) {
      const home = c.resourceId === engine.resources.active;
      const name = res ? res.name : String(c.resourceId);
      return {
        cls: `mw-head-cell clinic${home ? ' home' : ''}`, style: `--cc:${cssColor(res && res.color) || 'var(--mw-accent)'}`,
        // open alone (single mode on this clinic) and remove (not for your own clinic); handled by the shell
        html: `<div class="mw-clinichead"><b title="${esc(name)}">${esc(res && res.shortName ? res.shortName : name)}</b>${home ? `<span class="chip home">${esc(lp.home)}</span>` : ''}`
          + `<button type="button" class="mw-open" data-mw-open="${esc(c.resourceId)}" aria-label="${esc(lp.openSingle(name))}" title="${esc(lp.openSingle(name))}">${icon('open', 'flip')}</button>`
          + (home ? '' : `<button type="button" class="mw-close" data-mw-remove="${esc(c.resourceId)}" aria-label="${esc(lp.removeClinic(name))}" title="${esc(lp.removeClinic(name))}">${icon('x')}</button>`) + '</div>'
          + `<div class="mw-clinicsub"><span class="chip">${esc(lp.slotLen(fmt.num(step)))}</span></div>${meta}`
      };
    }
    const hij = engine.get('hijri');
    // Hijri needs Intl (Umm al-Qura); only when it is switched on
    const hDate = w + engine.get('hijriAdjust') * D.DAY;
    const sub = hij === false ? '' : `<span class="hij">${esc(hij === 'primary' ? D.intl(loc(false), { day: 'numeric', month: 'short' }).format(w) : D.intl(loc(true), { day: 'numeric', month: 'short' }).format(hDate).replace(/\s?(AH|هـ)$/, ''))}</span>`;
    const main = hij === 'primary' ? D.intl(loc(true), { day: 'numeric' }).format(hDate) : fmt.dayNum(w);
    return {
      cls: `mw-head-cell${w === today ? ' today' : ''}${w < today ? ' past' : ''}`, style: '',
      html: `<div class="mw-dayname"><span class="dow">${esc(fmt.dow(w))}</span><span class="dnum">${esc(main)}</span>${sub}</div>${meta}`
    };
  }

  /** now line, past veil and the scale pill: cheap, runs on the timer too */
  function paintNow(/** @type {ReturnType<typeof geometry>} */ g = geometry(), /** @type {number} */ n = now()) {
    const style = engine.get('nowStyle');
    const m = D.minutesOfDay(n);
    const today = D.dayStart(n);
    const inHours = m >= g.first && m < g.last;
    const ny = g.y(Math.min(Math.max(m, g.first), g.last));
    const showsToday = g.cs.some(c => D.toWall(c.day) === today);
    for (const st of cols.values()) {
      const w = D.toWall(st.col.day);
      let html = '';
      if (style === 'veil') {
        if (w < today) html = '<div class="mw-veil" data-s="height:100%"></div>';
        else if (w === today) {
          html = `<div class="mw-veil" data-s="height:${ny}px"></div>`;
          if (inHours) html += `<div class="mw-now" data-s="top:${ny}px"></div><span class="mw-now-tag" aria-hidden="true" data-s="top:${ny}px">${esc(fmt.time(n))}</span>`;
        }
      } else if (style === 'line' && showsToday && inHours) {
        html = `<div class="mw-now${w === today ? '' : ' faint'}" data-s="top:${ny}px"></div>`;
      }
      if (html !== st.nowHtml) { setHTML(st.now, html); st.nowHtml = html; }
    }
    if (scaleNow) {
      const show = style !== 'none' && style !== 'veil' && showsToday && inHours;
      scaleNow.className = show ? 'mw-scale-now mw-now-pill' : 'mw-scale-now';
      scaleNow.style.top = ny + 'px';
      scaleNow.textContent = show ? fmt.time(n) : '';
    }
  }

  /** first view: scroll to the earliest opening hour (or now, when today is on screen) */
  function scrollToStart(/** @type {ReturnType<typeof geometry>} */ g) {
    viewH = body.clientHeight;   // the skeleton only: cheap
    if (!viewH) return;
    const n = now();
    let target = Infinity;
    for (const st of cols.values()) {
      for (const t of engine.timespans.query({ resourceId: st.col.resourceId, from: st.col.day, to: D.toWallString(D.toWall(st.col.day) + D.DAY) })) {
        target = Math.min(target, D.minutesOfDay(D.toWall(t.start)));
      }
    }
    if (target === Infinity) return;   // wait for data
    if (g.cs.some(c => D.toWall(c.day) === D.dayStart(n))) target = Math.max(target, D.minutesOfDay(n) - 60);
    body.style.scrollBehavior = 'auto';
    body.scrollTop = Math.max(0, g.y(target) - 8);
    viewTop = body.scrollTop;
    body.style.scrollBehavior = '';
    scrolled = true;
  }

  function syncGutter() { head.style.paddingInlineEnd = (body.offsetWidth - body.clientWidth) + 'px'; }

  root.classList.toggle('is-loading', !!engine.isLoading);   // the first load starts inside createEngine
  frame.schedule();

  /** @type {ViewUI} */
  const ui = {
    body, grid,
    /**
     * **LAYOUT SNAPSHOT FOR ONE GESTURE**
     * @description The only layout read of a gesture: column edges and the grid's top, taken
     *   at pointer-down. Moves then use the scroll position from scroll events, so dragging
     *   never forces a layout.
     */
    snapshot() {
      frame.flush();
      const g = geometry();
      const gr = grid.getBoundingClientRect();
      /** @type {SnapCol[]} */
      const out = [];
      for (const st of cols.values()) {
        const r = st.el.getBoundingClientRect();
        out.push({ key: st.col.key, day: st.col.day, resourceId: st.col.resourceId, d0: D.toWall(st.col.day), step: stepOf(st.col.resourceId), left: r.left, right: r.right, el: st.el });
      }
      viewTop = body.scrollTop; viewLeft = body.scrollLeft;
      return { cols: out, top: gr.top, scrollTop: viewTop, scrollLeft: viewLeft, body: body.getBoundingClientRect(), g };
    },
    scroll: () => ({ top: viewTop, left: viewLeft }),
    /** scroll the grid during a gesture (edge scrolling); returns the distance moved */
    scrollBy(dy) {
      const before = body.scrollTop;
      body.scrollTop = before + dy;
      viewTop = body.scrollTop;
      if (viewTop !== before) filler.schedule();
      return viewTop - before;
    },
    colEl: key => { const st = cols.get(key); return st ? st.el : null; },
    capEl(id) {
      for (const st of cols.values()) { const c = st.caps.get('e:' + String(id)); if (c) return /** @type {HTMLElement} */ (c.el); }
      return null;
    },
    mark(id, cls) {
      const prev = marks.get(id) || null;
      if (prev === (cls || null)) return;
      if (cls) marks.set(id, cls); else marks.delete(id);
      // switch the class on the drawn capsule in place: repainting its whole column at the start
      // of a drag costs a long task on a busy day. A later repaint draws it from `marks` anyway.
      const el = this.capEl(id);
      if (!el) { touch(id); return; }
      if (prev) el.classList.remove(...prev.split(' '));
      if (cls) el.classList.add(...cls.split(' '));
    },
    /** close every open +N stack; false when none was open */
    collapse() { if (!expanded.size) return false; expanded.clear(); all(); return true; },
    announce(text) {
      const sr = /** @type {HTMLElement} */ (root.querySelector('.mw-sr'));
      // the same text twice in a row is still read: clear first
      sr.textContent = '';
      sr.textContent = text;
    },
    geometry,
    fmt: formatters,
    /** Intl locale for this instance (`hij`: the Umm al-Qura calendar) */
    loc,
    L,
    stepOf,
    /** capsule render context, for drafts drawn by gestures */
    capsuleCtx(rid, height) {
      const lp = L();
      return { theme: theme(), step: stepOf(rid), fmt: formatters(), icon, height, L: { status: lp.status, ref: lp.ref, min: lp.min, patients: lp.patients, expand: lp.expand } };
    },
    /** what a capsule shows for this record (host template applied): cards and announcements use it */
    capsuleOf(rec) {
      const din = engine.dayInput(rec.resourceId, D.toWall(rec.start));
      const it = din.events.find((/** @type {Item} */ x) => x.rec === rec) || { rec, s: D.toWall(rec.start), e: D.toWall(rec.end) };
      return toCapsule(it, din, din.rules, now(), (engine.get('templates') || {}).capsule, engine.resources.get(rec.resourceId));
    },
    get onSkeleton() { return onSkeleton; },
    set onSkeleton(fn) { onSkeleton = fn; },
    scrollToMinutes(m) {
      const g = geometry();
      body.scrollTop = Math.max(0, g.y(m) - body.clientHeight / 3);
      viewTop = body.scrollTop;
      scrolled = true;
      filler.schedule();
    }
  };

  return {
    ui,
    render: all,
    flush: () => frame.flush(),
    invalidate(keys) { if (keys) keys.forEach(k => dirty.add(k)); else allDirty = true; schedule(); },
    destroy() {
      frame.cancel();
      filler.cancel();
      clearInterval(tick);
      offs.forEach(off => off());
      if (ro) ro.disconnect();
      grid.removeEventListener('click', onStack);
      grid.removeEventListener('keydown', onStack);
      body.removeEventListener('scroll', onScroll);
      cols.clear();
      memo.clear();
      marks.clear();
      onSkeleton = null;
      mount.innerHTML = '';
    },
    get stats() { return stats; }
  };
}

/** escape for a CSS attribute selector value */
function cssEsc(/** @type {string} */ s) { return s.replace(/["\\]/g, '\\$&'); }
