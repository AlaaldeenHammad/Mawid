// @ts-check
/**
 * Mawid scheduler: floating layers (menu, cards). Placement inside the viewport, RTL aware.
 * Ported from the approved mockup (`place()`).
 *
 * Popups are children of the instance root (`.mawid`) with `position: fixed`, so the scoped
 * styles and tokens apply and several instances never share one popup.
 *
 * @module mawid/ui/popup
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */

/**
 * **PLACE A FLOATING ELEMENT NEXT TO A BOX**
 * @description 'side': beside the box (after it in reading order, else before it; below or
 *   above it when neither side has room, so it never covers the box);
 *   'point': at the box's corner (a pointer position); 'below': under it. Always kept 8 px
 *   inside the viewport. Reads the element's size once (popups open on a click, never per frame).
 * @param {HTMLElement} el
 * @param {Box} box
 * @param {'side'|'point'|'below'} prefer
 * @param {boolean} rtl
 * @author Alaaldeen Hammad
 */
export function place(el, box, prefer, rtl) {
  const win = /** @type {Window} */ (el.ownerDocument.defaultView);
  el.style.left = '0px'; el.style.top = '0px';
  const r = el.getBoundingClientRect();
  const vw = win.innerWidth, vh = win.innerHeight, m = 8;
  let x, y;
  if (prefer === 'side') {
    x = rtl ? box.left - r.width - 10 : box.right + 10;
    if (x + r.width > vw - m || x < m) x = rtl ? box.right + 10 : box.left - r.width - 10;
    y = box.top;
    // no room on either side (a column as wide as the window): below the box, or above it, never over it,
    // or the card would sit under the pointer and take the next press
    if (x + r.width > vw - m || x < m) {
      x = rtl ? box.right - r.width : box.left;
      y = box.bottom + 6 + r.height > vh - m ? box.top - r.height - 6 : box.bottom + 6;
    }
  } else if (prefer === 'point') {
    x = rtl ? box.left - r.width : box.left;
    y = box.top;
  } else {
    x = rtl ? box.right - r.width : box.left;
    y = box.bottom + 6;
  }
  x = Math.min(Math.max(m, x), vw - r.width - m);
  y = Math.min(Math.max(m, y), vh - r.height - m);
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}

/**
 * **A FLOATING ELEMENT IN THE INSTANCE ROOT**
 * @param {HTMLElement} root
 * @param {string} cls
 * @return {HTMLElement}
 * @author Alaaldeen Hammad
 */
export function createPop(root, cls) {
  const el = root.ownerDocument.createElement('div');
  el.className = 'mw-pop ' + cls;
  root.appendChild(el);
  return el;
}

/** is the instance laid out right to left? */
export const isRtl = (/** @type {HTMLElement} */ root) => root.getAttribute('dir') === 'rtl';
