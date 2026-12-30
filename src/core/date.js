// @ts-check
/**
 * Mawid scheduler: wall-clock date and time
 *
 * Clinics book in their own local time ("09:15 on Sunday"), so Mawid stores times as
 * WALL-CLOCK values, not instants.
 *
 *   wall string   'YYYY-MM-DDTHH:mm'  (what the public API takes and returns)
 *   wall number   milliseconds of that wall clock read as if it were UTC
 *
 * Because a wall number is UTC-encoded, adding a day is always exactly 24 h and no
 * daylight-saving change can shift an appointment. Intl formatters are created with
 * timeZone 'UTC', which prints the wall clock unchanged.
 *
 * Format tokens follow dhtmlxScheduler's `date_to_str`, so migrated templates keep working:
 *   %Y 2026  %y 26  %m 03  %n 3  %d 07  %j 7  %H 09  %G 9  %h 09 (12 h)  %g 9 (12 h)
 *   %i 05  %s 00  %a am  %A AM  %D Sun  %l Sunday  %M Mar  %F March  %W ISO week
 *
 * @module mawid/core/date
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import { MawidError } from './errors.js';

export const MINUTE = 60000;
export const HOUR = 3600000;
export const DAY = 86400000;

const pad = (/** @type {number} */ n, w = 2) => String(n).padStart(w, '0');
const WALL_RE = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/;

/**
 * **READ ANY DATE INPUT AS A WALL NUMBER**
 * @description Accepts a wall number, a wall string ('2026-12-20T09:15', '2026-12-20 09:15',
 *   '2026/12/20 09:15' as many servers send, or '2026-12-20' for midnight), or a Date
 *   (its LOCAL fields are the wall clock). Throws E_DATE_INVALID for anything else.
 * @param {number|string|Date} v
 * @return {number}
 * @author Alaaldeen Hammad
 */
export function toWall(v) {
  if (typeof v === 'number') {
    if (Number.isFinite(v)) return v;
  } else if (typeof v === 'string') {
    const m = WALL_RE.exec(v.trim());
    if (m) {
      const [y, mo, d, h = 0, mi = 0, s = 0] = m.slice(1).map(x => (x === undefined ? 0 : Number(x)));
      const t = Date.UTC(y, mo - 1, d, h, mi, s);
      const back = new Date(t);
      // reject impossible dates such as 2026-02-30 or 25:00
      if (back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d && h < 24) return t;
    }
  } else if (v instanceof Date && !isNaN(+v)) {
    return Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds());
  }
  throw new MawidError('E_DATE_INVALID', `Not a date: ${String(v)}`);
}

/**
 * **WALL NUMBER TO WALL STRING**
 * @param {number} w
 * @param {boolean} [seconds=false]  include ':ss'
 * @return {string} 'YYYY-MM-DDTHH:mm'
 * @author Alaaldeen Hammad
 */
export function toWallString(w, seconds = false) {
  const d = new Date(w);
  const s = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return seconds ? s + ':' + pad(d.getUTCSeconds()) : s;
}

/**
 * **WALL NUMBER TO A LOCAL Date**
 * @description For hosts that want Date objects: the Date's local fields equal the wall clock.
 * @param {number} w
 * @return {Date}
 * @author Alaaldeen Hammad
 */
export function toLocalDate(w) {
  const d = new Date(w);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
}

/** Day key 'YYYY-MM-DD' of a wall number. */
export const dayKey = (/** @type {number} */ w) => toWallString(w).slice(0, 10);
/** Wall number of midnight of a day key or any date input. */
export const dayStart = (/** @type {number|string|Date} */ v) => Math.floor(toWall(v) / DAY) * DAY;
/** Day of week, 0 = Sunday. */
export const weekday = (/** @type {number} */ w) => new Date(w).getUTCDay();
/** Minutes after midnight. */
export const minutesOfDay = (/** @type {number} */ w) => Math.round((w - dayStart(w)) / MINUTE);
/** True when two wall values are on the same day. */
export const isSameDay = (/** @type {number} */ a, /** @type {number} */ b) => dayStart(a) === dayStart(b);

/**
 * **ADD AN AMOUNT OF TIME**
 * @description Months and years clamp to the last day of the month (Jan 31 + 1 month = Feb 28/29).
 * @param {number} w
 * @param {number} n
 * @param {'minute'|'hour'|'day'|'week'|'month'|'year'} unit
 * @return {number}
 * @author Alaaldeen Hammad
 */
export function add(w, n, unit) {
  switch (unit) {
    case 'minute': return w + n * MINUTE;
    case 'hour': return w + n * HOUR;
    case 'day': return w + n * DAY;
    case 'week': return w + n * 7 * DAY;
    case 'month': case 'year': {
      const d = new Date(w);
      const months = d.getUTCMonth() + (unit === 'year' ? 12 * n : n);
      const y = d.getUTCFullYear() + Math.floor(months / 12), m = ((months % 12) + 12) % 12;
      const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
    }
    default: throw new MawidError('E_DATE_INVALID', `Unknown unit: ${unit}`);
  }
}

