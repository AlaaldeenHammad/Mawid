// @ts-check
/**
 * Mawid scheduler: context menu
 *
 * The host gives the items per invocation (`contextMenu.items(ctx, defaults)`), so there is
 * no enable/disable juggling. Keyboard: Up/Down (wrapping), Home/End, Enter/Space, Esc
 * (back to where focus was), Tab closes. A click inside the menu within 250 ms of it opening
 * is ignored: with `menuOnClick` the second click of a double-click must not run an item.
 *
 * @module mawid/ui/menu
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { esc } from '../render/dom.js';
import { icon } from '../render/icons.js';
import { place, createPop, isRtl } from './popup.js';

/**
 * @typedef {{ id?: string, label?: string, icon?: string, disabled?: boolean, hidden?: boolean,
 *   danger?: boolean, shortcut?: string, type?: 'separator', run?: (ctx: any) => any }} MenuItem
 */

const GUARD_MS = 250;

/** a shortcut as shown ('Del') → its aria-keyshortcuts name ('Delete') */
const keyName = (/** @type {string} */ k) => ({ Del: 'Delete', Esc: 'Escape' })[k] || k;

/**
 * **CREATE THE MENU OF ONE INSTANCE**
 * @param {HTMLElement} root
 * @param {{ onPick(item: MenuItem, ctx: any): void, label(): string }} opts
 * @return {{ open(items: MenuItem[], at: {x: number, y: number}, head: string, ctx: any, opener?: HTMLElement|null): boolean,
 *   close(restoreFocus?: boolean): void, readonly isOpen: boolean, el: HTMLElement, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createMenu(root, opts) {
  const doc = root.ownerDocument;
  const el = createPop(root, 'mw-menu');
  el.setAttribute('role', 'menu');
  el.tabIndex = -1;
  /** @type {MenuItem[]} */
  let shown = [];
  /** @type {any} */
  let ctx = null;
  /** @type {HTMLElement|null} */
  let opener = null;
  let openedAt = 0;
  let isOpen = false;

  const buttons = () => /** @type {HTMLButtonElement[]} */ (Array.from(el.querySelectorAll('button:not(:disabled)')));

  /**
   * **OPEN AT A POINT**
   * @return {boolean} false when no item is visible (nothing opens)
   */
  function open(/** @type {MenuItem[]} */ items, /** @type {{x: number, y: number}} */ at, /** @type {string} */ head, /** @type {any} */ c, /** @type {HTMLElement|null} */ from = null) {
    // drop hidden items, and separators at the ends or next to each other
    const vis = items.filter(i => i && !i.hidden);
    shown = vis.filter((it, k) => it.type !== 'separator' || (k > 0 && k < vis.length - 1 && vis[k - 1].type !== 'separator'));
    if (!shown.some(i => i.type !== 'separator')) { close(false); return false; }
    ctx = c;
    opener = from || /** @type {HTMLElement|null} */ (doc.activeElement);
    el.setAttribute('aria-label', head || opts.label());
    el.innerHTML = (head ? `<div class="mw-menu-head" role="presentation">${esc(head)}</div>` : '')
      + shown.map((it, k) => (it.type === 'separator'
        ? '<hr role="separator">'
        : `<button type="button" role="menuitem" data-i="${k}"${it.disabled ? ' disabled aria-disabled="true"' : ''}${it.danger ? ' class="danger"' : ''}${it.shortcut ? ` aria-keyshortcuts="${esc(keyName(it.shortcut))}"` : ''}>`
          + (it.icon ? icon(it.icon) : '') + `<span>${esc(it.label || '')}</span>`
          + (it.shortcut ? `<kbd aria-hidden="true">${esc(it.shortcut)}</kbd>` : '') + '</button>')).join('');
    place(el, { left: at.x, top: at.y, right: at.x, bottom: at.y }, 'point', isRtl(root));
    el.classList.add('open');
    isOpen = true;
    openedAt = Date.now();
    const first = buttons()[0];
    (first || el).focus({ preventScroll: true });
    return true;
  }

  function close(restoreFocus = true) {
    if (!isOpen) return;
    isOpen = false;
    el.classList.remove('open');
    const o = opener; opener = null; ctx = null; shown = [];
    if (restoreFocus && o && o.isConnected) o.focus({ preventScroll: true });
  }

  function pick(/** @type {HTMLElement} */ b) {
    const it = shown[Number(b.dataset.i)];
    const c = ctx;
    if (!it || it.disabled) return;
    close(true);
    opts.onPick(it, c);
  }

  const onClick = (/** @type {MouseEvent} */ ev) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest('button[role="menuitem"]'));
    if (!b || Date.now() - openedAt < GUARD_MS) return;
    pick(b);
  };
  const onKey = (/** @type {KeyboardEvent} */ ev) => {
    const list = buttons();
    const i = list.indexOf(/** @type {any} */ (doc.activeElement));
    const go = (/** @type {number} */ k) => { if (list.length) list[(k + list.length) % list.length].focus(); };
    switch (ev.key) {
      case 'ArrowDown': go(i + 1); break;
      case 'ArrowUp': go(i < 0 ? -1 : i - 1); break;
      case 'Home': go(0); break;
      case 'End': go(-1); break;
      case 'Escape': close(true); break;
      case 'Tab': close(false); return;   // let the focus move on
      case 'Enter': case ' ': if (i >= 0) pick(list[i]); break;
      default: return;
    }
    ev.preventDefault();
    ev.stopPropagation();
  };
  // a press anywhere else closes it (capture: runs before the grid starts a gesture)
  const onOutside = (/** @type {Event} */ ev) => { if (isOpen && !el.contains(/** @type {Node} */ (ev.target))) close(false); };
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  doc.addEventListener('pointerdown', onOutside, true);

  return {
    open, close, el,
    get isOpen() { return isOpen; },
    destroy() {
      doc.removeEventListener('pointerdown', onOutside, true);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onKey);
      el.remove();
    }
  };
}
