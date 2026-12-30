// @ts-check
/**
 * Mawid form host: the frame the host fills with its own form (booking, editing, patient
 * details). Mawid gives the frame, not the form (D6): title, close button, an optional action
 * row, the scrim, focus handling, Esc and the unsaved-changes guard.
 *
 * One frame, two presentations (0.9.1):
 * - 'drawer' (default): a side panel at the inline end (right in English, left in Arabic),
 *   `min(420px, 92vw)` wide as in the approved mockup; `width` overrides it.
 * - 'modal': a centred dialog (a bottom sheet on narrow screens); `width` overrides its
 *   `min(560px, 100vw - 32px)`.
 * The presentation is `o.presentation`; without it, a creation form (`purpose: 'create'`,
 * which `ctx.open()` of createRequest sets) follows the `appointmentCreationMode` option,
 * and every other form opens as a drawer. Both use the same element (`.mw-drawer`, plus
 * `.mw-modal` for the modal), the same handle, the same events and the same keys.
 *
 * - `role=dialog`, `aria-modal`, labelled by its title. Focus moves into the frame (the
 *   first field, else the close button), Tab stays inside, Esc or the scrim closes it, and
 *   focus goes back to what had it before.
 * - Unsaved changes: typing in the form marks it changed (or the host calls `setDirty`).
 *   Closing it then by the close button, Esc, the scrim or `close('cancel')` asks first
 *   ("Keep editing" / "Discard") inside the frame. `confirmDiscard: false` turns this off.
 * - One frame at a time: opening another closes the first with reason 'replaced'.
 * - The content is a DOM node or a function that fills the body. HTML strings are not
 *   accepted, so host text can't be injected as markup by mistake.
 * - Closing animates out (the CSS transition), then the frame is hidden and emptied.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { esc } from '../render/dom.js';
import { icon } from '../render/icons.js';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
/** close reasons that come from the user giving up the form: these ask before losing changes */
const GUARDED = new Set(['close', 'escape', 'scrim', 'cancel']);

/**
 * @typedef {'drawer'|'modal'} Presentation
 * @typedef {{ id?: string, label: string, primary?: boolean, danger?: boolean, disabled?: boolean,
 *   run?: (d: DrawerHandle) => void }} DrawerAction
 * @typedef {{ title: string, content?: Node | ((body: HTMLElement, d: DrawerHandle) => void),
 *   actions?: DrawerAction[], width?: string, onClose?: (reason: string) => void,
 *   presentation?: Presentation, purpose?: string, confirmDiscard?: boolean }} DrawerOptions
 * @typedef {{ el: HTMLElement, body: HTMLElement, close(reason?: string): void,
 *   setTitle(t: string): void, setBusy(on: boolean): void, setDirty(on: boolean): void,
 *   readonly isDirty: boolean, readonly presentation: Presentation, readonly isOpen: boolean }} DrawerHandle
 */

let seq = 0;

/**
 * **LONGEST CSS TRANSITION OF AN ELEMENT, IN MS** (0 without layout, or with reduced motion)
 * @param {HTMLElement} el
 * @return {number}
 * @author Alaaldeen Hammad
 */
function transitionMs(el) {
  const view = el.ownerDocument.defaultView;
  if (!view || !view.getComputedStyle) return 0;
  const cs = view.getComputedStyle(el);
  const list = (/** @type {string} */ v) => String(v || '0s').split(',').map(x => (x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000) || 0);
  const d = list(cs.transitionDuration), w = list(cs.transitionDelay);
  return Math.max(0, ...d.map((x, i) => x + (w[i % w.length] || 0)));
}

