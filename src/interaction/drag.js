// @ts-check
/**
 * Mawid scheduler: drag to move, to another time, day or (multi mode) clinic
 *
 * A ghost follows the pointer, a dashed target shows where the appointment would land on
 * the target column's own slot grid, and a pill gives the new time or the reason it can't go
 * there, before the button is released. Moving to another clinic rounds the length up to
 * that clinic's slots (15 min into a 20-minute clinic = 1 slot), as in the mockup.
 * The verdict is the core's (engine.check, the counting rules) plus the host's
 * `can('move', ctx)`; `beforeEventMove` can still veto at the drop.
 *
 * @module mawid/interaction/drag
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { colAt, minutesAt, slotIn, createPill } from './shared.js';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ type: string, move(p: Point): void, end(commit: boolean): void }} Gesture */

/**
 * **START A DRAG**
 * @param {any} I  interaction context
 * @param {{ rec: any, el: HTMLElement, x: number, y: number }} press
 * @param {import('./shared.js').Snapshot} snap
 * @return {Gesture|null}  null when the appointment can't be moved (the reason is reported)
 * @author Alaaldeen Hammad
 */
export function startDrag(I, press, snap) {
  const { engine, ui, root } = I;
  const rec = press.rec;
  const why = I.lockReason(rec, 'move');
  if (why) { I.refuse('move', why, { event: rec }, press.el); return null; }
  const doc = root.ownerDocument;
  const s0 = D.toWall(rec.start), e0 = D.toWall(rec.end), dur = e0 - s0;
  const g = snap.g;

  // ghost: a copy of the capsule, without its id, focus or label
  const r = press.el.getBoundingClientRect();
  const ghost = /** @type {HTMLElement} */ (press.el.cloneNode(true));
  for (const a of ['data-id', 'tabindex', 'role', 'aria-label', 'aria-describedby', 'id']) ghost.removeAttribute(a);
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.remove('pinned', 'dragging-src', 'is-pending', 'shake');
  ghost.classList.add('mw-ghost');
  ghost.style.cssText = `width:${r.width}px;height:${r.height}px`;
  const ox = press.x - r.left, oy = press.y - r.top;
  root.appendChild(ghost);
  // the ghost is under the pointer (it carries the grabbing cursor): pass wheel scrolling to the grid
  const onWheel = (/** @type {WheelEvent} */ e) => { e.preventDefault(); ui.scrollBy(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY); };
  ghost.addEventListener('wheel', onWheel, { passive: false });
  ui.mark(rec.id, 'dragging-src');
  const target = doc.createElement('div');
  target.className = 'mw-target';
  const pill = createPill(root);
  const L = I.L();

  /** @type {{ key: string, col: any, start: number, end: number, same: boolean, reason: string|null, overbook: boolean }|null} */
  let at = null;

  /** @param {Point} p */
  function move(p) {
    ghost.style.setProperty('--x', p.x - ox + 'px');
    ghost.style.setProperty('--y', p.y - oy + 'px');
    pill.at(p.x, p.y);
    const sc = ui.scroll();
    const col = colAt(snap, p.x, sc);
    if (!col) { at = null; target.remove(); pill.hide(); return; }
    // the slot under the capsule's top edge, rounded to the nearest slot boundary
    const half = col.step / g.unit * g.H / 2;
    const sl = slotIn(col, minutesAt(snap, p.y - oy + half, sc), I.din(col).timespans, g);
    const cross = col.resourceId !== rec.resourceId;
    const len = cross ? Math.max(1, Math.ceil(dur / (col.step * D.MINUTE))) * col.step * D.MINUTE : dur;
    const start = sl.start, end = start + len;
    const key = col.key + '|' + start;
    if (at && at.key === key) return;
    const same = !cross && start === s0;
    let reason = null, overbook = false;
    if (!same) {
      const res = engine.resources.get(col.resourceId);
      if (res && res.readOnly) reason = 'readonly';
      const v = engine.check(col.resourceId, start, end, { excludeId: rec.id });
      overbook = v.overbook;
      if (!reason && !v.ok) reason = v.reason || 'full';
      if (!reason && !engine.can('move', { event: rec, resourceId: col.resourceId, start: D.toWallString(start), end: D.toWallString(end), overbook })) reason = 'notAllowed';
    }
    at = { key, col, start, end, same, reason, overbook };
    if (target.parentNode !== col.el) col.el.appendChild(target);
    const top = g.y((start - col.d0) / D.MINUTE);
    target.style.top = top + 'px';
    target.style.height = g.y((end - col.d0) / D.MINUTE) - top + 'px';
    target.className = 'mw-target' + (reason ? ' bad' : overbook ? ' warn' : '');
    if (reason) pill.set(I.reason(reason), 'bad');
    else {
      const res = engine.resources.get(col.resourceId);
      const to = (cross && res ? (res.shortName || res.name) + ' ' : '') + I.time(start);
      pill.set(L.moveTip(I.time(s0), to) + (overbook ? ' · ' + L.status.overbook : ''), overbook ? 'warn' : '');
    }
  }

  function cleanup() {
    ghost.remove(); target.remove(); pill.remove();
    ui.mark(rec.id, null);
  }

  return {
    type: 'drag',
    move,
    end(commit) {
      cleanup();
      const a = at; at = null;
      if (!commit || !a || a.same) return;
      if (a.reason) { I.refuse('move', a.reason, { event: rec, resourceId: a.col.resourceId, start: D.toWallString(a.start), end: D.toWallString(a.end) }, ui.capEl(rec.id)); return; }
      I.commitMove(rec, { resourceId: a.col.resourceId, start: D.toWallString(a.start), end: D.toWallString(a.end), overbook: a.overbook });
    }
  };
}
