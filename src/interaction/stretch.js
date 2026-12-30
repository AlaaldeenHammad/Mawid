// @ts-check
/**
 * Mawid scheduler: stretch to select and echo (multi-clinic)
 *
 * Pressing on empty space and dragging selects whole slots: the slot under the pointer is
 * always included in both directions, every slot is checked on its own (the coloured
 * segments in the gutter), and the verdict shows before release. Esc cancels. On release a
 * valid range becomes a draft and `createRequest` asks the host to open its form; the draft
 * goes away when the host calls `ctx.close()`, an appointment is added there, or the clerk
 * starts something else.
 *
 * Echo (multi mode): while one clinic is stretched, the same time is checked in every other
 * clinic on screen, each on its own slot grid, with the nearest free start when it isn't free.
 *
 * @module mawid/interaction/stretch
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import * as Capsules from '../render/capsules.js';
import { esc, setHTML } from '../render/dom.js';
import { minutesAt, slotIn, createPill } from './shared.js';

/**
 * **START A STRETCH**
 * @param {any} I
 * @param {{ col: import('./shared.js').SnapCol, x: number, y: number }} press
 * @param {import('./shared.js').Snapshot} snap
 * @return {import('./drag.js').Gesture|null}
 * @author Alaaldeen Hammad
 */
export function startStretch(I, press, snap) {
  const { engine, ui, root } = I;
  const col = press.col;
  const res = engine.resources.get(col.resourceId);
  if (engine.get('readonly') || (res && res.readOnly)) { I.refuse('create', 'readonly', { resourceId: col.resourceId }, null); return null; }
  const g = snap.g;
  const doc = root.ownerDocument;
  const L = I.L();
  const a = slotIn(col, minutesAt(snap, press.y, ui.scroll()), I.din(col).timespans, g);
  const el = doc.createElement('div');
  el.className = 'mw-stretch';
  col.el.appendChild(el);
  const pill = createPill(root);
  /** @type {HTMLElement[]} */
  const echoes = [];
  let key = '';
  /** @type {{ start: number, end: number, v: any, reason: string|null, slot: any }|null} */
  let sel = null;

  function draw(/** @type {number} */ s, /** @type {number} */ e, /** @type {any} */ slot) {
    const v = engine.check(col.resourceId, s, e);
    let reason = v.ok ? null : v.reason || 'full';
    const ctx = { resourceId: col.resourceId, start: D.toWallString(s), end: D.toWallString(e), overbook: v.overbook };
    if (!reason && !engine.can('create', ctx)) reason = 'notAllowed';
    sel = { start: s, end: e, v, reason, slot };
    const top = g.y((s - col.d0) / D.MINUTE), bot = g.y((e - col.d0) / D.MINUTE);
    const tone = reason ? ' bad' : v.overbook ? ' warn' : '';
    el.className = 'mw-stretch' + tone;
    el.style.top = top + 'px';
    el.style.height = bot - top + 'px';
    const draft = { id: 'draft', start_date: s, end_date: e, text: L.status.draft, status: 'draft', accessLabel: slot.timespan && slot.timespan.label ? slot.timespan.label : '' };
    setHTML(el, Capsules.render(draft, { ...ui.capsuleCtx(col.resourceId, bot - top), style: '' })
      + `<div class="mw-stretch-segs">${v.segs.map((/** @type {any} */ x) => `<i class="${esc(x.state)}"></i>`).join('')}</div>`);
    const f = I.fmt();
    const span = I.span(s, e);
    if (reason) pill.set(I.reason(reason), 'bad');
    else if (v.overbook) pill.set(L.stretchOb(span), 'warn');
    else pill.set(L.stretchTip(span, L.min(f.num(Math.round((e - s) / D.MINUTE))), L.slots(f.num(v.segs.length))), '');
    if (engine.mode === 'multi') echo(s, e);
  }

  /** the same time in every other clinic on screen */
  function echo(/** @type {number} */ s, /** @type {number} */ e) {
    echoes.splice(0).forEach(x => x.remove());
    for (const oc of snap.cols) {
      if (oc.key === col.key) continue;
      const st = oc.step * D.MINUTE;
      // the other clinic's own slots that cover this time
      const a2 = oc.d0 + Math.floor((s - oc.d0) / st) * st, b2 = oc.d0 + Math.ceil((e - oc.d0) / st) * st;
      const din = I.din(oc);
      let state, label;
      if (!din.timespans.some((/** @type {any} */ t) => t.rec.kind === 'available')) { state = 'closed'; label = L.notOpen; }
      else {
        const v = engine.check(oc.resourceId, a2, b2);
        const segs = v.segs.map((/** @type {any} */ x) => x.state);
        state = v.ok && !v.overbook ? 'free' : segs.every((/** @type {string} */ x) => x === 'ob') ? 'closed' : segs.includes('ok') ? 'partial' : 'full';
        label = L.echo[state];
        if (state !== 'free') {
          const n = engine.findFree(oc.resourceId, a2, (b2 - a2) / D.MINUTE, { maxDistance: 120 });
          if (n !== null) label = L.echo.at(I.time(D.toWall(n)));
        }
      }
      const x = doc.createElement('div');
      x.className = 'mw-echo ' + state;
      const top = g.y((a2 - oc.d0) / D.MINUTE);
      x.style.top = top + 'px';
      x.style.height = g.y((b2 - oc.d0) / D.MINUTE) - top + 'px';
      x.innerHTML = `<span>${esc(label)}</span>`;
      oc.el.appendChild(x);
      echoes.push(x);
    }
  }

  const clear = () => { el.remove(); echoes.splice(0).forEach(x => x.remove()); };

  return {
    type: 'stretch',
    move(p) {
      pill.at(p.x, p.y);
      const b = slotIn(col, minutesAt(snap, p.y, ui.scroll()), I.din(col).timespans, g);
      const k = b.start + '|' + b.end;
      if (k === key) return;
      key = k;
      draw(Math.min(a.start, b.start), Math.max(a.end, b.end), b.start <= a.start ? b : a);
    },
    end(commit) {
      pill.remove();
      const x = sel; sel = null;
      if (!commit || !x) { clear(); return; }
      if (x.reason) { clear(); I.refuse('create', x.reason, { resourceId: col.resourceId, start: D.toWallString(x.start), end: D.toWallString(x.end) }, null); return; }
      el.classList.add('pending');
      I.requestCreate(I.rangeCtx(col, x.start, x.end, x.v, x.slot.timespan), clear);
    }
  };
}
