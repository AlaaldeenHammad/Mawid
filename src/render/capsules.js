// @ts-check
/**
 * Mawid scheduler: capsule renderer (option `capsuleTheme`)
 *
 * One markup for every appointment, whatever the theme. A theme is a CSS skin plus the
 * layout hints in THEMES, so switching themes never touches logic: the root element's
 * data-capsule attribute picks the skin (src/styles/capsules/*.css).
 *
 *   <div class="mw-ev s-{status} sz-{short|mid|tall|xl}" data-id ...>   positioned shell
 *     <div class="mw-cap">                                              visual layer themes style
 *       rail · mark (hh, mm, initials, icon, badge, duration) · body (name, meta, meta2) · time · stamp
 *     </div>
 *     <span class="mw-ev-resize"></span>                                resize handle (not on locked events)
 *   </div>
 *
 * ES module port of the approved design-phase renderer (the mockups keep a frozen copy).
 * Generic input: the view passes `ref`/`refLabel` (e.g. a record number) and `accessLabel`.
 *
 * @module mawid/render/capsules
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { esc } from './dom.js';

/**
 * Theme registry. short / tall / xl: capsule heights (px) where the layout changes (set in JS,
 * so no container queries are needed for it). stack: events starting in the same slot that
 * collapse into one "N patients" capsule (0 = never).
 */
export const THEMES = Object.freeze({
  'classic-card': { label: { en: 'Classic', ar: 'كلاسيكي' }, short: 44, tall: 70, xl: 110, stack: 0 },
  'ticket-stub': { label: { en: 'Ticket', ar: 'التذكرة' }, short: 44, tall: 70, xl: 110, stack: 0 },
  'transit-line': { label: { en: 'Transit', ar: 'الخطوط' }, short: 36, tall: 70, xl: 100, stack: 0 },
  'patient-coin': { label: { en: 'Coin', ar: 'العملة' }, short: 36, tall: 64, xl: 110, stack: 3 }
});
export const DEFAULT_THEME = 'ticket-stub';
/** @type {Record<string, string>} */
export const ALIASES = {
  classic: 'classic-card', card: 'classic-card', default: 'ticket-stub', ticket: 'ticket-stub', a: 'ticket-stub',
  transit: 'transit-line', line: 'transit-line', b: 'transit-line', coin: 'patient-coin', c: 'patient-coin'
};

/**
 * **RESOLVE A THEME NAME**
 * @param {*} name
 * @param {(msg: string) => void} [warn]
 * @return {keyof typeof THEMES}
 * @author Alaaldeen Hammad
 */
export function resolveTheme(name, warn) {
  if (name === null || name === undefined || name === '') return DEFAULT_THEME;
  const k = String(name).trim().toLowerCase();
  if (k in THEMES) return /** @type {keyof typeof THEMES} */ (k);
  if (ALIASES[k]) return /** @type {keyof typeof THEMES} */ (ALIASES[k]);
  if (warn) warn(`Unknown capsuleTheme "${name}"; using "${DEFAULT_THEME}". Valid: ${Object.keys(THEMES).join(', ')}`);
  return DEFAULT_THEME;
}

/** Size class from the capsule's pixel height. */
export function sizeClass(/** @type {number} */ h, /** @type {*} */ theme) {
  const t = THEMES[resolveTheme(theme)];
  return h < t.short ? 'sz-short' : h < t.tall ? 'sz-mid' : h < t.xl ? 'sz-tall' : 'sz-xl';
}

const PREFIX = /^(ال|al-|el-)/i;
/** Initials of a name (Arabic article and al-/el- prefixes skipped). */
export function initials(/** @type {*} */ name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '';
  const first = p[0].replace(PREFIX, '')[0] || '';
  const last = p.length > 1 ? (p[p.length - 1].replace(PREFIX, '')[0] || '') : '';
  return (first + last).toUpperCase();
}

/** status → icon name (capsules, cards) @type {Record<string, string>} */
export const STATUS_GLYPH = { scheduled: 'dot', checkedin: 'check', noshow: 'noshow', walkin: 'walk', overbook: 'ob', referral: 'lock', draft: 'plus' };

