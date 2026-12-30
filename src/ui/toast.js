// @ts-check
/**
 * Mawid toasts: short visible messages at the bottom of the calendar (refusals, failed saves,
 * and whatever the host shows with `cal.toast()`).
 *
 * - The container is not a live region: speech comes from the instance's live region
 *   (`.mw-sr`), so a refusal is read once even though it is also shown here. `toast()`
 *   announces its text unless `announce: false`.
 * - At most three at a time; the oldest goes first. Hovering or focusing a toast pauses it.
 * - Timeout `ui.toastMs` (4 s; 6 s with an action button); 0 keeps it until dismissed.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { esc } from '../render/dom.js';
import { icon } from '../render/icons.js';

const MAX = 3;

/**
 * @typedef {{ tone?: ''|'ok'|'bad'|'warn', timeout?: number, announce?: boolean,
 *   action?: { label: string, run: () => void } }} ToastOptions
 */

/**
 * **CREATE THE TOAST HOST**
 * @param {HTMLElement} root  the instance element
 * @param {{ L(): any, ui(): Record<string, any>, announce(text: string): void }} env
 * @return {{ show(text: string, opts?: ToastOptions): { close(): void, el: HTMLElement }, clear(): void, el: HTMLElement, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createToasts(root, env) {
  const doc = root.ownerDocument;
  const box = doc.createElement('div');
  box.className = 'mw-toasts';
  root.appendChild(box);
  /** @type {Set<{ el: HTMLElement, close(): void }>} */
  const live = new Set();

  /**
   * **SHOW A TOAST**
   * @param {string} text
   * @param {ToastOptions} [opts]
   */
  function show(text, opts = {}) {
    const L = env.L().shell;
    const el = doc.createElement('div');
    el.className = 'mw-toast' + (opts.tone ? ' ' + opts.tone : '');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', L.messages);
    const act = opts.action;
    el.innerHTML = `<span class="mw-toast-text">${esc(text)}</span>`
      + (act ? `<button type="button" class="mw-toast-act">${esc(act.label)}</button>` : '')
      + `<button type="button" class="mw-toast-x" aria-label="${esc(L.dismiss)}">${icon('x')}</button>`;
    box.appendChild(el);
    if (opts.announce !== false) env.announce(text);

    const ui = env.ui();
    const ms = opts.timeout !== undefined ? opts.timeout : (ui.toastMs ?? 4000) + (act ? 2000 : 0);
    /** @type {any} */
    let timer = null;
    const arm = () => { if (ms > 0) timer = setTimeout(close, ms); };
    const pause = () => { clearTimeout(timer); timer = null; };
    const h = { el, close };
    function close() {
      pause();
      if (!live.delete(h)) return;
      // focus inside the toast would be lost: give it back to the calendar
      if (el.contains(doc.activeElement)) /** @type {HTMLElement} */ (root.querySelector('.mw-body'))?.focus({ preventScroll: true });
      el.remove();
    }
    el.addEventListener('click', e => {
      const b = /** @type {HTMLElement} */ (e.target).closest('button');
      if (!b) return;
      if (b.classList.contains('mw-toast-act') && act) act.run();
      close();
    });
    el.addEventListener('pointerenter', pause);
    el.addEventListener('pointerleave', arm);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', arm);
    live.add(h);
    if (live.size > MAX) live.values().next().value?.close();
    arm();
    return h;
  }

  return {
    show,
    clear() { [...live].forEach(t => t.close()); },
    el: box,
    destroy() { [...live].forEach(t => t.close()); box.remove(); }
  };
}
