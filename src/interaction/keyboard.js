// @ts-check
/**
 * Mawid scheduler: keyboard (navigation, menus, cards)
 *
 * Slot cursor: one focusable element in the grid (the first tab stop). Arrows move it slot by
 * slot on the column's own slot grid (Up/Down) and between columns (Left/Right, mirrored in
 * RTL); Home/End go to the first/last slot of the hours. Enter opens the menu (menuOnClick)
 * or asks the host to create; Shift+F10 or the menu key open the menu. Its label reads the
 * time, the clinic (multi mode) and how full the slot is.
 *
 * On an appointment: Enter/Space open the menu (or pin the card), Shift+F10 / menu key the
 * menu, Delete removes it (beforeEventRemove first), Up/Down go to the previous/next one in
 * the column, Left/Right put the cursor at that time in the next column. Focus shows the
 * hover card, linked with aria-describedby.
 *
 * Anywhere in the instance (not in a form field): T today, D/W/F day/week/work week (single
 * mode), M switches mode (when enabled), PageUp/PageDown the previous/next period, Esc cancels
 * a gesture, then closes the menu or card, then the draft, then open stacks.
 *
 * @module mawid/interaction/keyboard
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { slotIn, recOf, inField } from './shared.js';

/**
 * **KEYBOARD FOR ONE INSTANCE**
 * @param {any} I
 * @return {{ cursor: HTMLElement, moveTo(key: string, wall: number, focus?: boolean): boolean, attach(): void, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createKeyboard(I) {
  const { root, engine, ui } = I;
  const doc = root.ownerDocument;
  const cursor = doc.createElement('div');
  cursor.className = 'mw-cursor';
  cursor.tabIndex = 0;
  cursor.setAttribute('role', 'button');
  /** @type {{ key: string, start: number, end: number }|null} */
  let pos = null;

  const colInfo = (/** @type {string} */ key) => I.colInfo(key);
  const keys = () => engine.columns().map((/** @type {any} */ c) => c.key);

  // focus was inside the grid: a rebuild (D/W/F/T, PageDown…) detaches the focused element,
  // so focus would fall to <body> and the next key would not reach the calendar.
  let focusInGrid = false;

  /** put the cursor back after the view rebuilt its skeleton; keep keyboard focus in the grid */
  function attach() {
    if (cursor.parentNode !== ui.grid) ui.grid.insertBefore(cursor, ui.grid.firstChild);
    if (pos && !keys().includes(pos.key)) pos = null;
    place();
    const active = root.ownerDocument.activeElement;
    if (focusInGrid && (!active || active === document.body || !active.isConnected)) cursor.focus({ preventScroll: true });
  }

  /** the slot at `wall` in column `key` (kept inside the hours) */
  function slotOf(/** @type {string} */ key, /** @type {number} */ wall) {
    const c = colInfo(key);
    if (!c) return null;
    const g = ui.geometry();
    return slotIn(c, (wall - c.d0) / D.MINUTE, engine.dayInput(c.resourceId, c.d0).timespans, g);
  }

  function moveTo(/** @type {string} */ key, /** @type {number} */ wall, focus = true) {
    const s = slotOf(key, wall);
    if (!s) return false;
    pos = { key, start: s.start, end: s.end };
    place();
    if (focus) cursor.focus({ preventScroll: true });
    // at once, not smoothly: a smooth scroll still running when Enter opens the slot's menu
    // would close it again (seen in Firefox, R5)
    if (typeof cursor.scrollIntoView === 'function') cursor.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    return true;
  }

  function place() {
    const el = pos && ui.colEl(pos.key);
    if (!pos || !el) {
      // no slot yet: stay focusable (the first focus places it) without reading layout here,
      // since this also runs while the view paints
      pos = null;
      cursor.style.display = keys().length ? '' : 'none';
      cursor.style.cssText += ';left:var(--mw-scale-w);top:0;width:1px;height:1px';
      cursor.setAttribute('aria-label', I.L().menu.slotAt(''));
      return;
    }
    const c = /** @type {any} */ (colInfo(pos.key));
    const g = ui.geometry();
    const top = g.y((pos.start - c.d0) / D.MINUTE);
    cursor.style.display = '';
    cursor.style.left = el.offsetLeft + 'px';
    cursor.style.width = el.offsetWidth + 'px';
    cursor.style.top = top + 'px';
    cursor.style.height = g.y((pos.end - c.d0) / D.MINUTE) - top + 'px';
    cursor.setAttribute('aria-label', describe(c));
  }

  /** what the cursor reads */
  function describe(/** @type {any} */ c) {
    const p = /** @type {{start: number, end: number}} */ (pos);
    const L = I.L(), f = I.fmt();
    const u = engine.capacity(c.resourceId, p.start);
    const usage = !u.hasAvailability ? L.noHours : u.blocked ? L.reasons.blocked : u.inAvailability ? (u.free ? L.free(f.num(u.free), f.num(u.perSlot)) : L.slotFull) : L.outside;
    const res = engine.resources.get(c.resourceId);
    return L.cursor(`${f.dayLabel(c.d0)} ${I.span(p.start, p.end)}`, engine.mode === 'multi' && res ? res.name : '', usage);
  }

  /** the first time the cursor gets focus: the first column, at the top of what is visible */
  function onCursorFocus() {
    if (pos) return;
    const ks = keys();
    if (!ks.length) return;
    const c = /** @type {any} */ (colInfo(ks[0]));
    const g = ui.geometry();
    const m = g.first + ui.scroll().top / g.H * g.unit;
    moveTo(ks[0], c.d0 + Math.ceil(m) * D.MINUTE, false);
  }

  function neighbour(/** @type {string} */ key, /** @type {number} */ dir) {
    const ks = keys();
    const i = ks.indexOf(key) + dir;
    return i >= 0 && i < ks.length ? ks[i] : null;
  }
  /** Left/Right in reading order: mirrored in RTL */
  const side = (/** @type {string} */ k) => (k === 'ArrowRight' ? 1 : -1) * (root.getAttribute('dir') === 'rtl' ? -1 : 1);
  const isMenuKey = (/** @type {KeyboardEvent} */ ev) => ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10');

  function cursorKey(/** @type {KeyboardEvent} */ ev) {
    if (!pos) onCursorFocus();
    const p = pos;
    if (!p) return false;
    const c = /** @type {any} */ (colInfo(p.key));
    const g = ui.geometry();
    switch (ev.key) {
      case 'ArrowUp': if (p.start > c.d0 + g.first * D.MINUTE) moveTo(p.key, p.start - D.MINUTE); return true;
      case 'ArrowDown': if (p.end < c.d0 + g.last * D.MINUTE) moveTo(p.key, p.end); return true;
      case 'Home': moveTo(p.key, c.d0 + g.first * D.MINUTE); return true;
      case 'End': moveTo(p.key, c.d0 + g.last * D.MINUTE - D.MINUTE); return true;
      case 'ArrowLeft': case 'ArrowRight': {
        const k = neighbour(p.key, side(ev.key));
        if (k) { const n = /** @type {any} */ (colInfo(k)); moveTo(k, n.d0 + (p.start - c.d0)); }
        return true;
      }
    }
    if (ev.key === 'Enter' || ev.key === ' ' || isMenuKey(ev)) {
      const ctx = I.slotCtx(c, slotOf(p.key, p.start), ev);
      const r = cursor.getBoundingClientRect();
      if (isMenuKey(ev) || engine.get('menuOnClick') !== false) I.openMenuFor(ctx, { x: r.left + 8, y: r.bottom }, cursor);
      else I.requestCreate(ctx);
      return true;
    }
    return false;
  }

  function capsuleKey(/** @type {KeyboardEvent} */ ev, /** @type {HTMLElement} */ el) {
    const rec = recOf(engine, el.dataset.id);
    if (!rec) return false;
    if (ev.key === 'Enter' || ev.key === ' ' || isMenuKey(ev)) {
      const r = el.getBoundingClientRect();
      if (isMenuKey(ev) || engine.get('menuOnClick') !== false) I.openMenuFor(I.eventCtx(rec, ev), { x: r.left + 10, y: r.bottom }, el);
      else if (I.cards.pinned === rec.id) I.cards.hide(true);
      else I.cards.show(rec.id, el, true);
      return true;
    }
    if (ev.key === 'Delete') { I.remove(rec); return true; }
    const colEl = /** @type {HTMLElement|null} */ (el.closest('.mw-col'));
    if (!colEl) return false;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      // appointments of this column in time order (the view keeps them in that order)
      const list = /** @type {HTMLElement[]} */ (Array.from(colEl.querySelectorAll('.mw-ev[data-id]')));
      list.sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top));
      const n = list[list.indexOf(el) + (ev.key === 'ArrowDown' ? 1 : -1)];
      if (n) n.focus();
      return true;
    }
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      const k = neighbour(/** @type {string} */ (colEl.dataset.key), side(ev.key));
      if (k) { const c = /** @type {any} */ (colInfo(/** @type {string} */ (colEl.dataset.key))), n = /** @type {any} */ (colInfo(k)); moveTo(k, n.d0 + (D.toWall(rec.start) - c.d0)); }
      return true;
    }
    return false;
  }

  function globalKey(/** @type {KeyboardEvent} */ ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    const multi = engine.mode === 'multi';
    const quiet = (/** @type {Promise<any>} */ p) => { p.catch(() => {}); return true; };
    switch (k) {
      case 't': return quiet(engine.today());
      case 'd': return multi ? false : quiet(engine.setView('day'));
      case 'w': return multi ? false : quiet(engine.setView('week'));
      case 'f': return multi ? false : quiet(engine.setView('workweek'));
      case 'm': if (!engine.get('enableMultiMode')) return false; engine.setMode(multi ? 'single' : 'multi'); return true;
      case 'PageDown': return quiet(engine.next());
      case 'PageUp': return quiet(engine.prev());
    }
    // the shell's own shortcuts ("/" clinic search), with the same guards as the keys above
    return I.shellKey ? !!I.shellKey(k, ev) : false;
  }

  function onKey(/** @type {KeyboardEvent} */ ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    // fields, and the shell's own widgets (drawer form, clinic panel, mini calendar, toasts) keep their keys
    if (ev.defaultPrevented || inField(t) || I.menu.el.contains(t) || (t.closest && t.closest('.mw-drawer,.mw-panel,.mw-minical,.mw-toasts'))) return;
    if (ev.key === 'Escape') {
      if (I.gesture) I.cancelGesture();
      else if (I.cards.pinned !== null || I.cards.el.classList.contains('open') || I.cards.slotEl.classList.contains('open')) I.closePopups();
      else if (I.draft) I.draft.close();
      else if (!ui.collapse()) return;
      ev.preventDefault();
      return;
    }
    if (I.gesture) return;
    let done = false;
    if (t === cursor) done = cursorKey(ev);
    else {
      const el = /** @type {HTMLElement|null} */ (t.closest && t.closest('.mw-ev[data-id]'));
      if (el && ui.grid.contains(el)) done = capsuleKey(ev, el);
    }
    if (!done) done = globalKey(ev);
    if (done) { ev.preventDefault(); ev.stopPropagation(); }
  }

  // focus on an appointment shows its card
  const onFocusIn = (/** @type {FocusEvent} */ ev) => {
    focusInGrid = ui.grid.contains(/** @type {Node} */ (ev.target));
    const el = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest('.mw-ev[data-id]'));
    if (!el || !ui.grid.contains(el)) return;
    const rec = recOf(engine, el.dataset.id);
    if (rec) I.cards.hover(rec.id, el);
  };
  const onFocusOut = (/** @type {FocusEvent} */ ev) => {
    // leaving for somewhere else on the page clears the flag; a rebuild detaching the focused
    // element does not (that element is no longer connected once the rebuild is done)
    const next = /** @type {Node|null} */ (ev.relatedTarget), from = /** @type {Node} */ (ev.target);
    if (next) { if (!ui.grid.contains(next)) focusInGrid = false; }
    else queueMicrotask(() => { if (from.isConnected) focusInGrid = false; });
    const el = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest('.mw-ev[data-id]'));
    if (el) I.cards.hide();
  };

  root.addEventListener('keydown', onKey);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  cursor.addEventListener('focus', onCursorFocus);
  attach();

  return {
    cursor, moveTo, attach,
    destroy() {
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      cursor.removeEventListener('focus', onCursorFocus);
      cursor.remove();
    }
  };
}
