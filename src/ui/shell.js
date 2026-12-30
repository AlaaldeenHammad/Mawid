// @ts-check
/**
 * Mawid shell (Phase 4): the parts around the grid, wired to the engine.
 *
 *   .mawid
 *     .mw-panel     clinic panel (option `picker`)
 *     .mw-main
 *       .mw-toolbar date navigation, title (mini calendar), mode and view switches (option `toolbar`)
 *       .mw-strip   the clinic and its legend, or the clinics on screen in multi mode
 *       .mw-view    the time grid (views/timegrid.js)
 *     toasts, drawer, mini calendar: floating layers in the root
 *
 * Every part is optional and can be switched at run time with `cal.set()`. The shell only
 * calls the public engine API; it holds no scheduling rules.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { createToolbar } from './toolbar.js';
import { createMinical } from './minical.js';
import { createToasts } from './toast.js';
import { createDrawer } from './drawer.js';
import { create as createPicker } from './resource-picker.js';

const colorOf = (/** @type {any} */ c) => (c && typeof c === 'object' ? `rgb(${+c.r || 0} ${+c.g || 0} ${+c.b || 0})` : typeof c === 'string' ? c : '');

/**
 * **CREATE THE SHELL**
 * @param {HTMLElement} root   the instance element (.mawid)
 * @param {HTMLElement} main   .mw-main (holds .mw-view)
 * @param {any} engine
 * @param {any} view           createTimeGrid() result
 * @param {{ api: Record<string, any>, I: any }} interaction
 * @return {{ api: Record<string, any>, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createShell(root, main, engine, view, interaction) {
  const doc = root.ownerDocument;
  const ui = view.ui;
  const I = interaction.I;
  const L = () => ui.L();
  const env = { engine, L, fmt: () => ui.fmt(), loc: (/** @type {boolean} */ h) => ui.loc(h) };

  // ---------- floating layers: always available (hosts use the drawer and toasts directly) ----------
  const toasts = createToasts(root, { L, ui: () => engine.get('ui') || {}, announce: t => ui.announce(t) });
  const drawer = createDrawer(root, { L, emit: (n, ...a) => engine.emit(n, ...a), creationMode: () => engine.get('appointmentCreationMode') });
  // createRequest's ctx.open(): the host's form in the creation surface (interaction/index.js)
  I.openForm = (/** @type {any} */ o) => drawer.open(o);
  const minical = createMinical(root, { ...env, onPick: day => { engine.setDate(day).catch(() => {}); } });

  // ---------- toolbar + strip ----------
  /** @type {ReturnType<typeof createToolbar>|null} */
  let toolbar = null;
  /** @type {HTMLElement|null} */ let bar = null;
  /** @type {HTMLElement|null} */ let strip = null;
  function mountToolbar() {
    const on = engine.get('toolbar') !== false;
    if (on === !!toolbar) return;
    if (!on) {
      toolbar?.destroy(); bar?.remove(); strip?.remove();
      toolbar = null; bar = strip = null;
      minical.close(false);
      return;
    }
    bar = doc.createElement('div'); bar.className = 'mw-toolbar';
    strip = doc.createElement('div'); strip.className = 'mw-strip';
    main.prepend(bar, strip);
    toolbar = createToolbar(bar, strip, {
      ...env,
      hasPicker: () => !!picker,
      onTitle: btn => (minical.isOpen ? minical.close(true) : minical.open(btn)),
      onPickClinic: () => picker?.focusSearch(),
      nextFree: () => interaction.api.nextFree()
    });
  }

  // ---------- clinic panel ----------
  /** @type {ReturnType<typeof createPicker>|null} */
  let picker = null;
  /** @type {HTMLElement|null} */
  let panel = null;
  /** the engine's resources in the picker's shape (one group for all when the host has none) */
  function pickerState() {
    const o = typeof engine.get('picker') === 'object' ? engine.get('picker') : {};
    const info = typeof o.info === 'function' ? o.info : null;
    let groups = engine.resources.groups().slice();
    const list = engine.resources.list();
    const all = !groups.length;
    if (all) groups = [{ id: '__all', name: L().picker.title }];
    return {
      mode: engine.mode,
      active: engine.resources.active,
      selection: engine.resources.selection(),
      limit: engine.get('maxColumns'),
      groups,
      openFilter: !!info,
      strings: L().picker,
      resources: list.map((/** @type {any} */ r) => ({
        id: r.id, name: r.name, short: r.shortName, alt: r.altName, keywords: r.keywords,
        groups: all ? ['__all'] : r.groups, color: colorOf(r.color),
        // host extras for the date on screen: { off, offLabel, badges, meta, href }
        ...(info ? info(r, engine.date) || {} : {})
      }))
    };
  }
  let pickerQueued = false;
  const updatePicker = () => {
    if (!picker || pickerQueued) return;
    pickerQueued = true;
    queueMicrotask(() => { pickerQueued = false; if (picker && !engine.isDestroyed) picker.update(pickerState()); });
  };
  function mountPicker() {
    const opt = engine.get('picker');
    const on = !!opt;
    if (on === !!picker) return;
    if (!on) { picker?.destroy(); panel?.remove(); picker = null; panel = null; toolbar?.schedule(); return; }
    const o = typeof opt === 'object' ? opt : {};
    panel = doc.createElement('aside');
    panel.className = 'mw-panel';
    root.insertBefore(panel, main);
    picker = createPicker(panel, {
      storageKey: o.storageKey === undefined ? 'mawid.resourcePicker' : o.storageKey,
      open: o.open, favourites: o.favourites, recentMax: o.recentMax, overlayBelow: o.overlayBelow,
      onPick: (/** @type {any} */ id) => engine.resources.setActive(id),
      onToggle: (/** @type {any} */ id) => engine.resources.toggle(id),
      onSelect: (/** @type {any[]} */ ids) => engine.resources.select(ids),
      onOpenChange: (/** @type {boolean} */ open) => engine.emit('pickerToggle', open),
      onFavouritesChange: (/** @type {any[]} */ ids) => engine.emit('favouritesChange', ids)
    });
    picker.update(pickerState());
    toolbar?.schedule();
  }

  // ---------- clicks the view and strip leave to the shell: clinic header and tray buttons ----------
  const idIn = (/** @type {any[]} */ list, /** @type {string} */ raw) => list.find(x => String(x) === raw);
  const onClick = (/** @type {MouseEvent} */ e) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-mw-remove],[data-mw-open]'));
    if (!b || !root.contains(b)) return;
    if (b.dataset.mwRemove !== undefined) {
      const sel = engine.resources.selection();
      const id = idIn(sel, b.dataset.mwRemove);
      if (id !== undefined) engine.resources.select(sel.filter((/** @type {any} */ x) => x !== id));
    } else if (b.dataset.mwOpen !== undefined) {
      const id = idIn(engine.resources.list().map((/** @type {any} */ r) => r.id), b.dataset.mwOpen);
      if (id === undefined) return;
      engine.resources.setActive(id);
      engine.setMode('single');
    }
  };
  root.addEventListener('click', onClick);

  // ---------- failed loads (Phase 5) ----------
  /** @type {{ close(): void, el: HTMLElement }|null} */
  let loadAlert = null;
  let destroyed = false;
  function showLoadAlert() {
    const n = engine.failures().length;
    if (!n) return;
    if (loadAlert) loadAlert.close();
    const S = L().shell;
    loadAlert = toasts.show(S.loadFailed(n), { tone: 'bad', timeout: 0, action: { label: S.retry, run: () => { loadAlert = null; engine.retry(); } } });
  }
  // the network came back: try the failed days again without waiting for a click
  const onOnline = () => { if (!destroyed && engine.failures().length) engine.retry(); };
  const win = root.ownerDocument.defaultView;
  if (win) win.addEventListener('online', onOnline);

  // "/" searches the clinic panel, as in the mockup (the keyboard module applies its usual guards)
  I.shellKey = (/** @type {string} */ k) => {
    if (k !== '/' || !picker) return false;
    picker.focusSearch();
    return true;
  };

  // ---------- default messages ----------
  const offs = [
    engine.on('refused', (/** @type {any} */ r) => { if (engine.get('toasts') !== false && r && r.message) toasts.show(r.message, { tone: 'bad', announce: false }); }),
    engine.on('commitError', (/** @type {any} */ info) => {
      // after the host's own listeners: they may call preventDefault()
      queueMicrotask(() => {
        if (engine.get('toasts') === false || (info && info.defaultPrevented)) return;
        // the host may give a message meant for the clerk (error.userMessage, e.g. "Slot is full");
        // error.message is often technical ("Failed to fetch") and is never shown
        const um = info && info.error && typeof info.error.userMessage === 'string' ? info.error.userMessage.trim() : '';
        toasts.show(um ? `${um} ${L().reasons.putBack}` : L().reasons.failed, { tone: 'bad', announce: false });
      });
    }),
    // Phase 5: failed loads → one sticky message with Retry; it closes itself when every day loaded
    engine.on('loadError', (/** @type {any} */ info) => {
      queueMicrotask(() => {
        if (destroyed || engine.get('toasts') === false || (info && info.defaultPrevented)) return;
        showLoadAlert();
      });
    }),
    engine.on('load', () => { if (loadAlert && !engine.failures().length) { loadAlert.close(); loadAlert = null; } }),
    engine.on('gestureStart', () => minical.close(false)),
    engine.on('configChange', (/** @type {string[]} */ ch) => {
      if (ch.includes('toolbar')) mountToolbar();
      if (ch.includes('picker')) { if (picker && engine.get('picker')) updatePicker(); mountPicker(); }
      if (ch.some(k => ['locale', 'maxColumns', 'enableMultiMode'].includes(k))) updatePicker();
      if (ch.includes('toasts') && engine.get('toasts') === false) toasts.clear();
    })
  ];
  for (const n of ['resourcesChange', 'resourceChange', 'selectionChange', 'modeChange', 'dateChange']) offs.push(engine.on(n, updatePicker));

  mountPicker();
  mountToolbar();

  return {
    api: {
      /** show a message at the bottom of the calendar: { tone, timeout, action: { label, run }, announce } */
      toast: (/** @type {string} */ text, /** @type {any} */ opts) => toasts.show(String(text), opts),
      /** the frame for the host's forms: open({ title, content, actions, width, onClose, presentation, purpose, confirmDiscard }) */
      drawer: {
        open: (/** @type {any} */ o) => drawer.open(o),
        close: (/** @type {string} */ reason) => drawer.close(reason),
        get isOpen() { return drawer.isOpen; },
        get current() { return drawer.current; }
      },
      /** the clinic panel (null when the option is off) */
      get picker() {
        return picker && {
          open: () => picker?.setOpen(true), close: () => picker?.setOpen(false), toggle: () => picker?.toggle(),
          focusSearch: () => picker?.focusSearch(), get isOpen() { return !!picker?.isOpen(); }, favourites: () => picker?.favourites() || []
        };
      },
      /** open the mini calendar under the date title (when the toolbar is on) */
      openDatePicker() {
        const t = /** @type {HTMLElement|null} */ (bar && bar.querySelector('[data-act="title"]'));
        if (t) minical.open(t);
        return !!t;
      }
    },
    destroy() {
      destroyed = true;
      offs.forEach(off => off());
      root.removeEventListener('click', onClick);
      if (win) win.removeEventListener('online', onOnline);
      I.shellKey = null;
      I.openForm = null;
      toolbar?.destroy(); bar?.remove(); strip?.remove();
      picker?.destroy(); panel?.remove();
      minical.destroy(); drawer.destroy(); toasts.destroy();
    }
  };
}
