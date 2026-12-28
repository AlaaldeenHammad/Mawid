// @vitest-environment happy-dom
/**
 * Phase 2: DOM helpers, capsule renderer, language packs (no engine).
 * @author Alaaldeen Hammad
 */
import { describe, it, expect, vi } from 'vitest';
import { esc, h, html, createScheduler, fromHTML } from '../../src/render/dom.js';
import * as Capsules from '../../src/render/capsules.js';
import { icon } from '../../src/render/icons.js';
import { pack, register, codes } from '../../src/i18n/index.js';
import { cssColor } from '../../src/views/timegrid.js';

const L = pack('en');
const ctx = (o = {}) => ({
  theme: 'ticket-stub', step: 15, height: 40, style: 'top:0px', icon,
  fmt: { time: w => new Date(w).toISOString().slice(11, 16), parts: w => { const t = new Date(w).toISOString(); return { hh: t.slice(11, 13), mm: t.slice(14, 16) }; }, num: n => String(n) },
  L: { status: L.status, ref: L.ref, min: L.min, patients: L.patients, expand: L.expand }, ...o
});
const W = Date.UTC(2026, 11, 14, 9, 0);
const ev = (o = {}) => ({ id: 1, start_date: W, end_date: W + 15 * 60000, text: 'Lina Haddad', ref: '123456', status: 'scheduled', ...o });