/**
 * @typedef {{ id: any, start_date: number, end_date: number, text: string, ref?: string, status?: string,
 *   accessLabel?: string, color?: string, readonly?: boolean, movable?: boolean, exam?: string, kind?: string }} CapsuleInput
 *   start_date / end_date: wall numbers (core/date) or Dates; only their difference and fmt use them
 * @typedef {{ theme: string, step: number, height?: number, style?: string, selected?: boolean, fill?: number, extraClass?: string,
 *   fmt: { time: (w: any) => string, parts: (w: any) => {hh: string, mm: string}, num: (n: number) => string },
 *   L: { status: Record<string, string>, ref: string, min: (n: string) => string, patients: (n: string) => string, expand: string },
 *   icon: (name: string, cls?: string) => string }} CapsuleCtx
 */

/**
 * **WHAT A CAPSULE SHOWS**
 * @param {CapsuleInput} ev
 * @param {CapsuleCtx} ctx
 * @author Alaaldeen Hammad
 */
export function model(ev, ctx) {
  const L = ctx.L, fmt = ctx.fmt;
  const mins = Math.max(0, Math.round((+ev.end_date - +ev.start_date) / 6e4));
  const slots = Math.max(1, Math.round(mins / ctx.step));
  const status = ev.status || 'scheduled';
  const locked = !!ev.readonly || status === 'referral';
  const fixed = !locked && ev.movable === false;
  const from = fmt.time(ev.start_date), to = fmt.time(ev.end_date);
  const statusLabel = (L.status && L.status[status]) || status;
  const accessLabel = ev.accessLabel || '';
  return {
    id: ev.id, status, locked, fixed, exam: ev.exam || '', kind: ev.kind || '', mins, slots, from, to, statusLabel, accessLabel,
    name: ev.text || '', ref: ev.ref || '', parts: fmt.parts(ev.start_date), ini: initials(ev.text),
    // the spoken label contains the visible text, the reference included (WCAG 2.5.3, decision 2026-12-14)
    aria: [ev.text, ev.ref ? `${L.ref || ''} ${ev.ref}`.trim() : '', ev.exam, `${from}–${to}`, L.min(fmt.num(mins)), statusLabel, accessLabel].filter(Boolean).join(', ')
  };
}

/**
 * **ONE CAPSULE**
 * @param {CapsuleInput} ev
 * @param {CapsuleCtx} ctx
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function render(ev, ctx) {
  const p = renderParts(ev, ctx);
  return p.open + p.inner + '</div>';
}

/**
 * **ONE CAPSULE, IN TWO PARTS**
 * @description `open` is the positioned shell's start tag (class, geometry, id, label, focus),
 *   `inner` its content. The view can draw a far-off capsule as open + '</div>' (still
 *   focusable and announced) and add `inner` when it scrolls near (src/views/timegrid.js).
 * @param {CapsuleInput} ev
 * @param {CapsuleCtx} ctx
 * @return {{ open: string, inner: string }}
 * @author Alaaldeen Hammad
 */
