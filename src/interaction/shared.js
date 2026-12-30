// @ts-check
/**
 * Mawid scheduler: helpers shared by the gestures (drag, resize, stretch) and the keyboard
 *
 * Geometry comes from one layout snapshot per gesture (view.ui.snapshot()); after that only
 * the scroll position (kept by scroll events) is used, so moving the pointer never forces a
 * layout (target: p95 frame ≤ 16 ms).
 *
 * @module mawid/interaction/shared
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { slotAt } from '../core/layout.js';

/** @typedef {import('../views/timegrid.js').Snapshot} Snapshot */
/** @typedef {import('../views/timegrid.js').SnapCol} SnapCol */
/** @typedef {{ start: number, end: number, timespan: any }} Slot  wall times; timespan: the availability record or null */

/**
 * **THE COLUMN UNDER A CLIENT X**
 * @param {Snapshot} snap
 * @param {number} x
 * @param {{left: number}} scroll  current scroll (horizontal scrolling moves the columns)
 * @return {SnapCol|null}
 * @author Alaaldeen Hammad
 */
export function colAt(snap, x, scroll) {
  const dx = scroll.left - snap.scrollLeft;
  for (const c of snap.cols) if (x >= c.left - dx && x < c.right - dx) return c;
  return null;
}

/**
 * **MINUTES OF THE DAY UNDER A CLIENT Y** (not clamped)
 * @param {Snapshot} snap
 * @param {number} y
 * @param {{top: number}} scroll
 * @return {number}
 * @author Alaaldeen Hammad
 */
export function minutesAt(snap, y, scroll) {
  const gy = y - snap.top + (scroll.top - snap.scrollTop);
  return snap.g.first + gy / snap.g.H * snap.g.unit;
}

/**
 * **THE SLOT AT SOME MINUTES OF A COLUMN'S DAY**
 * @description On the column's own slot grid (its resource's slot length), aligned to its
 *   availability as the capacity rules are (core/layout slotAt), and kept inside the visible hours.
 * @param {SnapCol} col
 * @param {number} minutes
 * @param {any[]} timespans  that resource-day's timespan entries (engine.dayInput().timespans)
 * @param {{first: number, last: number}} hours  visible hours, minutes of the day
 * @return {Slot}
 * @author Alaaldeen Hammad
 */
export function slotIn(col, minutes, timespans, hours) {
  const m = Math.min(Math.max(minutes, hours.first), hours.last - 1 / 60);
  const sl = slotAt(col.d0 + Math.floor(m * D.MINUTE), col.step, timespans);
  const lo = col.d0 + hours.first * D.MINUTE, hi = col.d0 + hours.last * D.MINUTE;
  let { start, end } = sl;
  if (start < lo) { start = lo; end = Math.max(end, lo + col.step * D.MINUTE); }
  if (end > hi) end = hi;
  return { start, end, timespan: sl.timespan ? sl.timespan.rec : null };
}

/**
 * **FIND A RECORD FROM A data-id VALUE**
 * @description Attributes are strings; ids may be numbers.
 * @param {any} engine
 * @param {string|undefined} raw
 * @return {any}
 * @author Alaaldeen Hammad
 */
export function recOf(engine, raw) {
  if (raw === undefined) return null;
  const r = engine.events.get(raw);
  if (r) return r;
  return raw !== '' && Number.isFinite(+raw) ? engine.events.get(+raw) || null : null;
}

/**
 * **THE TIME PILL THAT FOLLOWS THE POINTER**
 * @description Placed with a transform only (no layout read): beside the pointer, and on the
 *   pointer's other side near the window's edge.
 * @param {HTMLElement} root
 * @return {{ el: HTMLElement, set(text: string, tone: ''|'bad'|'warn'): void, at(x: number, y: number): void, hide(): void, remove(): void }}
 * @author Alaaldeen Hammad
 */
export function createPill(root) {
  const doc = root.ownerDocument;
  const win = /** @type {Window} */ (doc.defaultView);
  const el = doc.createElement('div');
  el.className = 'mw-timepill';
  el.setAttribute('aria-hidden', 'true');
  root.appendChild(el);
  let text = '', tone = '';
  return {
    el,
    set(t, k) {
      if (t !== text) { el.textContent = t; text = t; }
      if (k !== tone) { el.className = 'mw-timepill' + (k ? ' ' + k : ''); tone = k; }
      el.style.display = '';
    },
    at(x, y) {
      const flip = x > win.innerWidth - 260;
      el.style.transform = flip ? `translate(${x - 14}px, ${y + 18}px) translateX(-100%)` : `translate(${x + 14}px, ${y + 18}px)`;
    },
    hide() { el.style.display = 'none'; },
    remove() { el.remove(); }
  };
}

/** is the target a form field (keyboard shortcuts stay out of it)? */
export const inField = (/** @type {any} */ t) => !!(t && t.closest && t.closest('input,select,textarea,[contenteditable=""],[contenteditable="true"]'));
