// @ts-check
/**
 * Mawid scheduler: hover card, pinned quick-action card and slot card (and the slot card)
 *
 *   - Hover card: one shared card per instance, shown after `ui.hoverDelay` (400 ms) over an
 *     appointment or when it gets keyboard focus (linked with aria-describedby).
 *     `templates.hoverCard(event, h, ctx)` replaces the content; returning '' shows none.
 *   - Pinned card (menuOnClick: false): a click pins the card, so its text can be copied, with
 *     the host's buttons from `quickActions(event)`; a button emits `quickAction`.
 *   - Slot card: after `ui.slotCardDelay` (650 ms) of rest over an empty slot, how full the slot
 *     is (places free, or the overbook rule outside the clinic hours).
 *
 * @module mawid/ui/card
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { esc, h, setHTML } from '../render/dom.js';
import { icon } from '../render/icons.js';
import * as Capsules from '../render/capsules.js';
import * as D from '../core/date.js';
import { place, createPop, isRtl } from './popup.js';

let seq = 0;

/**
 * **CREATE THE CARDS OF ONE INSTANCE**
 * @param {HTMLElement} root
 * @param {any} I  the interaction context (src/interaction/index.js)
 * @return {{ hover(id: any, anchor: HTMLElement): void, show(id: any, anchor: HTMLElement, pinned: boolean): boolean,
 *   hide(force?: boolean): void, slot(get: () => ({ ctx: any, box: import('./popup.js').Box }|null)): void, hideSlot(): void,
 *   readonly pinned: any, readonly el: HTMLElement, readonly slotEl: HTMLElement, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createCards(root, I) {
  const engine = I.engine;
  const card = createPop(root, 'mw-card');
  const slotEl = createPop(root, 'mw-slotcard');
  const id = `mw-card-${++seq}`;
  card.id = id;
  slotEl.setAttribute('role', 'tooltip');
  /** @type {any} */
  let pinned = null;
  /** @type {HTMLElement|null} */
  let anchorEl = null;
  /** @type {any} */
  let hoverTimer = null;
  /** @type {any} */
  let slotTimer = null;
  /** @type {any[]} */
  let actions = [];
  const ui = () => engine.get('ui') || {};
  const delay = (/** @type {string} */ k, /** @type {number} */ d) => { const v = ui()[k]; return Number.isFinite(v) ? v : d; };

  /** the card's content for one appointment, or '' for none */
  function content(/** @type {any} */ rec, /** @type {boolean} */ pin) {
    const cap = I.ui.capsuleOf(rec);
    const res = engine.resources.get(rec.resourceId);
    const tpl = (engine.get('templates') || {}).hoverCard;
    const ctx = { resource: res, capsule: cap, pinned: pin };
    let body;
    if (typeof tpl === 'function') {
      const out = tpl(rec, h, ctx);
      if (!out) return '';
      body = String(out);
    } else {
      const L = I.L();
      const m = Capsules.model(cap, { theme: 'ticket-stub', step: I.ui.stepOf(rec.resourceId), fmt: I.fmt(), icon, L: { status: L.status, ref: L.ref, min: L.min, patients: L.patients, expand: L.expand } });
      const rows = [
        m.ref ? `<dt>${esc(L.ref)}</dt><dd>${esc(m.ref)}</dd>` : '',
        m.accessLabel ? `<dt></dt><dd>${esc(m.accessLabel)}</dd>` : '',
        engine.mode === 'multi' && res ? `<dt></dt><dd>${esc(res.name)}</dd>` : ''
      ].join('');
      body = `<div class="mw-card-head s-${esc(m.status)}"><span class="bar"></span><div class="mw-card-main">`
        + `<div class="mw-card-name">${esc(m.name)}</div>`
        + `<div class="mw-card-time">${esc(I.fmt().dayLabel(D.toWall(rec.start)))} · ${esc(I.span(D.toWall(rec.start), D.toWall(rec.end)))}</div></div>`
        + `<span class="mw-status-chip">${icon(Capsules.STATUS_GLYPH[m.status] || 'dot')}${esc(m.statusLabel)}</span></div>`
        + (rows ? `<dl>${rows}</dl>` : '');
    }
    actions = [];
    if (pin) {
      const qa = engine.get('quickActions');
      actions = typeof qa === 'function' ? (qa(rec) || []).filter((/** @type {any} */ a) => a && !a.hidden) : [];
      if (actions.length) {
        body += `<div class="mw-qa" data-s="--n:${Math.min(actions.length, 5)}">` + actions.map((a, k) => `<button type="button" data-qa="${k}"${a.disabled ? ' disabled' : ''}${a.danger ? ' class="danger"' : ''}>${a.icon ? icon(a.icon) : ''}<span>${esc(a.label || a.id)}</span></button>`).join('') + '</div>';
      }
    }
    return body;
  }

  /**
   * **SHOW THE CARD OF ONE APPOINTMENT**
   * @return {boolean} false when there is nothing to show
   */
  function show(/** @type {any} */ eid, /** @type {HTMLElement} */ anchor, /** @type {boolean} */ pin) {
    clearTimeout(hoverTimer);
    hideSlot();
    const rec = engine.events.get(eid);
    if (!rec || !anchor.isConnected) return false;
    const html = content(rec, pin);
    if (!html) { hide(true); return false; }
    if (pinned !== null && pinned !== rec.id) I.ui.mark(pinned, null);
    detach();
    if (I.notePopup) I.notePopup();   // the grid's scroll now (pointer.js: a later scroll closes it)
    setHTML(card, html);
    card.dataset.id = String(rec.id);
    if (pin) {
      pinned = rec.id;
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', I.L().cardOf(rec.title));
      I.ui.mark(rec.id, 'pinned');
    } else {
      card.setAttribute('role', 'tooltip');
      card.removeAttribute('aria-label');
      anchor.setAttribute('aria-describedby', id);
    }
    anchorEl = anchor;
    place(card, anchor.getBoundingClientRect(), 'side', isRtl(root));
    card.classList.add('open');
    return true;
  }
  function detach() { if (anchorEl && anchorEl.getAttribute('aria-describedby') === id) anchorEl.removeAttribute('aria-describedby'); anchorEl = null; }

  /** hide the card; a pinned card stays unless forced */
  function hide(force = false) {
    clearTimeout(hoverTimer);
    if (pinned !== null && !force) return;
    if (pinned !== null) { I.ui.mark(pinned, null); pinned = null; }
    card.classList.remove('open');
    detach();
  }

  function hideSlot() { clearTimeout(slotTimer); slotEl.classList.remove('open'); }

  /** the slot card's text: how full the slot is, or what booking there would be */
  function slotHtml(/** @type {any} */ ctx) {
    const L = I.L(), f = I.fmt();
    const u = ctx.usage;
    const at = esc(I.span(D.toWall(ctx.start), D.toWall(ctx.end)));
    let body;
    if (!u.hasAvailability) body = `<span class="muted">${esc(L.noHours)}</span>`;
    else if (u.blocked) body = `<b>${at}</b><br><span class="muted">${esc(L.reasons.blocked)}</span>`;
    else if (u.inAvailability) {
      const name = ctx.timespan && ctx.timespan.label ? esc(ctx.timespan.label) + ' · ' : '';
      body = `<b>${name}${at}</b><br><span class="muted">${esc(u.free ? L.free(f.num(u.free), f.num(u.perSlot)) : L.slotFull)}</span>`;
    } else {
      body = `<b>${at}</b><br><span class="muted">${esc(L.outside)}<br>${esc(L.obLeft(f.num(u.overbookToday), Number.isFinite(u.overbookLimit) ? f.num(u.overbookLimit) : undefined))}</span>`;
    }
    if (engine.mode === 'multi' && ctx.resource) body = `<span class="muted">${esc(ctx.resource.name)}</span><br>` + body;
    return body;
  }

  const onCardClick = (/** @type {MouseEvent} */ ev) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest('button[data-qa]'));
    if (!b || pinned === null) return;
    const a = actions[Number(b.dataset.qa)];
    const rec = engine.events.get(pinned);
    if (!a || a.disabled || !rec) return;
    engine.emit('quickAction', a.id, rec);
    if (typeof a.run === 'function') a.run(rec);
  };
  card.addEventListener('click', onCardClick);

  return {
    show,
    hover(eid, anchor) {
      if (ui().hoverCard === false || pinned !== null) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => show(eid, anchor, false), delay('hoverDelay', 400));
    },
    hide,
    /** after a rest over an empty slot; `get` measures only when the card is due */
    slot(get) {
      hideSlot();
      if (ui().slotCard === false || pinned !== null) return;
      slotTimer = setTimeout(() => {
        const s = get();
        if (!s) return;
        setHTML(slotEl, slotHtml(s.ctx));
        place(slotEl, s.box, 'side', isRtl(root));
        slotEl.classList.add('open');
      }, delay('slotCardDelay', 650));
    },
    hideSlot,
    get pinned() { return pinned; },
    el: card, slotEl,
    destroy() {
      clearTimeout(hoverTimer); clearTimeout(slotTimer);
      card.removeEventListener('click', onCardClick);
      detach();
      card.remove(); slotEl.remove();
    }
  };
}
