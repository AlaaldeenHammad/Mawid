// @ts-check
/**
 * Mawid scheduler: pointer router
 *
 * One pointer-down decides what a press becomes:
 *   - on the resize handle: a resize, at once;
 *   - on an appointment: a drag after 5 px of movement, else a click;
 *   - on empty space: a stretch after 5 px, else a click on the slot.
 * Touch uses a long press (`ui.longPress`, 450 ms) so a swipe still scrolls; a long press
 * without moving opens the menu. Moves are coalesced to one per animation frame, the grid
 * scrolls by itself near its top and bottom edges, and Esc or pointercancel cancel.
 *
 * Clicks follow the classic menu-first habit (`menuOnClick`, default true): click, double-click and right-click
 * open the same context menu. With `menuOnClick: false` a click pins the appointment's card
 * and a double-click asks the host to edit it (or to create on an empty slot).
 * Every click emits its event first (`eventClick`, `slotClick`, `eventDblClick`,
 * `slotDblClick`, `contextMenu`); a handler calling ctx.preventDefault() skips the default.
 *
 * @module mawid/interaction/pointer
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { recOf } from './shared.js';
import { requestFrame } from '../render/dom.js';
import { startDrag } from './drag.js';
import { startResize } from './resize.js';
import { startStretch } from './stretch.js';

const MOVE_PX = 5, TOUCH_SLOP = 8, EDGE_PX = 30, EDGE_STEP = 12;

/**
 * **ROUTE THE POINTER FOR ONE INSTANCE**
 * @param {any} I  interaction context
 * @return {{ cancel(): void, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createPointer(I) {
  const { root, engine, ui } = I;
  const grid = ui.grid;
  const doc = root.ownerDocument;
  const win = /** @type {Window} */ (doc.defaultView);
  // the next frame, or a short timer when frames stall (headless WebKit stops them during a drag)
  const rAF = (/** @type {() => void} */ f) => requestFrame(f, win);

  /** @type {any} the press being watched (before it becomes a gesture or a click) */
  let press = null;
  /** @type {any} */
  let gesture = null;
  /** @type {any} */
  let snap = null;
  /** @type {{x: number, y: number}} */
  let pt = { x: 0, y: 0 };
  /** @type {(() => void)|0} the pending frame request (its cancel), or 0 */
  let raf = 0;
  let moved = false;
  /** @type {any} */
  let hoverId = null;

  const drag = () => engine.get('drag') || {};
  const menuOnClick = () => engine.get('menuOnClick') !== false;

  function onDown(/** @type {PointerEvent} */ ev) {
    if (gesture || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest('[data-stack]')) return;            // the view opens stacks
    const colEl = /** @type {HTMLElement|null} */ (t.closest('.mw-col'));
    if (!colEl || !grid.contains(colEl)) return;
    I.cards.hideSlot();
    if (I.draft) I.draft.close();
    const evEl = /** @type {HTMLElement|null} */ (t.closest('.mw-ev[data-id]'));
    const kind = t.closest('.mw-ev-resize') ? 'resize' : evEl ? 'event' : 'slot';
    const rec = evEl ? recOf(engine, evEl.dataset.id) : null;
    if (kind !== 'slot' && !rec) return;
    press = { kind, rec, el: evEl, colEl, x: ev.clientX, y: ev.clientY, id: ev.pointerId, type: ev.pointerType, long: false, dead: false, timer: 0 };
    if (kind === 'resize') { ev.preventDefault(); activate(); return; }
    if (ev.pointerType === 'touch') {
      const ms = (engine.get('ui') || {}).longPress;
      press.timer = setTimeout(() => { if (press && !gesture) { press.long = true; activate(); } }, Number.isFinite(ms) ? ms : 450);
    }
  }

  /** the press became a gesture */
  function activate() {
    const p = press;
    snap = ui.snapshot();
    I.closePopups();
    I.resetDin();
    let g = null;
    if (p.kind === 'resize') g = drag().resize ? startResize(I, p, snap) : null;
    else if (p.kind === 'event') g = drag().move ? startDrag(I, p, snap) : null;
    else {
      const col = snap.cols.find((/** @type {any} */ c) => c.el === p.colEl);
      g = col && drag().create ? startStretch(I, { col, x: p.x, y: p.y }, snap) : null;
    }
    if (!g) { p.dead = true; return; }
    gesture = g; I.gesture = g;
    moved = false;
    try { grid.setPointerCapture(p.id); } catch (e) { /* the pointer may already be gone */ }
    root.classList.add('is-gesture');
    engine.emit('gestureStart', { type: g.type });
    pt = { x: p.x, y: p.y };
    g.move(pt);
  }

  function frame() {
    raf = 0;
    if (!gesture) return;
    gesture.move(pt);
    // scroll by itself near the top and bottom edges while the pointer rests there
    const b = snap.body;
    const dy = pt.y > b.bottom - EDGE_PX ? EDGE_STEP : pt.y < b.top + EDGE_PX ? -EDGE_STEP : 0;
    if (dy && ui.scrollBy(dy)) { gesture.move(pt); raf = rAF(frame); }
  }

  function onMove(/** @type {PointerEvent} */ ev) {
    if (gesture) {
      if (ev.pointerId !== press.id) return;
      pt = { x: ev.clientX, y: ev.clientY };
      if (!moved && Math.hypot(pt.x - press.x, pt.y - press.y) >= MOVE_PX) moved = true;
      if (!raf) raf = rAF(frame);
      return;
    }
    // released outside the grid: that press is over
    if (press && ev.pointerType === 'mouse' && !ev.buttons) { clearTimeout(press.timer); press = null; }
    if (press && ev.pointerId === press.id) {
      const d = Math.hypot(ev.clientX - press.x, ev.clientY - press.y);
      if (press.type === 'touch') { if (d > TOUCH_SLOP) { clearTimeout(press.timer); press = null; } return; }   // a swipe: let it scroll
      if (d >= MOVE_PX && !press.dead) activate();
      return;
    }
    if (ev.pointerType === 'mouse' && !ev.buttons) hover(ev);
  }

  function end(/** @type {boolean} */ commit) {
    // a release before the next frame: apply the last pointer position, or the drop lands where the previous frame left it
    if (raf) { raf(); raf = 0; if (commit && gesture) gesture.move(pt); }
    const g = gesture, p = press;
    gesture = null; I.gesture = null; press = null;
    if (!g) return;
    try { grid.releasePointerCapture(p.id); } catch (e) { /* already released */ }
    root.classList.remove('is-gesture');
    g.end(commit);
    engine.emit('gestureEnd', { type: g.type, committed: commit });
  }

  function onUp(/** @type {PointerEvent} */ ev) {
    if (press && ev.pointerId !== press.id) return;
    if (gesture) {
      // a long press that didn't move: the touch way to open the menu
      if (press.long && !moved) { const p = press; end(false); openMenuAt(p, p.x, p.y); return; }
      end(true);
      return;
    }
    const p = press; press = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (!p.dead) click(p, ev);
  }

  function onCancel() { if (press) clearTimeout(press.timer); if (gesture) end(false); press = null; }

  /** a press that didn't move */
  function click(/** @type {any} */ p, /** @type {MouseEvent} */ ev) {
    if (p.kind === 'resize') return;
    const ctx = p.kind === 'event' ? I.eventCtx(p.rec, ev) : I.slotCtxAt(p.colEl, ev.clientY, ev);
    if (!ctx) return;
    engine.emit(p.kind === 'event' ? 'eventClick' : 'slotClick', ctx);
    if (ctx.defaultPrevented) return;
    if (menuOnClick()) { I.openMenuFor(ctx, { x: ev.clientX, y: ev.clientY }, p.el); return; }
    if (p.kind === 'event') {
      if (I.cards.pinned === p.rec.id) I.cards.hide(true);
      else I.cards.show(p.rec.id, /** @type {HTMLElement} */ (ui.capEl(p.rec.id) || p.el), true);
    } else I.cards.hide(true);
  }

  function openMenuAt(/** @type {any} */ p, /** @type {number} */ x, /** @type {number} */ y) {
    const ctx = p.kind === 'slot' ? I.slotCtxAt(p.colEl, y, null) : I.eventCtx(p.rec, null);
    if (ctx) I.openMenuFor(ctx, { x, y }, p.el);
  }

  function onDbl(/** @type {MouseEvent} */ ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (gesture || t.closest('[data-stack]')) return;
    const colEl = /** @type {HTMLElement|null} */ (t.closest('.mw-col'));
    if (!colEl) return;
    const evEl = /** @type {HTMLElement|null} */ (t.closest('.mw-ev[data-id]'));
    const rec = evEl ? recOf(engine, evEl.dataset.id) : null;
    const ctx = rec ? I.eventCtx(rec, ev) : I.slotCtxAt(colEl, ev.clientY, ev);
    if (!ctx) return;
    engine.emit(rec ? 'eventDblClick' : 'slotDblClick', ctx);
    if (ctx.defaultPrevented || menuOnClick()) return;   // the first click already opened the menu
    I.cards.hide(true);
    if (rec) I.requestEdit(rec, ctx); else I.requestCreate(ctx);
  }

  function onContext(/** @type {MouseEvent} */ ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    const colEl = /** @type {HTMLElement|null} */ (t.closest('.mw-col'));
    if (!colEl || !grid.contains(colEl)) return;
    ev.preventDefault();
    if (gesture || (press && press.type === 'touch')) return;   // touch: the long press handles it
    if (t.closest('[data-stack]')) return;
    const evEl = /** @type {HTMLElement|null} */ (t.closest('.mw-ev[data-id]'));
    const rec = evEl ? recOf(engine, evEl.dataset.id) : null;
    const ctx = rec ? I.eventCtx(rec, ev) : I.slotCtxAt(colEl, ev.clientY, ev);
    if (!ctx) return;
    engine.emit('contextMenu', ctx);
    if (!ctx.defaultPrevented) I.openMenuFor(ctx, { x: ev.clientX, y: ev.clientY }, evEl);
  }

  /** hover: the appointment's card, or the slot card after a rest */
  function hover(/** @type {PointerEvent} */ ev) {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t.closest('[data-stack]') || I.menu.isOpen) { I.cards.hideSlot(); return; }
    const evEl = /** @type {HTMLElement|null} */ (t.closest('.mw-ev[data-id]'));
    if (evEl) {
      I.cards.hideSlot();
      const rec = recOf(engine, evEl.dataset.id);
      if (rec && hoverId !== rec.id) { hoverId = rec.id; I.cards.hide(); I.cards.hover(rec.id, evEl); }
      return;
    }
    if (hoverId !== null) { hoverId = null; I.cards.hide(); }
    const colEl = /** @type {HTMLElement|null} */ (t.closest('.mw-col'));
    if (!colEl) { I.cards.hideSlot(); return; }
    const y = ev.clientY;
    I.cards.slot(() => {
      const ctx = I.slotCtxAt(colEl, y, null);
      if (!ctx) return null;
      const r = colEl.getBoundingClientRect(), g = ui.geometry();
      const at = (/** @type {string} */ w) => r.top + g.y(I.minutesOf(w));
      return { ctx, box: { left: r.left, right: r.right, top: at(ctx.start), bottom: at(ctx.end) } };
    });
  }
  function onLeave() { hoverId = null; I.cards.hideSlot(); I.cards.hide(); }
  // touch: once a gesture started, the page must not scroll under it
  const onTouchMove = (/** @type {TouchEvent} */ ev) => { if (gesture) ev.preventDefault(); };
  // A scroll closes the pop-ups, but only one that moved the grid since they opened: WebKit can deliver
  // the event for an earlier jump (setView, scrollToTime) during its next rendering update, after a
  // menu has opened, and that would close the menu at once.
  let openedAt = { top: ui.body.scrollTop, left: ui.body.scrollLeft };
  I.notePopup = () => { openedAt = { top: ui.body.scrollTop, left: ui.body.scrollLeft }; };
  const onScroll = () => {
    if (gesture) return;
    if (ui.body.scrollTop === openedAt.top && ui.body.scrollLeft === openedAt.left) return;
    I.notePopup();
    // a keyboard user in the menu keeps their place: focus goes back to what opened it
    if (I.menu.isOpen && I.menu.el.contains(ui.body.ownerDocument.activeElement)) I.menu.close(true);
    I.closePopups();
  };

  grid.addEventListener('pointerdown', onDown);
  grid.addEventListener('pointermove', onMove);
  grid.addEventListener('pointerup', onUp);
  grid.addEventListener('pointercancel', onCancel);
  grid.addEventListener('pointerleave', onLeave);
  grid.addEventListener('dblclick', onDbl);
  grid.addEventListener('contextmenu', onContext);
  grid.addEventListener('touchmove', onTouchMove, { passive: false });
  ui.body.addEventListener('scroll', onScroll, { passive: true });

  return {
    cancel() { onCancel(); },
    destroy() {
      onCancel();
      grid.removeEventListener('pointerdown', onDown);
      grid.removeEventListener('pointermove', onMove);
      grid.removeEventListener('pointerup', onUp);
      grid.removeEventListener('pointercancel', onCancel);
      grid.removeEventListener('pointerleave', onLeave);
      grid.removeEventListener('dblclick', onDbl);
      grid.removeEventListener('contextmenu', onContext);
      grid.removeEventListener('touchmove', onTouchMove);
      ui.body.removeEventListener('scroll', onScroll);
    }
  };
}