export function renderParts(ev, ctx) {
  const m = model(ev, ctx); const L = ctx.L, fmt = ctx.fmt, icon = ctx.icon;
  const glyph = icon(STATUS_GLYPH[m.status] || 'dot', 'mw-cap-glyph');
  const draft = m.status === 'draft';
  const cls = ['mw-ev', 's-' + m.status, sizeClass(ctx.height || 0, ctx.theme), m.slots > 1 ? 'multi' : 'one',
    m.locked ? 'locked' : '', m.fixed ? 'fixed' : '', m.kind ? 'k-' + m.kind : '', ctx.selected ? 'pinned' : '', ctx.extraClass || ''].filter(Boolean).join(' ');
  const vars = `--slots:${m.slots};--fill:${Math.max(0, Math.min(100, ctx.fill || 0))}%;${ev.color ? `--lc:${esc(ev.color)};` : ''}`;
  // no reference: no label either
  const metaLeft = draft ? '' : m.exam ? `<span class="mw-cap-exam">${esc(m.exam)}</span>` : !m.ref ? ''
    : `<span class="mw-cap-hrn"><span class="mw-cap-hrn-l">${esc(L.ref)} </span>${esc(m.ref)}</span>`;
  const open = `<div class="${cls}" ${draft ? 'aria-hidden="true"' : `tabindex="0" role="button" data-id="${esc(m.id)}" aria-label="${esc(m.aria)}"`} data-s="${ctx.style || ''};${vars}">`;
  const inner = '<div class="mw-cap">'
    + '<span class="mw-cap-rail" aria-hidden="true"></span>'
    + '<span class="mw-cap-mark" aria-hidden="true">'
    + `<span class="mw-cap-hh">${esc(m.parts.hh)}</span><span class="mw-cap-mm">${esc(m.parts.mm)}</span>`
    + `<span class="mw-cap-ini">${draft ? icon('plus', 'mw-cap-plus') : esc(m.ini)}</span>`
    + `<span class="mw-cap-icon">${glyph}</span>`
    + `<span class="mw-cap-badge">${glyph}</span>`
    + `<span class="mw-cap-dur">${esc(L.min(fmt.num(m.mins)))}</span>`
    + '</span>'
    + '<span class="mw-cap-body">'
    + `<span class="mw-cap-name">${esc(m.name)}</span>`
    + `<span class="mw-cap-meta"><span class="mw-cap-range" dir="ltr"><span class="mw-cap-from">${esc(m.from)}</span><span class="mw-cap-to">–${esc(m.to)}</span></span>${metaLeft}</span>`
    + `<span class="mw-cap-meta2">${m.accessLabel ? `<span class="mw-cap-tag">${esc(m.accessLabel)}</span>` : ''}<span class="mw-cap-dur2">${esc(L.min(fmt.num(m.mins)))}</span>${draft ? '' : `<span class="mw-cap-status">${esc(m.statusLabel)}</span>`}</span>`
    + '</span>'
    + `<span class="mw-cap-time" dir="ltr">${esc(m.from)}</span>`
    + `<span class="mw-cap-stamp" aria-hidden="true">${esc(m.statusLabel)}</span>`
    + '</div>'
    + (m.locked || m.fixed || draft ? '' : '<span class="mw-ev-resize" aria-hidden="true"></span>');
  return { open, inner };
}

/**
 * **A STACK ("N patients")**
 * @param {{ key: string, start_date: number, stack: CapsuleInput[] }} item
 * @param {CapsuleCtx} ctx
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function renderStack(item, ctx) {
  const L = ctx.L, fmt = ctx.fmt; const g = item.stack;
  const names = g.map(e => e.text).join(', ');
  const label = `${L.patients(fmt.num(g.length))}, ${fmt.time(item.start_date)}: ${names}. ${L.expand}`;
  const coins = g.slice(0, 3).map(e => `<span class="s-${esc(e.status)}" data-s="${e.color ? `--lc:${esc(e.color)}` : ''}">${esc(initials(e.text))}</span>`).join('');
  const inn = g.filter(e => e.status === 'checkedin').length;
  return `<div class="mw-stack ${sizeClass(ctx.height || 0, ctx.theme)}" tabindex="0" role="button" aria-expanded="false" data-stack="${esc(item.key)}" aria-label="${esc(label)}" data-s="${ctx.style || ''}">`
    + `<div class="mw-cap"><span class="mw-stack-coins" aria-hidden="true">${coins}</span>`
    + `<span class="mw-cap-body"><span class="mw-cap-name">${esc(L.patients(fmt.num(g.length)))}</span><span class="mw-cap-meta"><span class="mw-cap-range" dir="ltr">${esc(fmt.time(item.start_date))}</span><span>${esc(inn ? L.status.checkedin + ' ' + fmt.num(inn) : '')}</span></span></span>`
    + '</div></div>';
}

export const themes = () => Object.keys(THEMES);
