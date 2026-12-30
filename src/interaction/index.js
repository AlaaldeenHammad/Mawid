// @ts-check
/**
 * Mawid scheduler: interaction layer (Phase 3)
 *
 * Wires the gestures (pointer.js: drag, resize, stretch), the keyboard, the context menu and
 * the cards to one instance, and holds the actions they share:
 *
 *   action    before-event (can veto)             then
 *   create    beforeEventCreate(ctx)              createRequest(ctx): the host opens its form
 *   edit      (none)                              editRequest(event, ctx)
 *   move      beforeEventMove(event, target)      events.update(): optimistic, reverts if refused
 *   resize    beforeEventResize(event, range)     events.update()
 *   remove    beforeEventRemove(event)            events.remove()
 *
 * `target.patch` / `range.patch` (an empty object) lets a before-event handler add fields to
 * the saved change, e.g. an overbook flag when target.overbook is true.
 * A move or resize the rules refuse is reported with `refused` { action, reason, message, ctx }
 * and read out in the live region; nothing is saved. The core decides (engine.check: the
 * counting rules) and the host's `can(action, ctx)` hint is asked too; the server stays the authority.
 *
 * @module mawid/interaction
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { slotIn, recOf } from './shared.js';
import { createPointer } from './pointer.js';
import { createKeyboard } from './keyboard.js';
import { createMenu } from '../ui/menu.js';
import { createCards } from '../ui/card.js';

const LRI = '⁦', PDI = '⁩';   // isolate a time range so RTL never flips it

/**
 * **INTERACTION FOR ONE INSTANCE**
 * @param {HTMLElement} root
 * @param {any} engine
 * @param {any} view  createTimeGrid() result
 * @return {{ api: Record<string, any>, I: any, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createInteraction(root, engine, view) {
  const ui = view.ui;
  /** dayInput per column, kept for one gesture (capacity input; cleared when data changes) */
  /** @type {Map<string, any>} */
  const dins = new Map();

  /** @type {any} */
  const I = {
    root, engine, ui,
    gesture: null,
    /** shell shortcuts (Phase 4): (key, event) → handled */
    /** @type {((k: string, ev: KeyboardEvent) => boolean)|null} */
    shellKey: null,
    /** the shell's form frame (0.9.1): opens createRequest's form via ctx.open() */
    /** @type {((o: any) => any)|null} */
    openForm: null,
    /** @type {{ rd: string, close(): void }|null} */
    draft: null,
    L: () => ui.L(),
    fmt: () => ui.fmt(),
    time: (/** @type {number} */ w) => ui.fmt().time(w),
    span: (/** @type {number} */ a, /** @type {number} */ b) => LRI + ui.L().span(ui.fmt().time(a), ui.fmt().time(b)) + PDI,
    when: (/** @type {number} */ w) => `${ui.fmt().dayLabel(w)} ${LRI}${ui.fmt().time(w)}${PDI}`,
    minutesOf: (/** @type {string} */ w) => D.minutesOfDay(D.toWall(w)),
    reason: (/** @type {string} */ code) => ui.L().reasons[code] || ui.L().reasons.vetoed,
    /** a failed save, as announced: the host's message for the clerk when it gave one (error.userMessage), as the toast shows it (R5) */
    failed(/** @type {any} */ err) {
      const um = err && typeof err.userMessage === 'string' ? err.userMessage.trim() : '';
      return um ? `${um} ${ui.L().reasons.putBack}` : ui.L().reasons.failed;
    },
    announce: (/** @type {string} */ t) => ui.announce(t),
    din(/** @type {any} */ col) {
      let d = dins.get(col.key);
      if (!d) { d = engine.dayInput(col.resourceId, col.d0); dins.set(col.key, d); }
      return d;
    },
    resetDin: () => dins.clear(),
    /** column facts by key: { key, day, resourceId, d0, step, el } */
    colInfo(/** @type {string} */ key) {
      const c = engine.columns().find((/** @type {any} */ x) => x.key === key);
      return c ? { key, day: c.day, resourceId: c.resourceId, d0: D.toWall(c.day), step: ui.stepOf(c.resourceId), el: ui.colEl(key) } : null;
    },

    /**
     * **WHY AN APPOINTMENT CAN'T BE CHANGED** (null: it can)
     * @param {any} rec
     * @param {'move'|'resize'|'remove'|'edit'} action
     */
    lockReason(rec, action) {
      const res = engine.resources.get(rec.resourceId);
      if (engine.get('readonly') || rec.readonly) return 'locked';
      if (res && res.readOnly) return 'readonly';
      if (action !== 'remove' && action !== 'edit' && rec.status === 'referral') return 'referral';
      if (action === 'move' && rec.movable === false) return 'fixed';
      // Phase 5: one change at a time per appointment; a refusal of the first would undo the second
      if (action !== 'edit' && engine.events.isPending(rec.id)) return 'pending';
      if (!engine.can(action, { event: rec })) return 'notAllowed';
      return null;
    },

    /** report a refused action: event, live region, a shake on the appointment */
    refuse(/** @type {string} */ action, /** @type {string} */ reason, /** @type {any} */ ctx, /** @type {HTMLElement|null} */ el) {
      const message = I.reason(reason);
      engine.emit('refused', { action, reason, message, ctx });
      I.announce(message);
      if (el && el.isConnected) {
        el.classList.remove('shake');
        void el.offsetWidth;   // restart the animation
        el.classList.add('shake');
        setTimeout(() => el.classList.remove('shake'), 400);
      }
    },

    // ---------- contexts (what is under the pointer) ----------
    /** a context with preventDefault(), so a click handler can skip the default action */
    base(/** @type {any} */ o, /** @type {Event|null} */ native) {
      const ctx = { ...o, nativeEvent: native, defaultPrevented: false, preventDefault() { ctx.defaultPrevented = true; }, can: (/** @type {string} */ a) => engine.can(a, ctx) };
      return ctx;
    },
    eventCtx(/** @type {any} */ rec, /** @type {Event|null} */ native) {
      const ts = engine.capacity(rec.resourceId, rec.start).timespan;
      return I.base({ type: 'event', event: rec, resourceId: rec.resourceId, resource: engine.resources.get(rec.resourceId), day: D.dayKey(D.toWall(rec.start)), start: rec.start, end: rec.end, timespan: ts }, native);
    },
    slotCtx(/** @type {any} */ col, /** @type {any} */ slot, /** @type {Event|null} */ native) {
      return I.rangeCtx(col, slot.start, slot.end, engine.check(col.resourceId, slot.start, slot.end), slot.timespan, native, 'slot');
    },
    rangeCtx(/** @type {any} */ col, /** @type {number} */ s, /** @type {number} */ e, /** @type {any} */ verdict, /** @type {any} */ ts, /** @type {Event|null} */ native = null, type = 'range') {
      return I.base({
        type, event: null, resourceId: col.resourceId, resource: engine.resources.get(col.resourceId), day: col.day,
        start: D.toWallString(s), end: D.toWallString(e), slots: verdict.segs.length, overbook: verdict.overbook,
        verdict, usage: engine.capacity(col.resourceId, s), timespan: ts || null
      }, native);
    },
    /** the slot under a client y in a column element (measures the column: clicks only) */
    slotCtxAt(/** @type {HTMLElement} */ colEl, /** @type {number} */ y, /** @type {Event|null} */ native) {
      const col = I.colInfo(/** @type {string} */ (colEl.dataset.key));
      if (!col) return null;
      const g = ui.geometry();
      const m = g.first + (y - colEl.getBoundingClientRect().top) / g.H * g.unit;
      return I.slotCtx(col, slotIn(col, m, engine.dayInput(col.resourceId, col.d0).timespans, g), native);
    },

    // ---------- actions ----------
    /**
     * **ASK THE HOST TO CREATE**
     * @param {any} ctx  a range or slot context
     * @param {() => void} [onClose]  removes the draft
     */
    async requestCreate(ctx, onClose) {
      if (I.draft) I.draft.close();
      let open = true;
      const rd = ctx.resourceId + '|' + ctx.day;
      const close = () => { if (!open) return; open = false; if (onClose) onClose(); if (I.draft && I.draft.close === close) I.draft = null; };
      ctx.close = close;
      // ctx.open(form): the host's form in the creation surface (drawer or modal, per
      // appointmentCreationMode); closing the form removes the draft
      ctx.open = (/** @type {any} */ o) => {
        if (!I.openForm) throw new Error('ctx.open(): the form frame is not available');
        const done = o && o.onClose;
        return I.openForm({ purpose: 'create', ...o, onClose: (/** @type {string} */ r) => { try { if (done) done(r); } finally { close(); } } });
      };
      I.draft = { rd, close };
      if (!ctx.verdict.ok) { close(); I.refuse('create', ctx.verdict.reason || 'full', ctx, null); return; }
      const res = ctx.resource;
      if (engine.get('readonly') || (res && res.readOnly)) { close(); I.refuse('create', 'readonly', ctx, null); return; }
      if (!ctx.can('create')) { close(); I.refuse('create', 'notAllowed', ctx, null); return; }
      if (!(await engine.ask('beforeEventCreate', ctx))) { close(); return; }
      if (!open) return;
      if (!engine.listens('createRequest')) { close(); return; }
      engine.emit('createRequest', ctx);
    },
    requestEdit(/** @type {any} */ rec, /** @type {any} */ ctx) {
      engine.emit('editRequest', rec, ctx || I.eventCtx(rec, null));
    },
    async remove(/** @type {any} */ rec) {
      const why = I.lockReason(rec, 'remove');
      if (why) { I.refuse('remove', why, { event: rec }, ui.capEl(rec.id)); return; }
      if (!(await engine.ask('beforeEventRemove', rec))) return;
      // the appointment has keyboard focus (Delete, or its menu gave focus back to it): once it is
      // gone, the slot cursor takes its place, so focus doesn't fall to the page (R5, screen-reader pass)
      const doc = root.ownerDocument, capEl = ui.capEl(rec.id);
      const colKey = capEl && doc.activeElement === capEl ? /** @type {HTMLElement|null} */ (capEl.closest('.mw-col'))?.dataset.key : null;
      const keepFocus = () => {
        if (!colKey || engine.isDestroyed) return;
        view.flush();
        const now = doc.activeElement;
        if (!now || now === doc.body || !now.isConnected) keys.moveTo(colKey, D.toWall(rec.start));
      };
      const removing = engine.events.remove(rec.id);
      keepFocus();   // the removal shows at once (optimistic)
      try { await removing; I.announce(I.L().removed(rec.title)); }
      catch (e) { if (!engine.isDestroyed) I.announce(I.failed(e)); }
    },
    /** @param {any} rec @param {{resourceId: any, start: string, end: string, overbook: boolean}} target */
    async commitMove(rec, target) {
      const t = { ...target, patch: {} };
      if (!(await engine.ask('beforeEventMove', rec, t))) { I.refuse('move', 'vetoed', { event: rec, ...target }, ui.capEl(rec.id)); return; }
      try {
        await engine.events.update(rec.id, { ...t.patch, start: t.start, end: t.end, resourceId: t.resourceId });
        const L = I.L(), w = D.toWall(t.start);
        const res = engine.resources.get(t.resourceId);
        I.announce(t.resourceId !== rec.resourceId && res ? L.movedTo(I.when(w), res.name) : L.moved(I.when(w)));
      } catch (e) { if (!engine.isDestroyed) I.announce(I.failed(e)); }
    },
    /** @param {any} rec @param {{start: string, end: string}} range */
    async commitResize(rec, range) {
      const r = { ...range, patch: {} };
      if (!(await engine.ask('beforeEventResize', rec, r))) { I.refuse('resize', 'vetoed', { event: rec, ...range }, ui.capEl(rec.id)); return; }
      try {
        await engine.events.update(rec.id, { ...r.patch, start: r.start, end: r.end });
        I.announce(I.L().resized(I.span(D.toWall(r.start), D.toWall(r.end))));
      } catch (e) { if (!engine.isDestroyed) I.announce(I.failed(e)); }
    },

    // ---------- menu ----------
    /** the built-in items: a host's contextMenu.items(ctx, defaults) can keep, reorder or replace them */
    defaultItems(/** @type {any} */ ctx) {
      const L = I.L();
      if (ctx.event) {
        const rec = ctx.event;
        return [
          { id: 'edit', label: L.menu.edit, icon: 'edit', hidden: !engine.listens('editRequest'), run: () => I.requestEdit(rec, ctx) },
          { type: 'separator' },
          { id: 'remove', label: L.menu.remove, icon: 'cancel', danger: true, shortcut: 'Del', hidden: !!I.lockReason(rec, 'remove'), run: () => I.remove(rec) }
        ];
      }
      const v = ctx.verdict;
      return [
        { id: 'new', label: v.overbook ? L.menu.overbook : L.menu.newAppt, icon: v.overbook ? 'ob' : 'plus', disabled: !v.ok || !ctx.can('create'), hidden: !engine.listens('createRequest'), run: () => I.requestCreate(ctx) },
        { type: 'separator' },
        { id: 'findFree', label: L.menu.findFree, icon: 'search', run: () => api.nextFree() }
      ];
    },
    openMenuFor(/** @type {any} */ ctx, /** @type {{x: number, y: number}} */ at, /** @type {HTMLElement|null} */ opener) {
      I.cards.hide(true);
      I.cards.hideSlot();
      const defs = I.defaultItems(ctx);
      const host = engine.get('contextMenu');
      let items = defs;
      if (host && typeof host.items === 'function') {
        try { items = host.items(ctx, defs) || []; }
        catch (e) { engine.emit('warning', { code: 'E_HANDLER', message: `contextMenu.items threw: ${/** @type {any} */ (e).message}`, cause: e }); items = defs; }
      }
      const L = I.L();
      const res = ctx.resource;
      const head = ctx.event
        ? `${ctx.event.title} · ${I.time(D.toWall(ctx.event.start))}`
        : (engine.mode === 'multi' && res ? res.name + ' · ' : '') + L.menu.slotAt(I.when(D.toWall(ctx.start)));
      if (I.notePopup) I.notePopup();   // the grid's scroll now (pointer.js: a later scroll closes it)
      return I.menu.open(items, at, head, ctx, opener);
    },
    closePopups() { I.menu.close(false); I.cards.hide(true); I.cards.hideSlot(); },
    cancelGesture() { pointer.cancel(); }
  };

  I.cards = createCards(root, I);
  I.menu = createMenu(root, {
    label: () => I.L().menu.label,
    onPick(item, ctx) {
      engine.emit('menuClick', item.id, ctx);
      if (typeof item.run === 'function') item.run(ctx);
    }
  });
  const pointer = createPointer(I);
  const keys = createKeyboard(I);

  // the view rebuilt its columns (navigation, mode, options): drop what was drawn on the old ones
  ui.onSkeleton = () => {
    if (I.gesture) pointer.cancel();
    if (I.draft) I.draft.close();
    I.closePopups();
    keys.attach();
  };
  const offs = [
    engine.on('dataChange', (/** @type {any} */ c) => {
      dins.clear();
      // an appointment saved where the draft is: the draft has done its job
      if (I.draft && c.added && c.added.size && c.days && c.days.has(I.draft.rd)) I.draft.close();
    }),
    engine.on('commitError', (/** @type {any} */ info) => I.announce(I.failed(info && info.error)))
  ];
  root.dataset.resize = (engine.get('drag') || {}).resize ? 'on' : 'off';
  offs.push(engine.on('configChange', (/** @type {string[]} */ ch) => { if (ch.includes('drag')) root.dataset.resize = engine.get('drag').resize ? 'on' : 'off'; }));

  /** @type {Record<string, any>} */
  const api = {
    /**
     * **OPEN THE CONTEXT MENU**
     * @param {{ eventId?: any, resourceId?: any, start?: any }} target  an appointment, or a slot
     * @param {{x: number, y: number}} [at]  default: below the appointment, or the slot's column
     * @return {boolean}
     */
    openMenu(target, at) {
      if (target.eventId !== undefined) {
        const rec = recOf(engine, String(target.eventId)) || engine.events.get(target.eventId);
        if (!rec) return false;
        const el = ui.capEl(rec.id);
        const r = el ? el.getBoundingClientRect() : root.getBoundingClientRect();
        return I.openMenuFor(I.eventCtx(rec, null), at || { x: r.left + 10, y: r.bottom }, el);
      }
      const w = D.toWall(target.start);
      const col = engine.columns().find((/** @type {any} */ c) => c.resourceId === target.resourceId && c.day === D.dayKey(w));
      if (!col) return false;
      const info = /** @type {any} */ (I.colInfo(col.key));
      const ctx = I.slotCtx(info, slotIn(info, D.minutesOfDay(w), engine.dayInput(info.resourceId, info.d0).timespans, ui.geometry()), null);
      const r = info.el ? info.el.getBoundingClientRect() : root.getBoundingClientRect();
      return I.openMenuFor(ctx, at || { x: r.left + 10, y: r.top + 10 }, null);
    },
    closePopups: () => I.closePopups(),
    /** stop a drag, resize or stretch in progress (nothing is saved) */
    cancelGesture: () => pointer.cancel(),
    /** what is under a pointer event inside the grid, or null */
    getActionData(/** @type {Event} */ ev) {
      const t = /** @type {HTMLElement} */ (ev.target);
      if (!t || !t.closest || !ui.grid.contains(t)) return null;
      const evEl = /** @type {HTMLElement|null} */ (t.closest('.mw-ev[data-id]'));
      const rec = evEl ? recOf(engine, evEl.dataset.id) : null;
      if (rec) return I.eventCtx(rec, ev);
      const colEl = /** @type {HTMLElement|null} */ (t.closest('.mw-col'));
      return colEl ? I.slotCtxAt(colEl, /** @type {MouseEvent} */ (ev).clientY, ev) : null;
    },
    /** scroll so a time of day ('08:30' or minutes) is in view */
    scrollToTime(/** @type {string|number} */ t) {
      const m = typeof t === 'number' ? t : (([h, mm]) => h * 60 + (mm || 0))(String(t).split(':').map(Number));
      if (Number.isFinite(m)) ui.scrollToMinutes(m);
    },
    /**
     * **FOCUS AN APPOINTMENT** (goes to its date first when it isn't on screen)
     * @return {Promise<boolean>}
     */
    async focus(/** @type {any} */ id) {
      const rec = engine.events.get(id);
      if (!rec) return false;
      if (!ui.capEl(rec.id)) {
        if (!engine.columns().some((/** @type {any} */ c) => c.day === D.dayKey(D.toWall(rec.start)))) await engine.setDate(rec.start);
        view.flush();
      }
      api.scrollToTime(I.minutesOf(rec.start));
      view.flush();
      const el = ui.capEl(rec.id);
      if (!el) return false;
      if (!el.innerHTML) view.flush();
      el.focus({ preventScroll: true });
      return true;
    },
    /**
     * **SHOW THE NEXT FREE SLOT ON SCREEN**
     * @description The earliest slot from now on, across every column on screen, where one
     *   appointment fits without an overbook. It is highlighted, scrolled to, gets the keyboard
     *   cursor and is read out.
     * @return {{ resourceId: any, start: string, end: string }|null}
     */
    nextFree() {
      const f = engine.get('now');
      const now = D.toWall(f ? f() : new Date());
      /** @type {{ col: any, s: number, e: number }|null} */
      let best = null;
      for (const c of engine.columns()) {
        const info = /** @type {any} */ (I.colInfo(c.key));
        const din = engine.dayInput(c.resourceId, info.d0);
        const step = din.rules.step * D.MINUTE;
        const spans = din.timespans.filter((/** @type {any} */ t) => t.rec.kind === 'available').sort((/** @type {any} */ a, /** @type {any} */ b) => a.s - b.s);
        let found = null;
        for (const t of spans) {
          for (let s = t.s; s < t.e && !found; s += step) {
            const e = Math.min(s + step, t.e);
            if (e <= now) continue;
            const v = engine.check(c.resourceId, s, e);
            if (v.ok && !v.overbook) found = { col: info, s, e };
          }
          if (found) break;
        }
        if (found && (!best || found.s < best.s)) best = found;
      }
      const L = I.L();
      if (!best) { I.announce(L.noFree); engine.emit('refused', { action: 'findFree', reason: 'noFree', message: L.noFree, ctx: null }); return null; }
      const b = best;
      const flash = root.ownerDocument.createElement('div');
      flash.className = 'mw-flash';
      const g = ui.geometry();
      const top = g.y((b.s - b.col.d0) / D.MINUTE);
      flash.style.top = top + 'px';
      flash.style.height = g.y((b.e - b.col.d0) / D.MINUTE) - top + 'px';
      if (b.col.el) { b.col.el.appendChild(flash); setTimeout(() => flash.remove(), 3400); }
      ui.scrollToMinutes((b.s - b.col.d0) / D.MINUTE);
      keys.moveTo(b.col.key, b.s, true);
      const res = engine.resources.get(b.col.resourceId);
      I.announce((engine.mode === 'multi' && res ? res.name + ': ' : '') + L.nextFree(I.when(b.s)));
      return { resourceId: b.col.resourceId, start: D.toWallString(b.s), end: D.toWallString(b.e) };
    }
  };

  return {
    api,
    /** the shared interaction context, for the shell (announce, menus, shortcuts) */
    I,
    destroy() {
      pointer.destroy();
      keys.destroy();
      I.menu.destroy();
      I.cards.destroy();
      if (I.draft) I.draft.close();
      offs.forEach(off => off());
      ui.onSkeleton = null;
      dins.clear();
    }
  };
}