describe('dom helpers', () => {
  it('escapes text and attribute values', () => {
    expect(esc('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    expect(esc(null)).toBe('');
  });
  it('h escapes values, joins arrays, skips null/false and passes raw and nested results', () => {
    const name = '<img src=x onerror=alert(1)>';
    const out = h`<b>${name}</b>${[1, h`<i>${'a&b'}</i>`]}${null}${false}${h.raw('<hr>')}`;
    expect(html(out)).toBe('<b>&lt;img src=x onerror=alert(1)&gt;</b>1<i>a&amp;b</i><hr>');
    expect(String(out)).toBe(html(out));
  });
  it('the frame scheduler runs once per frame, flushes and cancels', async () => {
    const fn = vi.fn();
    const s = createScheduler(fn);
    s.schedule(); s.schedule(); s.schedule();
    expect(s.pending).toBe(true);
    s.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.pending).toBe(false);
    s.flush();                      // nothing pending: no call
    expect(fn).toHaveBeenCalledTimes(1);
    s.schedule(); s.cancel();
    await new Promise(r => setTimeout(r, 40));
    expect(fn).toHaveBeenCalledTimes(1);
    s.schedule();
    await new Promise(r => setTimeout(r, 40));
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('fromHTML makes one element', () => {
    const el = fromHTML('  <div class="a"><span></span></div> ');
    expect(el.className).toBe('a');
  });
  it('cssColor accepts CSS strings and an {r,g,b} object, refuses the rest', () => {
    expect(cssColor('rgb(1,2,3)')).toBe('rgb(1,2,3)');
    expect(cssColor('#0D7480')).toBe('#0D7480');
    expect(cssColor({ r: 46, g: 134, b: 171 })).toBe('rgb(46,134,171)');
    expect(cssColor('red;background:url(x)')).toBe('');
    expect(cssColor({ r: 'x' })).toBe('');
    expect(cssColor(null)).toBe('');
  });
});

describe('capsules', () => {
  it('resolves themes, aliases and unknown names (with a warning)', () => {
    const warn = vi.fn();
    expect(Capsules.resolveTheme('')).toBe('ticket-stub');
    expect(Capsules.resolveTheme('COIN')).toBe('patient-coin');
    expect(Capsules.resolveTheme('transit-line')).toBe('transit-line');
    expect(Capsules.resolveTheme('nope', warn)).toBe('ticket-stub');
    expect(warn).toHaveBeenCalledOnce();
    expect(Capsules.themes()).toHaveLength(4);
  });
  it('size classes follow each theme', () => {
    expect(Capsules.sizeClass(30, 'ticket-stub')).toBe('sz-short');
    expect(Capsules.sizeClass(50, 'ticket-stub')).toBe('sz-mid');
    expect(Capsules.sizeClass(80, 'ticket-stub')).toBe('sz-tall');
    expect(Capsules.sizeClass(200, 'ticket-stub')).toBe('sz-xl');
    expect(Capsules.sizeClass(40, 'patient-coin')).toBe('sz-mid');
  });
  it('initials skip Arabic and al- prefixes', () => {
    expect(Capsules.initials('Lina Haddad')).toBe('LH');
    expect(Capsules.initials('أحمد الخطيب')).toBe('أخ');
    expect(Capsules.initials('al-Masri')).toBe('M');
    expect(Capsules.initials('')).toBe('');
  });
  it('renders one capsule with escaped text, labels and a resize handle', () => {
    const el = fromHTML(Capsules.render(ev({ text: '<b>x</b>', accessLabel: 'New patient', color: 'rgb(1,2,3)' }), ctx()));
    expect(el.querySelector('b')).toBeNull();
    expect(el.querySelector('.mw-cap-name').textContent).toBe('<b>x</b>');
    // the reference is spoken too (WCAG 2.5.3)
    expect(el.getAttribute('aria-label')).toBe('<b>x</b>, HRN 123456, 09:00–09:15, 15 min, Scheduled, New patient');
    expect(el.classList.contains('s-scheduled')).toBe(true);
    expect(el.classList.contains('one')).toBe(true);
    expect(el.querySelector('.mw-ev-resize')).not.toBeNull();
    expect(el.getAttribute('style').replace(/\s/g, '')).toContain('--lc:rgb(1,2,3)');
    expect(el.querySelector('.mw-cap-hrn').textContent).toBe('HRN 123456');
  });
  it('no reference: no label for it, on screen or spoken', () => {
    for (const ref of [undefined, '']) {
      const el = fromHTML(Capsules.render(ev({ ref }), ctx()));
      expect(el.querySelector('.mw-cap-hrn')).toBeNull();
      expect(el.textContent).not.toContain('HRN');
      expect(el.getAttribute('aria-label')).toBe('Lina Haddad, 09:00–09:15, 15 min, Scheduled');
      expect(el.querySelector('.mw-cap-range')).not.toBeNull();       // the time stays
    }
  });
  it('locked, fixed (exam) and draft capsules', () => {
    const locked = fromHTML(Capsules.render(ev({ status: 'referral' }), ctx()));
    expect(locked.classList.contains('locked')).toBe(true);
    expect(locked.querySelector('.mw-ev-resize')).toBeNull();
    const fixed = fromHTML(Capsules.render(ev({ movable: false, exam: 'CT head', kind: 'radiology', end_date: W + 45 * 60000 }), ctx({ selected: true, fill: 150 })));
    expect(fixed.className).toContain('fixed');
    expect(fixed.className).toContain('k-radiology');
    expect(fixed.className).toContain('multi');
    expect(fixed.className).toContain('pinned');
    expect(fixed.getAttribute('style').replace(/\s/g, '')).toContain('--fill:100%');
    expect(fixed.querySelector('.mw-cap-exam').textContent).toBe('CT head');
    const draft = fromHTML(Capsules.render(ev({ status: 'draft' }), ctx()));
    expect(draft.getAttribute('aria-hidden')).toBe('true');
    expect(draft.hasAttribute('data-id')).toBe(false);
  });
  it('renders a stack with coins and a spoken summary', () => {
    const el = fromHTML(Capsules.renderStack({ key: 'k1', start_date: W, stack: [ev(), ev({ id: 2, text: 'Omar Saleh', status: 'checkedin', color: 'red' }), ev({ id: 3, text: 'Reem Odeh' })] }, ctx()));
    expect(el.dataset.stack).toBe('k1');
    expect(el.querySelectorAll('.mw-stack-coins span')).toHaveLength(3);
    expect(el.getAttribute('aria-label')).toBe('3 patients, 09:00: Lina Haddad, Omar Saleh, Reem Odeh. Press to show each patient.');
    expect(el.textContent).toContain('Checked in 1');
  });
});

describe('language packs', () => {
  it('picks a pack by language, falls back to English', () => {
    expect(pack('ar-JO').dir).toBe('rtl');
    expect(pack('fr').dir).toBe('ltr');
    expect(pack('').ref).toBe('HRN');
    expect(pack('ar').min('5')).toBe('5 دقيقة');
  });
  it('a regional or private code is found in any case, and starts from its own language', () => {
    register('ar-JO', { ref: 'رقم الموعد' });
    for (const l of ['ar-JO', 'ar-jo', 'AR-jo']) expect(pack(l).ref, l).toBe('رقم الموعد');
    expect(pack('ar-JO').dir).toBe('rtl');
    expect(pack('ar-JO').min('5')).toBe('5 دقيقة');
    expect(pack('ar-JO').days).toEqual(pack('ar').days);
    expect(pack('ar').ref).toBe('رقم الملف');                         // the language itself is untouched
    register('ar-jo', { now: 'حالا' });                               // the same code again: earlier strings stay
    expect(pack('ar-JO')).toMatchObject({ ref: 'رقم الموعد', now: 'حالا' });
    register('AR-x-Dental', { status: { walkin: 'x' } });
    expect(pack('ar-x-dental').status).toEqual({ ...pack('ar').status, walkin: 'x' });
  });
  it('register adds or overrides strings', () => {
    register('ar', { ref: 'رقم المريض', status: { scheduled: 'محجوز' } });
    expect(pack('ar').ref).toBe('رقم المريض');
    expect(pack('ar').status.scheduled).toBe('محجوز');
    expect(pack('ar').status.noshow).toBe('لم يحضر');
    register('tr', { ref: 'Dosya' });
    expect(pack('tr').ref).toBe('Dosya');
    expect(pack('tr').status.scheduled).toBe('Scheduled');
    expect(codes()).toContain('tr');
  });
  it('a new language takes no English day or month names; overriding a shipped one keeps its names', () => {
    register('de', { ref: 'Akte' });
    expect([pack('de').days, pack('de').daysLong, pack('de').months]).toEqual([undefined, undefined, undefined]);
    expect(pack('de').status.scheduled).toBe('Scheduled');           // other strings still fall back to English
    register('de', { months: ['Jan.'] });                             // a later call merges into the new pack
    expect(pack('de').months).toEqual(['Jan.']);
    register('en', { ref: 'HRN' });
    expect(pack('en').daysLong?.[0]).toBe('Sunday');
  });
});