/**
 * **CREATE THE FORM HOST** (drawer or modal)
 * @param {HTMLElement} root  the instance element
 * @param {{ L(): any, emit(name: string, ...a: any[]): void, creationMode?: () => Presentation }} env
 * @return {{ open(o: DrawerOptions): DrawerHandle, close(reason?: string): void, readonly isOpen: boolean, readonly current: DrawerHandle|null, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createDrawer(root, env) {
  const doc = root.ownerDocument;
  const scrim = doc.createElement('div');
  scrim.className = 'mw-scrim';
  const el = doc.createElement('div');   // role=dialog is not allowed on <aside> (axe aria-allowed-role)
  el.className = 'mw-drawer';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.hidden = true;
  const titleId = `mw-drawer-title-${++seq}`;
  el.setAttribute('aria-labelledby', titleId);
  root.append(scrim, el);

  /** @type {DrawerHandle|null} */
  let cur = null;
  /** @type {HTMLElement|null} */
  let opener = null;
  /** @type {((reason: string) => void)|undefined} */
  let onClose;
  let dirty = false, guard = true;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let leaving = null;   // the close animation still running
  /** @type {HTMLElement|null} */
  let ask = null;       // the "discard changes?" bar while it shows

  /** the closed state: hidden, empty, out of the accessibility tree */
  function finish() {
    if (leaving) { clearTimeout(leaving); leaving = null; }
    el.hidden = true;
    el.inert = false;
    el.innerHTML = '';
    el.classList.remove('mw-modal');
    scrim.classList.remove('modal');
  }

  /**
   * **OPEN THE FRAME**
   * @param {DrawerOptions} o
   * @return {DrawerHandle}
   */
  function open(o) {
    if (cur) close('replaced');
    if (leaving) finish();
    const L = env.L().shell;
    /** @type {Presentation} */
    const pres = o.presentation === 'modal' || o.presentation === 'drawer' ? o.presentation
      : o.purpose === 'create' && env.creationMode && env.creationMode() === 'modal' ? 'modal' : 'drawer';
    opener = /** @type {HTMLElement|null} */ (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null);
    onClose = o.onClose;
    dirty = false; guard = o.confirmDiscard !== false; ask = null;
    el.style.width = o.width || '';
    el.classList.toggle('mw-modal', pres === 'modal');
    scrim.classList.toggle('modal', pres === 'modal');
    el.dataset.presentation = pres;
    const acts = o.actions || [];
    el.innerHTML = `<div class="mw-drawer-head"><h2 id="${titleId}">${esc(o.title)}</h2>`
      + `<button type="button" class="mw-iconbtn mw-drawer-x" aria-label="${esc(L.close)}">${icon('x')}</button></div>`
      + '<div class="mw-drawer-body"></div>'
      + (acts.length ? `<div class="mw-drawer-foot">${acts.map((a, i) => `<button type="button" class="mw-btn${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}" data-i="${i}"${a.id ? ` data-id="${esc(a.id)}"` : ''}${a.disabled ? ' disabled' : ''}>${esc(a.label)}</button>`).join('')}</div>` : '');
    const body = /** @type {HTMLElement} */ (el.querySelector('.mw-drawer-body'));
    /** @type {DrawerHandle} */
    const h = {
      el, body,
      close: (reason = 'api') => { if (cur === h) request(reason); },
      setTitle: t => { /** @type {HTMLElement} */ (el.querySelector('h2')).textContent = t; },
      setBusy: on => { el.toggleAttribute('aria-busy', on); el.querySelectorAll('.mw-drawer-foot button').forEach(b => /** @type {HTMLButtonElement} */ (b).disabled = on || !!acts[+(/** @type {HTMLElement} */ (b).dataset.i || 0)].disabled); },
      setDirty: on => { if (cur === h) dirty = !!on; },
      get isDirty() { return cur === h && dirty; },
      get presentation() { return pres; },
      get isOpen() { return cur === h; }
    };
    cur = h;
    if (typeof o.content === 'function') o.content(body, h);
    else if (o.content) body.appendChild(o.content);
    el.onclick = e => {
      const b = /** @type {HTMLElement} */ (e.target).closest('button');
      if (!b || !el.contains(b)) return;
      if (b.dataset.ask) { if (b.dataset.ask === 'discard') close((ask && ask.dataset.reason) || 'close'); else keepEditing(); return; }
      if (b.classList.contains('mw-drawer-x')) request('close');
      else if (b.dataset.i !== undefined && b.closest('.mw-drawer-foot')) {
        const a = acts[+b.dataset.i];
        if (a && a.run) a.run(h);
        else close(a && a.id ? a.id : 'action');
      }
    };
    el.hidden = false;
    // next frame: the enter transition starts from the closed position
    void el.offsetWidth;
    el.classList.add('open');
    scrim.classList.add('open');
    root.classList.add('has-drawer');
    const first = /** @type {HTMLElement|null} */ (body.querySelector(FOCUSABLE)) || /** @type {HTMLElement} */ (el.querySelector('.mw-drawer-x'));
    first.focus({ preventScroll: true });
    env.emit('drawerOpen', h);
    return h;
  }

  /**
   * **CLOSE, ASKING FIRST WHEN THE USER WOULD LOSE CHANGES**
   * @param {string} reason
   */
  function request(reason) {
    if (cur && guard && dirty && GUARDED.has(reason)) { confirmDiscard(reason); return; }
    close(reason);
  }

  /**
   * the "discard changes?" bar over the action row (same frame, both presentations)
   * @param {string} reason  the close reason to use when the user discards
   */
  function confirmDiscard(reason) {
    if (!ask) {
      const L = env.L().shell;
      ask = doc.createElement('div');
      ask.className = 'mw-discard';
      ask.setAttribute('role', 'alertdialog');
      ask.setAttribute('aria-labelledby', titleId + '-ask');
      ask.innerHTML = `<p id="${titleId}-ask"><b>${esc(L.discardTitle)}</b> ${esc(L.discardText)}</p>`
        + `<div class="mw-discard-acts"><button type="button" class="mw-btn" data-ask="keep">${esc(L.keepEditing)}</button>`
        + `<button type="button" class="mw-btn danger" data-ask="discard">${esc(L.discard)}</button></div>`;
      el.appendChild(ask);
      el.classList.add('asking');
    }
    ask.dataset.reason = reason;
    /** @type {HTMLElement} */ (ask.querySelector('[data-ask="keep"]')).focus({ preventScroll: true });
  }

  /** back to the form: focus its first field */
  function keepEditing() {
    if (!ask) return;
    ask.remove(); ask = null;
    el.classList.remove('asking');
    const body = el.querySelector('.mw-drawer-body');
    const f = /** @type {HTMLElement|null} */ (body && body.querySelector(FOCUSABLE));
    (f || /** @type {HTMLElement} */ (el.querySelector('.mw-drawer-x'))).focus({ preventScroll: true });
  }

  /** @param {string} [reason] */
  function close(reason = 'api') {
    if (!cur) return;
    const fn = onClose;
    cur = null; onClose = undefined; dirty = false; ask = null;
    el.classList.remove('open', 'asking');
    scrim.classList.remove('open');
    root.classList.remove('has-drawer');
    el.inert = true;   // no focus or clicks while it animates out
    const ms = transitionMs(el);
    if (ms > 0 && reason !== 'replaced' && reason !== 'destroy') leaving = setTimeout(finish, ms + 30);
    else finish();
    if (opener && opener.isConnected && reason !== 'replaced') opener.focus({ preventScroll: true });
    opener = null;
    if (fn) { try { fn(reason); } catch (e) { setTimeout(() => { throw e; }); } }
    env.emit('drawerClose', reason);
  }

  // Esc closes (or leaves the discard question); Tab stays inside (aria-modal)
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (!cur) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (ask) keepEditing(); else request('escape'); return; }
    if (e.key !== 'Tab') return;
    const f = /** @type {HTMLElement[]} */ ([...(ask || el).querySelectorAll(FOCUSABLE)]).filter(x => !x.closest('[hidden]'));
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && doc.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && doc.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  // typing in the host's form marks it changed (the host can also call setDirty)
  const onInput = (/** @type {Event} */ e) => { if (cur && !ask && /** @type {HTMLElement} */ (e.target).closest('.mw-drawer-body')) dirty = true; };
  const onScrim = () => request('scrim');
  el.addEventListener('keydown', onKey);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  scrim.addEventListener('click', onScrim);

  return {
    open, close,
    get isOpen() { return !!cur; },
    get current() { return cur; },
    destroy() {
      if (cur) close('destroy');
      finish();
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('input', onInput);
      el.removeEventListener('change', onInput);
      scrim.removeEventListener('click', onScrim);
      scrim.remove(); el.remove();
    }
  };
}