/**
 * **START OF A PERIOD**
 * @param {number} w
 * @param {'day'|'week'|'month'|'year'} unit
 * @param {number} [weekStart=0]  first day of the week (0 = Sunday, the default in Jordan)
 * @return {number}
 * @author Alaaldeen Hammad
 */
export function startOf(w, unit, weekStart = 0) {
  const d0 = dayStart(w);
  if (unit === 'day') return d0;
  if (unit === 'week') return d0 - (((weekday(d0) - weekStart) % 7 + 7) % 7) * DAY;
  const d = new Date(d0);
  if (unit === 'month') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  if (unit === 'year') return Date.UTC(d.getUTCFullYear(), 0, 1);
  throw new MawidError('E_DATE_INVALID', `Unknown unit: ${unit}`);
}

/**
 * **DIFFERENCE IN WHOLE UNITS**
 * @param {number} a
 * @param {number} b
 * @param {'minute'|'hour'|'day'} [unit='minute']
 * @return {number} (a - b) in units, truncated toward zero
 * @author Alaaldeen Hammad
 */
export function diff(a, b, unit = 'minute') {
  const size = unit === 'day' ? DAY : unit === 'hour' ? HOUR : MINUTE;
  return Math.trunc((a - b) / size);
}

/**
 * **DAYS IN A HALF-OPEN RANGE**
 * @description Day starts d with from <= d < to (a range ending at midnight excludes that day).
 * @param {number} from
 * @param {number} to
 * @return {number[]}
 * @author Alaaldeen Hammad
 */
export function daysIn(from, to) {
  const out = [];
  for (let d = dayStart(from); d < to; d += DAY) out.push(d);
  return out;
}

/** ISO 8601 week number. */
export function isoWeek(/** @type {number} */ w) {
  const d = dayStart(w); const wd = (weekday(d) + 6) % 7;            // Monday = 0
  const thursday = d - wd * DAY + 3 * DAY;
  const jan1 = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return 1 + Math.floor((thursday - jan1) / (7 * DAY));
}

// ---------- Intl, cached ----------
/** @type {Map<string, Intl.DateTimeFormat>} */
const fmtCache = new Map();
/**
 * **CACHED Intl FORMATTER FOR WALL NUMBERS**
 * @param {string} locale  'en', 'ar', 'ar-JO-u-nu-arab', ...
 * @param {Intl.DateTimeFormatOptions} opts
 * @return {Intl.DateTimeFormat}
 * @author Alaaldeen Hammad
 */
export function intl(locale, opts) {
  const k = locale + '|' + JSON.stringify(opts);
  let f = fmtCache.get(k);
  if (!f) { f = new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }); fmtCache.set(k, f); }
  return f;
}

/**
 * **A LOCALE TAG WITH AN Intl EXTENSION**
 * @description For the calendar and the digits. The extension replaces one already in the tag, and
 *   goes before a private part: after `-x-`, Intl ignores everything ('ar-x-clinic-u-nu-arab' is plain 'ar').
 * @param {string} locale  'ar', 'ar-JO-u-nu-latn', 'ar-x-clinic', ...
 * @param {string} ext     'nu-arab', 'ca-islamic-umalqura', ...
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function intlTag(locale, ext) {
  const [, base, own = ''] = /** @type {RegExpExecArray} */ (/^(.*?)(?:-u-.*?)?(-x-.*)?$/i.exec(locale));
  return `${base}-u-${ext}${own}`;
}

/**
 * **HIJRI DATE PARTS**
 * @description Umm al-Qura calendar through Intl (no data files). `adjust` shifts by whole
 *   days for local moon-sighting differences (`hijriAdjust`).
 * @param {number} w
 * @param {string} [locale='en']
 * @param {number} [adjust=0]
 * @return {{day:number, month:number, year:number, monthName:string}}
 * @author Alaaldeen Hammad
 */
