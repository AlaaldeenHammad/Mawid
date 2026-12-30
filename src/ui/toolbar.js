// @ts-check
/**
 * Mawid toolbar and clinic strip (Phase 4), as in the approved mockup.
 *
 * Toolbar: previous / Today / next, the date title (opens the mini calendar; Hijri under it or
 * as the main date), the mode switch (when `enableMultiMode`), and the view switch (single
 * mode only: multi-clinic mode shows one day).
 *
 * Strip, single mode: the clinic (a button that opens the clinic panel when there is one), its
 * slot length, the host's legend, and "Find next free slot". Multi mode: the clinics on
 * screen as chips (your clinic fixed, the others removable), "Add clinic", and the same button.
 *
 * Both follow the engine (date, view, mode, clinic, selection, language) and redraw at most
 * once per microtask. Controls carry a stable `data-k`, so keyboard focus survives a redraw
 * (pressing "Next" redraws the title but keeps focus on "Next").
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from '../core/date.js';
import { esc, setHTML } from '../render/dom.js';
import { icon } from '../render/icons.js';

/** CSS colour from a resource or legend colour: '#hex', 'rgb(…)', or {r,g,b} */
const colorOf = (/** @type {any} */ c) => (c && typeof c === 'object' ? `rgb(${+c.r || 0} ${+c.g || 0} ${+c.b || 0})` : typeof c === 'string' && /^[#a-z0-9(),.%\s-]+$/i.test(c) ? c : '');

/**
 * **CREATE THE TOOLBAR AND STRIP**
 * @param {HTMLElement} bar    toolbar element
 * @param {HTMLElement} strip  strip element
 * @param {{ engine: any, L(): any, fmt(): any, loc(hij: boolean): string, hasPicker(): boolean,
 *   onTitle(btn: HTMLElement): void, onPickClinic(): void, nextFree(): void }} env
 * @return {{ render(): void, schedule(): void, destroy(): void }}
 * @author Alaaldeen Hammad
 */
export function createToolbar(bar, strip, env) {
  const { engine } = env;
  const doc = bar.ownerDocument;
  bar.setAttribute('role', 'group');
  let queued = false;

  /** the visible range as a title (+ subtitle), Gregorian and Hijri as configured */
  function titles() {
    const fmt = env.fmt();
    const ds = engine.range.days.map((/** @type {string} */ d) => D.toWall(d));
    const a = ds[0], b = ds[ds.length - 1];
    const one = ds.length === 1;
    const ya = new Date(a).getUTCFullYear(), yb = new Date(b).getUTCFullYear();
    const greg = one ? fmt.dayLabel(a, true)
      : new Date(a).getUTCMonth() === new Date(b).getUTCMonth() && ya === yb ? `${fmt.dayNum(a)} – ${fmt.dayMonth(b, true)}`
        : `${fmt.dayMonth(a, ya !== yb)} – ${fmt.dayMonth(b, true)}`;
    const h = engine.get('hijri');
    if (h === false) return { main: greg, sub: '' };
    const adj = (engine.get('hijriAdjust') || 0) * D.DAY;
    const hl = D.intl(env.loc(true), { day: 'numeric', month: 'long', year: 'numeric' });
    const hs = D.intl(env.loc(true), { day: 'numeric', month: 'long' });
    const hij = one ? hl.format(a + adj) : `${hs.format(a + adj)} – ${hl.format(b + adj)}`;
    return h === 'primary' ? { main: hij, sub: greg } : { main: greg, sub: hij };
  }

  function renderBar() {
    const L = env.L(), S = L.shell;
    const multi = engine.mode === 'multi';
    const t = titles();
    const view = engine.view;
    const seg = multi ? '' : `<div class="mw-seg" role="group" aria-label="${esc(S.views)}">`
      + [['day', S.day], ['workweek', S.workweek], ['week', S.week]].map(([v, l]) => `<button type="button" data-k="view-${v}" data-view="${v}" aria-pressed="${v === view}">${esc(l)}</button>`).join('')
      + '</div>';
    const n = engine.resources.selection().length;
    const mode = engine.get('enableMultiMode')
      ? `<div class="mw-mode" role="radiogroup" aria-label="${esc(S.modeLabel)}" data-on="${multi ? 'multi' : 'single'}"${multi ? ` title="${esc(S.dayOnly)}"` : ''}><i class="mw-mode-thumb" aria-hidden="true"></i>`
        + `<button type="button" role="radio" data-k="mode-single" data-mode="single" aria-checked="${!multi}" tabindex="${multi ? -1 : 0}">${icon('one')}<span>${esc(S.modeSingle)}</span></button>`
        + `<button type="button" role="radio" data-k="mode-multi" data-mode="multi" aria-checked="${multi}" tabindex="${multi ? 0 : -1}">${icon('many')}<span>${esc(S.modeMulti)}</span>${n ? `<b class="n" aria-hidden="true">${esc(env.fmt().num(n))}</b>` : ''}</button></div>`
      : '';
    bar.setAttribute('aria-label', S.toolbar);
    bar.innerHTML = `<button type="button" class="mw-btn icon" data-k="prev" data-act="prev" aria-label="${esc(S.prev)}">${icon('prev', 'flip')}</button>`
      + `<button type="button" class="mw-btn" data-k="today" data-act="today">${esc(S.today)}</button>`
      + `<button type="button" class="mw-btn icon" data-k="next" data-act="next" aria-label="${esc(S.next)}">${icon('next', 'flip')}</button>`
      + `<button type="button" class="mw-title" data-k="title" data-act="title" aria-haspopup="dialog" aria-expanded="false"><b>${esc(t.main)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</button>`
      + `<span class="mw-spacer"></span>${mode}${seg}`;
  }

  function renderStrip() {
    const L = env.L(), S = L.shell, fmt = env.fmt();
    const multi = engine.mode === 'multi';
    const picker = env.hasPicker();
    const find = `<span class="mw-spacer"></span><button type="button" class="mw-btn primary" data-k="findfree" data-act="findfree">${icon('search')}${esc(S.findFree)}</button>`;
    const stepOf = (/** @type {any} */ r) => (r && r.slotMinutes) || engine.get('timeStep');
    if (multi) {
      const sel = engine.resources.selection();
      const home = engine.resources.active;
      const limit = engine.get('maxColumns');
      const chips = sel.map((/** @type {any} */ id) => {
        const r = engine.resources.get(id);
        const nm = r ? (r.shortName || r.name) : String(id);
        const st = `--cc:${colorOf(r && r.color) || 'var(--mw-accent)'}`;
        const len = `<small>${esc(L.slotLen(fmt.num(stepOf(r))))}</small>`;
        return id === home
          ? `<span class="mw-tchip on home" data-s="${st}" title="${esc(S.homeTip)}"><i aria-hidden="true"></i>${esc(nm)} <span class="mw-sr-only">(${esc(L.home)})</span>${len}</span>`
          : `<button type="button" class="mw-tchip on" data-s="${st}" data-k="rm-${esc(id)}" data-mw-remove="${esc(id)}" title="${esc(L.removeClinic(nm))}"><i aria-hidden="true"></i>${esc(nm)}${len}<span class="mw-sr-only">, ${esc(S.removeHint)}</span><span class="x" aria-hidden="true">${icon('x')}</span></button>`;   // the name starts with the visible text (WCAG 2.5.3)
      }).join('');
      const add = picker && sel.length < limit ? `<button type="button" class="mw-tchip mw-tadd" data-k="add" data-act="pickclinic">${icon('plus')}${esc(S.addClinic)}</button>` : '';
      setHTML(strip, `<span class="mw-tray-label">${esc(S.onScreenN(fmt.num(sel.length), fmt.num(limit)))}</span>`
        + `<div class="mw-tray" role="group" aria-label="${esc(S.trayLabel)}">${chips}${add}</div>${find}`);
      return;
    }
    const r = engine.resources.get(engine.resources.active);
    const name = r ? r.name : '';
    const clinic = picker
      ? `<button type="button" class="mw-clinic mw-clinicbtn" data-k="clinic" data-act="pickclinic" aria-keyshortcuts="/" title="${esc(S.changeClinic)}">${icon('clinic')}${esc(name)}<span class="k" aria-hidden="true">/</span></button>`
      : `<span class="mw-clinic">${icon('clinic')}${esc(name)}</span>`;
    const legend = (engine.get('legend') || []).map((/** @type {any} */ x) => `<span class="mw-legend" data-s="--c:${colorOf(x.color) || 'var(--mw-accent)'}"><i aria-hidden="true"></i>${esc(x.label)}</span>`).join('');
    setHTML(strip, (r ? clinic + `<span class="chip">${esc(S.mins(fmt.num(stepOf(r))))}</span>` : '')
      + (legend ? `<span class="mw-legends" role="list" aria-label="${esc(S.legend)}">${legend.replace(/<span class="mw-legend"/g, '<span role="listitem" class="mw-legend"')}</span>` : '')
      + find);
  }

  /** redraw both; keep keyboard focus on the same control */
  function render() {
    queued = false;
    if (engine.isDestroyed) return;
    const a = /** @type {HTMLElement|null} */ (doc.activeElement);
    const k = a && (bar.contains(a) || strip.contains(a)) ? a.dataset.k : null;
    renderBar();
    renderStrip();
    if (k) {
      const next = /** @type {HTMLElement|null} */ (bar.querySelector(`[data-k="${k}"]`) || strip.querySelector(`[data-k="${k}"]`));
      // the control is gone (a removed clinic chip, the view switch in multi mode): the toolbar keeps focus
      (next || /** @type {HTMLElement} */ (bar.querySelector('[data-k="today"]'))).focus({ preventScroll: true });
    }
  }
  function schedule() { if (!queued) { queued = true; queueMicrotask(render); } }

  const quiet = (/** @type {any} */ p) => { if (p && p.catch) p.catch(() => {}); };
  const onClick = (/** @type {MouseEvent} */ e) => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('button'));
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'prev') quiet(engine.prev());
    else if (act === 'next') quiet(engine.next());
    else if (act === 'today') quiet(engine.today());
    else if (act === 'title') env.onTitle(b);
    else if (act === 'pickclinic') env.onPickClinic();
    else if (act === 'findfree') env.nextFree();
    else if (b.dataset.view) quiet(engine.setView(b.dataset.view));
    else if (b.dataset.mode) engine.setMode(b.dataset.mode);
  };
  // the mode switch is a radio group: arrows move the choice
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    const b = /** @type {HTMLElement} */ (e.target);
    if (!b.dataset || !b.dataset.mode || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    engine.setMode(b.dataset.mode === 'multi' ? 'single' : 'multi');
    render();
    /** @type {HTMLElement|null} */ (bar.querySelector(`[data-mode="${engine.mode}"]`))?.focus();
  };
  bar.addEventListener('click', onClick);
  strip.addEventListener('click', onClick);
  bar.addEventListener('keydown', onKey);
  const offs = ['dateChange', 'viewChange', 'modeChange', 'resourceChange', 'selectionChange', 'resourcesChange']
    .map(n => engine.on(n, schedule));
  offs.push(engine.on('configChange', (/** @type {string[]} */ ch) => {
    if (ch.some(k => ['locale', 'digits', 'hijri', 'hijriAdjust', 'legend', 'enableMultiMode', 'maxColumns', 'timeStep', 'workDays', 'weekStart'].includes(k))) schedule();
  }));
  render();

  return {
    render, schedule,
    destroy() {
      offs.forEach(off => off());
      bar.removeEventListener('click', onClick);
      strip.removeEventListener('click', onClick);
      bar.removeEventListener('keydown', onKey);
      bar.innerHTML = ''; strip.innerHTML = '';
    }
  };
}
