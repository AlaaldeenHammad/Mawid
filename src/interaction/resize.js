// @ts-check
/**
 * Mawid scheduler: resize from the bottom edge (off by default, as in classic schedulers:
 * `drag: { resize: true }` switches it on)
 *
 * The end snaps to the slot under the pointer (that slot included), never shorter than one
 * slot. Only the slots being added are checked; adding time outside the clinic hours is
 * refused (an overbook is booked as its own appointment), as in the mockup.
 *
 * @module mawid/interaction/resize
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import * as Capsules from '../render/capsules.js';
import { minutesAt, slotIn, createPill } from './shared.js';

/**
 * **START A RESIZE**
 * @param {any} I
 * @param {{ rec: any, el: HTMLElement, x: number, y: number }} press
 * @param {import('./shared.js').Snapshot} snap
 * @return {import('./drag.js').Gesture|null}
 * @author Alaaldeen Hammad
 */
export function startResize(I, press, snap) {
  const { engine, ui } = I;
  const rec = press.rec;
  const why = I.lockReason(rec, 'resize');
  if (why) { I.refuse('resize', why, { event: rec }, press.el); return null; }
  const colEl = /** @type {HTMLElement|null} */ (press.el.closest('.mw-col'));
  const found = snap.cols.find(c => c.el === colEl);
  if (!found) return null;
  const col = found;
  const g = snap.g;
  const el = press.el;
  const s = D.toWall(rec.start), e0 = D.toWall(rec.end);
  const step = col.step * D.MINUTE;
  const orig = { style: el.getAttribute('style') || '', cls: el.className };
  el.classList.add('resizing');
  const pill = createPill(I.root);
  const L = I.L();
  let end = e0;
  /** @type {string|null} */
  let reason = null;
  let first = true;

  function paint() {
    const top = g.y((s - col.d0) / D.MINUTE);
    const h = g.y((end - col.d0) / D.MINUTE) - top - 2;
    el.style.height = h + 'px';
    const theme = I.root.dataset.capsule;
    el.classList.remove('sz-short', 'sz-mid', 'sz-tall', 'sz-xl');
    el.classList.add(Capsules.sizeClass(h, theme));
    el.classList.toggle('bad', !!reason);
    const mins = Math.round((end - s) / D.MINUTE);
    const f = I.fmt();
    if (reason) pill.set(I.reason(reason), 'bad');
    else pill.set(L.stretchTip(I.span(s, end), L.min(f.num(mins)), L.slots(f.num(Math.max(1, Math.round((end - s) / step))))), '');
  }

  return {
    type: 'resize',
    move(p) {
      pill.at(p.x, p.y);
      const sl = slotIn(col, minutesAt(snap, p.y, ui.scroll()), I.din(col).timespans, g);
      const next = Math.max(s + step, sl.end);
      if (next !== end || first) {
        first = false;
        end = next;
        reason = null;
        if (end > e0) {
          const v = engine.check(rec.resourceId, e0, end, { excludeId: rec.id });
          if (!v.ok) reason = v.reason || 'full';
          else if (v.overbook) reason = 'resizeOutside';
        }
        if (!reason && end !== e0 && !engine.can('resize', { event: rec, start: rec.start, end: D.toWallString(end) })) reason = 'notAllowed';
        paint();
      }
    },
    end(commit) {
      pill.remove();
      el.setAttribute('style', orig.style);
      el.className = orig.cls;
      if (!commit || end === e0) return;
      if (reason) { I.refuse('resize', reason, { event: rec, start: rec.start, end: D.toWallString(end) }, el); return; }
      I.commitResize(rec, { start: rec.start, end: D.toWallString(end) });
    }
  };
}
