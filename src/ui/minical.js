// @ts-check
/**
 * Mawid mini calendar: the month picker under the toolbar's date title.
 *
 * - Shows one month, `weekStart` first, with the Hijri day under each date when Hijri is on.
 *   Marks today, the days on screen, and days outside the month (dimmed, still choosable).
 * - Keyboard (APG date picker): arrows move a day / a week (left and right follow the reading
 *   direction), Home/End go to the week's start/end, PageUp/PageDown change the month
 *   (Shift: the year), Enter or Space picks, Esc closes and returns focus to the title.
 * - One focusable day at a time (roving tabindex), so Tab leaves the grid in one step.
 * - Picking calls `onPick(dayKey)`; the shell moves the calendar there.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { esc } from '../render/dom.js';
import { icon } from '../render/icons.js';
import { createPop, place, isRtl } from './popup.js';

/**
 * **CREATE THE MINI CALENDAR**
 * @param {HTMLElement} root  the instance element
 * @param {{ engine: any, L(): any, fmt(): any, loc(hij: boolean): string, onPick(day: string): void }} env
 * @return {{ open(anchor: HTMLElement): void, close(restoreFocus?: boolean): void, readonly isOpen: boolean, el: HTMLElement, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createMinical(root, env) {
  const { engine } = env;
  const el = createPop(root, 'mw-minical');
  el.setAttribute('role', 'dialog');
  el.hidden = true;
  /** @type {HTMLElement|null} */
  let anchor = null;
  let month = 0;          // first day of the month shown (wall ms)
  let focusDay = 0;       // the day with tabindex 0
  let open = false;

  const today = () => D.dayStart(engine.now());
  /** Hijri day numbers for the month on show, one Intl formatter (only when Hijri is on) */
  function hijriDay() {
    const h = engine.get('hijri');
    if (h === false) return null;
    const f = D.intl(env.loc(true), { day: 'numeric' });
    const adj = (engine.get('hijriAdjust') || 0) * D.DAY;
    return (/** @type {number} */ w) => f.format(w + adj);
  }

  function render() {
    const L = env.L(), S = L.shell, fmt = env.fmt();
    const ws = engine.get('weekStart') || 0;
    const first = month;
    const lead = (D.weekday(first) - ws + 7) % 7;
    const start = first - lead * D.DAY;
    const inView = new Set(engine.range.days);
    const t = today();
    const hij = hijriDay();
    const dows = [];
    for (let i = 0; i < 7; i++) dows.push(`<span class="dow" aria-hidden="true">${esc(fmt.dow(start + i * D.DAY))}</span>`);
    let cells = '';
    // six weeks: the grid keeps its height when the month changes
    for (let i = 0; i < 42; i++) {
      const w = start + i * D.DAY;
      const out = new Date(w).getUTCMonth() !== new Date(first).getUTCMonth();
      const cls = `mw-mc-day${out ? ' out' : ''}${inView.has(D.dayKey(w)) ? ' inview' : ''}${w === t ? ' today' : ''}`;
      cells += `<button type="button" class="${cls}" data-day="${D.dayKey(w)}" tabindex="${w === focusDay ? 0 : -1}"`
        + ` aria-label="${esc(fmt.dayLabel(w, true) + (inView.has(D.dayKey(w)) ? ', ' + S.inView : ''))}"${w === t ? ' aria-current="date"' : ''}>`
        + `<span class="g">${esc(fmt.dayNum(w))}</span>${hij ? `<span class="h">${esc(hij(w))}</span>` : ''}</button>`;
    }
    el.setAttribute('aria-label', S.pickDate);
    el.innerHTML = `<div class="mw-mc-head">`
      + `<button type="button" class="mw-iconbtn" data-mc="-1" aria-label="${esc(S.prevMonth)}">${icon('prev', 'flip')}</button>`
      + `<b aria-live="polite">${esc(fmt.month(first, true))}</b>`
      + `<button type="button" class="mw-iconbtn" data-mc="1" aria-label="${esc(S.nextMonth)}">${icon('next', 'flip')}</button></div>`
      + `<div class="mw-mc-grid">${dows.join('')}${cells}</div>`;
  }

  /** show the month of `w` with `w` focusable (and focused when `focus`) */
  function show(/** @type {number} */ w, focus = false) {
    focusDay = D.dayStart(w);
    month = D.startOf(focusDay, 'month');
    render();
    if (focus) /** @type {HTMLElement|null} */ (el.querySelector(`[data-day="${D.dayKey(focusDay)}"]`))?.focus();
  }

  function openAt(/** @type {HTMLElement} */ a) {
    anchor = a;
    open = true;
    el.hidden = false;
    show(D.toWall(engine.date), false);
    place(el, a.getBoundingClientRect(), 'below', isRtl(root));
    el.classList.add('open');
    a.setAttribute('aria-expanded', 'true');
    /** @type {HTMLElement|null} */ (el.querySelector('[tabindex="0"]'))?.focus();
  }

  function close(restoreFocus = true) {
    if (!open) return;
    open = false;
    el.classList.remove('open');
    el.hidden = true;
    if (anchor) {
      anchor.setAttribute('aria-expanded', 'false');
      if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
    }
  }

  function pick(/** @type {string} */ day) { close(true); env.onPick(day); }

  const onClick = (/** @type {MouseEvent} */ e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button');
    if (!b) return;
    if (b.dataset.mc) show(D.add(focusDay, +b.dataset.mc, 'month'));
    else if (b.dataset.day) pick(b.dataset.day);
  };
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (!t.dataset.day) return;
    const rtl = isRtl(root);
    const ws = engine.get('weekStart') || 0;
    const pos = (D.weekday(focusDay) - ws + 7) % 7;
    /** @type {number|null} */
    let to = null;
    switch (e.key) {
      case 'ArrowLeft': to = focusDay + (rtl ? 1 : -1) * D.DAY; break;
      case 'ArrowRight': to = focusDay + (rtl ? -1 : 1) * D.DAY; break;
      case 'ArrowUp': to = focusDay - 7 * D.DAY; break;
      case 'ArrowDown': to = focusDay + 7 * D.DAY; break;
      case 'Home': to = focusDay - pos * D.DAY; break;
      case 'End': to = focusDay + (6 - pos) * D.DAY; break;
      case 'PageUp': to = D.add(focusDay, e.shiftKey ? -12 : -1, 'month'); break;
      case 'PageDown': to = D.add(focusDay, e.shiftKey ? 12 : 1, 'month'); break;
      case 'Enter': case ' ': e.preventDefault(); e.stopPropagation(); pick(t.dataset.day); return;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
    show(to, true);
  };
  // a press outside closes it (the title button toggles it itself)
  const onDocDown = (/** @type {Event} */ e) => {
    const t = /** @type {Node} */ (e.target);
    if (open && !el.contains(t) && !(anchor && anchor.contains(t))) close(false);
  };
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  root.ownerDocument.addEventListener('pointerdown', onDocDown, true);

  return {
    open: openAt,
    close,
    get isOpen() { return open; },
    el,
    destroy() {
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      root.ownerDocument.removeEventListener('pointerdown', onDocDown, true);
      el.remove();
    }
  };
}