export function hijri(w, locale = 'en', adjust = 0) {
  const at = w + adjust * DAY;
  const num = intl('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(at);
  const get = (/** @type {string} */ t) => parseInt((num.find(p => p.type === t) || { value: '0' }).value, 10);
  const monthName = intl(intlTag(locale, 'ca-islamic-umalqura'), { month: 'long' }).format(at);
  return { day: get('day'), month: get('month'), year: get('year'), monthName };
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/**
 * **ARABIC-INDIC DIGITS**
 * @param {string|number} s
 * @param {'latn'|'arab'} [system='arab']
 * @return {string}
 * @author Alaaldeen Hammad
 */
export function digits(s, system = 'arab') {
  const str = String(s);
  return system === 'arab' ? str.replace(/[0-9]/g, d => AR_DIGITS[+d]) : str.replace(/[٠-٩]/g, d => String(AR_DIGITS.indexOf(d)));
}

// ---------- dhtmlx-compatible formats ----------
/** @type {Map<string, (w:number)=>string>} */
const compiled = new Map();
/**
 * **COMPILE A FORMAT STRING**
 * @description Returns a fast formatter for wall numbers (the equivalent of dhtmlx `date_to_str`).
 *   Names (%D %l %M %F) come from Intl in the given locale.
 * @param {string} fmt
 * @param {string} [locale='en']
 * @return {(w:number) => string}
 * @author Alaaldeen Hammad
 */
export function toStr(fmt, locale = 'en') {
  const k = locale + '|' + fmt;
  const hit = compiled.get(k);
  if (hit) return hit;
  /** @type {Record<string, (d:Date, w:number) => string>} */
  const T = {
    Y: d => String(d.getUTCFullYear()), y: d => pad(d.getUTCFullYear() % 100),
    m: d => pad(d.getUTCMonth() + 1), n: d => String(d.getUTCMonth() + 1),
    d: d => pad(d.getUTCDate()), j: d => String(d.getUTCDate()),
    H: d => pad(d.getUTCHours()), G: d => String(d.getUTCHours()),
    h: d => pad(d.getUTCHours() % 12 || 12), g: d => String(d.getUTCHours() % 12 || 12),
    i: d => pad(d.getUTCMinutes()), s: d => pad(d.getUTCSeconds()),
    a: d => (d.getUTCHours() < 12 ? 'am' : 'pm'), A: d => (d.getUTCHours() < 12 ? 'AM' : 'PM'),
    D: (d, w) => intl(locale, { weekday: 'short' }).format(w), l: (d, w) => intl(locale, { weekday: 'long' }).format(w),
    M: (d, w) => intl(locale, { month: 'short' }).format(w), F: (d, w) => intl(locale, { month: 'long' }).format(w),
    W: (d, w) => pad(isoWeek(w))
  };
  // split once into literal text and token functions
  /** @type {Array<string|((d:Date, w:number)=>string)>} */
  const parts = [];
  let lit = '';
  for (let i = 0; i < fmt.length; i++) {
    const c = fmt[i], n = fmt[i + 1];
    if (c === '%' && n !== undefined && T[n]) { if (lit) parts.push(lit); lit = ''; parts.push(T[n]); i++; }
    else lit += c;
  }
  if (lit) parts.push(lit);
  const f = (/** @type {number} */ w) => { const d = new Date(w); let s = ''; for (const p of parts) s += typeof p === 'string' ? p : p(d, w); return s; };
  compiled.set(k, f);
  return f;
}

/** Format a wall value with dhtmlx tokens. */
export const format = (/** @type {number|string|Date} */ v, /** @type {string} */ fmt, locale = 'en') => toStr(fmt, locale)(toWall(v));

/**
 * **PARSE A STRING WITH A FORMAT**
 * @description Numeric tokens only (%Y %y %m %n %d %j %H %G %h %g %i %s %a %A); the
 *   equivalent of dhtmlx `str_to_date`. Throws E_DATE_INVALID when the text doesn't match.
 * @param {string} str
 * @param {string} fmt
 * @return {number} wall number
 * @author Alaaldeen Hammad
 */
export function parse(str, fmt) {
  /** @type {string[]} */
  const order = [];
  let re = '';
  for (let i = 0; i < fmt.length; i++) {
    const c = fmt[i], n = fmt[i + 1];
    if (c === '%' && n && 'YymndjHGhgisaA'.includes(n)) {
      order.push(n); i++;
      re += n === 'Y' ? '(\\d{4})' : n === 'a' || n === 'A' ? '([AaPp][Mm])' : '(\\d{1,2})';
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  const m = new RegExp('^' + re + '$').exec(String(str).trim());
  if (!m) throw new MawidError('E_DATE_INVALID', `"${str}" does not match "${fmt}"`);
  let y = 1970, mo = 1, d = 1, h = 0, mi = 0, s = 0, pm = null;
  order.forEach((t, i) => {
    const v = m[i + 1];
    if (t === 'Y') y = +v; else if (t === 'y') y = 2000 + +v;
    else if (t === 'm' || t === 'n') mo = +v; else if (t === 'd' || t === 'j') d = +v;
    else if (t === 'H' || t === 'G' || t === 'h' || t === 'g') h = +v;
    else if (t === 'i') mi = +v; else if (t === 's') s = +v;
    else pm = /p/i.test(v);
  });
  if (pm !== null) h = (h % 12) + (pm ? 12 : 0);
  return toWall(`${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}`);
}
