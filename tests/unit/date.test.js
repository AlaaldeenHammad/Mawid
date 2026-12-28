/**
 * Mawid scheduler: core/date tests (wall-clock edge cases)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import * as D from '../../src/core/date.js';

const W = s => D.toWall(s);
const S = w => D.toWallString(w);

describe('toWall / toWallString', () => {
  it('reads every accepted input as the same wall clock', () => {
    const t = Date.UTC(2026, 11, 20, 9, 15);
    expect(W('2026-12-20T09:15')).toBe(t);
    expect(W('2026-12-20 09:15')).toBe(t);
    expect(W('2026/12/20 09:15')).toBe(t);              // a format many servers send
    expect(W('2026-12-20T09:15:00.000')).toBe(t);
    expect(W(new Date(2026, 11, 20, 9, 15))).toBe(t);     // local fields, whatever the machine's zone
    expect(W(t)).toBe(t);
    expect(W('2026-12-20')).toBe(Date.UTC(2026, 11, 20));
  });
  it('rejects impossible and malformed dates', () => {
    for (const bad of ['2026-02-30', '2026-13-01', '2026-12-20T25:00', 'tomorrow', '', NaN, null, undefined, {}, new Date('x')]) {
      expect(() => W(bad), String(bad)).toThrow(/E_DATE_INVALID/);
    }
  });
  it('round-trips, with optional seconds', () => {
    expect(S(W('2026-12-20T09:05'))).toBe('2026-12-20T09:05');
    expect(D.toWallString(W('2026-12-20T09:05:07'), true)).toBe('2026-12-20T09:05:07');
  });
  it('toLocalDate gives a Date whose local fields are the wall clock', () => {
    const d = D.toLocalDate(W('2026-12-20T09:15'));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 20, 9, 15]);
  });
});

describe('arithmetic', () => {
  it('a day is always 24 h (no DST shift, even across a zone change date)', () => {
    // 2026-03-27 is a DST change in Europe/Asia zones that have one; wall time must not move
    expect(S(D.add(W('2026-03-27T09:00'), 1, 'day'))).toBe('2026-03-28T09:00');
    expect(S(D.add(W('2026-10-30T09:00'), 1, 'day'))).toBe('2026-10-31T09:00');
  });
  it('minutes, hours, weeks, months (clamped), years, leap days', () => {
    expect(S(D.add(W('2026-12-20T23:50'), 15, 'minute'))).toBe('2026-12-21T00:05');
    expect(S(D.add(W('2026-12-20T09:00'), -2, 'hour'))).toBe('2026-12-20T07:00');
    expect(S(D.add(W('2026-12-20T09:00'), 1, 'week'))).toBe('2026-12-27T09:00');
    expect(S(D.add(W('2027-01-31T09:00'), 1, 'month'))).toBe('2027-02-28T09:00');
    expect(S(D.add(W('2028-01-31T09:00'), 1, 'month'))).toBe('2028-02-29T09:00');
    expect(S(D.add(W('2026-03-15T09:00'), -3, 'month'))).toBe('2025-12-15T09:00');
    expect(S(D.add(W('2028-02-29T09:00'), 1, 'year'))).toBe('2029-02-28T09:00');
    expect(() => D.add(0, 1, 'fortnight')).toThrow(/E_DATE_INVALID/);
  });
  it('startOf with a Sunday (default) or Saturday/Monday week start', () => {
    const wed = W('2026-12-23T10:30');
    expect(S(D.startOf(wed, 'day'))).toBe('2026-12-23T00:00');
    expect(S(D.startOf(wed, 'week'))).toBe('2026-12-20T00:00');
    expect(S(D.startOf(wed, 'week', 1))).toBe('2026-12-21T00:00');
    expect(S(D.startOf(wed, 'week', 6))).toBe('2026-12-19T00:00');
    expect(S(D.startOf(W('2026-12-20T00:00'), 'week'))).toBe('2026-12-20T00:00');
    expect(S(D.startOf(wed, 'month'))).toBe('2026-12-01T00:00');
    expect(S(D.startOf(wed, 'year'))).toBe('2026-01-01T00:00');
    expect(() => D.startOf(wed, 'decade')).toThrow();
  });
  it('helpers: dayKey, weekday, minutesOfDay, isSameDay, diff, daysIn, isoWeek', () => {
    const w = W('2026-12-20T09:15');
    expect(D.dayKey(w)).toBe('2026-12-20');
    expect(D.weekday(w)).toBe(0);
    expect(D.minutesOfDay(w)).toBe(555);
    expect(D.isSameDay(w, W('2026-12-20T23:59'))).toBe(true);
    expect(D.isSameDay(w, W('2026-12-21T00:00'))).toBe(false);
    expect(D.diff(W('2026-12-20T10:00'), w)).toBe(45);
    expect(D.diff(W('2026-12-22T08:00'), w, 'day')).toBe(1);
    expect(D.diff(W('2026-12-20T12:00'), w, 'hour')).toBe(2);
    expect(D.daysIn(W('2026-12-20T10:00'), W('2026-12-23T00:00')).map(D.dayKey)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(D.isoWeek(W('2026-12-31'))).toBe(53);
    expect(D.isoWeek(W('2027-01-04'))).toBe(1);
    expect(D.dayStart('2026-12-20T09:15')).toBe(W('2026-12-20'));
  });
});

describe('format / parse (dhtmlx tokens)', () => {
  const w = W('2026-03-07T09:05:04');
  it('numeric tokens', () => {
    expect(D.format(w, '%Y-%m-%d %H:%i:%s')).toBe('2026-03-07 09:05:04');
    expect(D.format(w, '%y/%n/%j %G:%i')).toBe('26/3/7 9:05');
    expect(D.format(W('2026-03-07T21:05'), '%h:%i %a | %g %A')).toBe('09:05 pm | 9 PM');
    expect(D.format(W('2026-03-07T00:30'), '%g:%i %A')).toBe('12:30 AM');
    expect(D.format(w, 'week %W, 100%')).toBe('week 10, 100%');
  });
  it('names in English and Arabic', () => {
    expect(D.format(w, '%D %l %M %F')).toBe('Sat Saturday Mar March');
    const ar = D.format(w, '%l %F', 'ar');
    expect(ar).toMatch(/السبت/);
    expect(ar).toMatch(/مارس|آذار/);
  });
  it('compiled formatters are cached', () => {
    expect(D.toStr('%d/%m', 'en')).toBe(D.toStr('%d/%m', 'en'));
  });
  it('parse is the inverse of format', () => {
    expect(D.parse('07/03/2026 09:05', '%d/%m/%Y %H:%i')).toBe(W('2026-03-07T09:05'));
    expect(D.parse('2026-3-7 9:05 PM', '%Y-%n-%j %g:%i %A')).toBe(W('2026-03-07T21:05'));
    expect(D.parse('12:10 am 26.03.07', '%h:%i %a %y.%m.%d')).toBe(W('2026-03-07T00:10'));
    expect(D.parse('2026-03-07 09:05:04', '%Y-%m-%d %H:%i:%s')).toBe(w);
    expect(() => D.parse('7 March', '%d/%m/%Y')).toThrow(/E_DATE_INVALID/);
  });
});

describe('Intl, Hijri, digits', () => {
  it('intl formatters print the wall clock and are cached', () => {
    const f = D.intl('en', { hour: '2-digit', minute: '2-digit', hour12: false });
    expect(f.format(W('2026-12-20T09:15'))).toBe('09:15');
    expect(D.intl('en', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe(f);
  });
  it('Hijri (Umm al-Qura) with an adjustment', () => {
    // 1 Ramadan 1448 AH = 2027-02-08 in Umm al-Qura
    const h = D.hijri(W('2027-02-08'));
    expect(h).toMatchObject({ day: 1, month: 9, year: 1448 });
    expect(h.monthName).toMatch(/Ram/);
    expect(D.hijri(W('2027-02-08'), 'en', -1)).toMatchObject({ month: 8 });
    expect(D.hijri(W('2027-02-08'), 'ar').monthName).toMatch(/رمضان/);
  });
  it('Hijri month names with a private code, and with a locale that has its own extension', () => {
    for (const l of ['ar-x-clinic', 'ar-JO-u-nu-arab', 'ar-u-nu-latn-x-clinic']) expect(D.hijri(W('2027-02-08'), l).monthName, l).toMatch(/رمضان/);
  });
  it('an Intl extension goes before a private part and replaces one already there', () => {
    expect(D.intlTag('ar', 'nu-arab')).toBe('ar-u-nu-arab');
    expect(D.intlTag('ar-JO-u-ca-gregory-nu-latn', 'nu-arab')).toBe('ar-JO-u-nu-arab');
    expect(D.intlTag('ar-x-clinic', 'nu-arab')).toBe('ar-u-nu-arab-x-clinic');
    expect(D.intlTag('ar-JO-u-nu-latn-x-u-clinic', 'nu-arab')).toBe('ar-JO-u-nu-arab-x-u-clinic');
  });
  it('Arabic-Indic digits both ways', () => {
    expect(D.digits('09:15')).toBe('٠٩:١٥');
    expect(D.digits('٠٩:١٥', 'latn')).toBe('09:15');
    expect(D.digits(2026)).toBe('٢٠٢٦');
  });
});
