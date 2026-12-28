// @vitest-environment happy-dom
/**
 * Phase 2: create() and the time-grid view against the engine (happy-dom).
 * @author Alaaldeen Hammad
 */
import { describe, it, expect, afterEach } from 'vitest';
import { create } from '../../src/create.js';
import { createFakeProvider, tick } from '../../fixtures/fake-provider.js';
import { pack, register } from '../../src/i18n/index.js';

const DAY = '2026-12-14';               // a Monday
const NOW = () => `${DAY}T10:20`;
const R1 = { id: 'R1', name: 'Dermatology', slotMinutes: 15, groups: ['g'], capacity: { perSlot: 2, overbookPerDay: 1, allowOverbook: true } };
const R2 = { id: 'R2', name: 'Cardio <b>', slotMinutes: 30, groups: ['g'], color: { r: 10, g: 20, b: 30 } };
const spans = d => [
  { resourceId: 'R1', start: `${d}T08:00`, end: `${d}T12:00`, type: 'new', color: 'rgb(46,134,171)', label: 'New patient' },
  { resourceId: 'R1', start: `${d}T10:00`, end: `${d}T10:30`, kind: 'blocked', label: 'Meeting' },
  { resourceId: 'R2', start: `${d}T09:00`, end: `${d}T11:00`, capacity: 5 }
];
const evts = () => [
  { id: 1, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:15`, title: 'Lina Haddad', data: { ref: '111' } },
  { id: 2, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:30`, title: 'Omar Saleh' },
  { id: 3, resourceId: 'R1', start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'Reem Odeh', status: 'overbook' },
  { id: 4, resourceId: 'R1', start: '2026-12-15T08:00', end: '2026-12-15T08:15', title: '<img src=x onerror=alert(1)>' },
  { id: 5, resourceId: 'R2', start: `${DAY}T09:00`, end: `${DAY}T09:30`, title: 'Sami Odeh' }
];

/** @type {any[]} */
let live = [];
function make(o = {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const cal = create(host, { resources: [R1, R2], events: evts(), timespans: [...spans(DAY), ...spans('2026-12-15')], date: DAY, now: NOW, first_hour: 7, last_hour: 17, slot_height: 34, ...o });
  cal.flush();
  live.push(cal);
  return { cal, host, $: s => cal.el.querySelector(s), $$: s => [...cal.el.querySelectorAll(s)] };
}
afterEach(() => { live.forEach(c => c.destroy()); live = []; document.body.innerHTML = ''; });

describe('create()', () => {
  it('mounts one .mawid root and returns the engine API', () => {
    const { cal, host } = make({ label: 'Clinic' });
    expect(host.querySelectorAll('.mawid')).toHaveLength(1);
    expect(cal.el.getAttribute('aria-label')).toBe('Clinic');
    expect(typeof cal.events.add).toBe('function');
    expect(cal.view).toBe('workweek');
  });
  it('accepts a selector and refuses anything that is not an element', () => {
    document.body.innerHTML = '<div id="x"></div>';
    const cal = create('#x', { resources: [R1] }); live.push(cal);
    expect(document.querySelector('#x .mawid')).not.toBeNull();
    expect(() => create('#nope')).toThrow(/E_CONFIG_INVALID/);
    expect(() => create(/** @type {any} */ ({}))).toThrow(/E_CONFIG_INVALID/);
  });
  it('destroy removes the DOM and stops the engine; a second destroy is harmless', () => {
    const { cal, host } = make();
    cal.destroy();
    expect(host.innerHTML).toBe('');
    expect(() => cal.events.query({})).toThrow(/E_DESTROYED/);
    expect(() => cal.destroy()).not.toThrow();
  });
  it('several instances on one page stay independent', () => {
    const a = make(), b = make({ view: 'day', capsule_theme: 'patient-coin' });
    expect(a.$$('.mw-col')).toHaveLength(5);
    expect(b.$$('.mw-col')).toHaveLength(1);
    expect(a.cal.el.dataset.capsule).toBe('ticket-stub');
    expect(b.cal.el.dataset.capsule).toBe('patient-coin');
    b.cal.events.update(1, { title: 'Changed' }); b.cal.flush();
    expect(a.$('[data-id="1"]').getAttribute('aria-label')).toContain('Lina Haddad');
  });
});

describe('time grid', () => {
  it('a language registered without day names shows its own names (Intl), not English', () => {
    register('fr', { ref: 'Dossier' });
    const { $ } = make({ locale: 'fr', view: 'day' });
    const head = /** @type {HTMLElement} */ ($('.mw-head')).textContent || '';
    expect(head).toMatch(/lun/i);                                  // Monday 14 December, in French
    expect(head).not.toMatch(/Mon/);
  });
  it('draws the work week: scale, headers, columns, weekend and today', () => {
    const { $, $$ } = make({ view: 'week' });
    expect($$('.mw-col')).toHaveLength(7);
    expect($$('.mw-head-cell[data-key]')).toHaveLength(7);
    expect($$('.mw-col.weekend').map(c => c.dataset.day)).toEqual(['2026-12-18', '2026-12-19']);
    expect($('.mw-col.today').dataset.day).toBe(DAY);
    expect($('.mw-head-cell.today .dnum').textContent).toBe('14');
    expect($$('.mw-head-cell.past')).toHaveLength(1);             // Sunday 13th
    expect($('.mw-grid').style.height).toBe(`${10 * 4 * 34}px`);   // 07–17 in 15-minute slots
    expect($$('.mw-scale span.hour').map(s => s.textContent).slice(0, 2)).toEqual(['08:00', '09:00']);
  });
  it('availability, blocked time, pips, full slots and the header meter', () => {
    const { $ } = make();
    const col = $(`.mw-col[data-key="${DAY}~R1"]`);
    const avail = col.querySelector('.mw-avail');
    expect(avail.getAttribute('style').replace(/\s/g, '')).toContain('--c:rgb(46,134,171)');
    expect(avail.getAttribute('style').replace(/\s/g, '')).toContain(`top:${4 * 34}px;height:${16 * 34}px`);
    expect(avail.title).toBe('New patient');
    expect(col.querySelector('.mw-blocked').title).toBe('Meeting');
    const pips = [...col.querySelectorAll('.mw-pips')];
    expect(pips).toHaveLength(16);
    expect(pips[0].classList.contains('full')).toBe(true);           // 08:00 has 2 of 2
    expect(pips[1].querySelectorAll('i.on')).toHaveLength(1);        // 08:15: Omar continues
    expect(col.querySelectorAll('.mw-full')).toHaveLength(1);
    expect(pips[4].querySelectorAll('i.on')).toHaveLength(1);        // the overbook counts (app rule)
    const head = $(`.mw-head-cell[data-key="${DAY}~R1"]`);
    expect(head.querySelector('.mw-count').textContent).toBe('2/32');
    expect(head.querySelector('.chip.ob').textContent).toBe('OB 1/1');
    expect(head.querySelector('.chip.ob').classList.contains('full')).toBe(true);
    expect(head.querySelector('[role=meter]').getAttribute('aria-valuenow')).toBe('2');
    // a day without hours
    expect($('.mw-head-cell[data-key="2026-12-16~R1"] .chip.off').textContent).toBe('No clinic hours');
    expect(document.querySelector('style')).toBeNull();               // no injected <style>, ever
  });
  it('capsules: overlap lanes, escaped titles, overbook status, access colour and host template', () => {
    const { $ } = make({ templates: { capsule: (ev, c) => ({ ref: 'X' + ev.id, accessLabel: c.timespan ? c.timespan.label + '!' : '' }) } });
    const a = $('[data-id="1"]'), b = $('[data-id="2"]');
    expect(a.getAttribute('style')).toContain('/ 2) * 0 + 2px');
    expect(b.getAttribute('style')).toContain('/ 2) * 1 + 2px');
    expect(a.getAttribute('style').replace(/\s/g, '')).toContain('--lc:rgb(46,134,171)');
    expect(a.querySelector('.mw-cap-hrn').textContent).toBe('HRN X1');
    expect(a.getAttribute('aria-label')).toContain('New patient!');
    expect($('[data-id="3"]').classList.contains('s-overbook')).toBe(true);
    expect($('[data-id="3"]').getAttribute('style')).not.toContain('--lc');
    expect($('img')).toBeNull();
    expect($('[data-id="4"] .mw-cap-name').textContent).toBe('<img src=x onerror=alert(1)>');
  });
  it('readonly marks every capsule locked', () => {
    const { $ } = make({ readonly: true });
    expect($('[data-id="1"]').classList.contains('locked')).toBe(true);
  });
  it('redraws only the touched column and keeps unchanged capsule nodes', async () => {
    const { cal, $ } = make();
    const before = cal.viewStats.columns;
    const keep = $('[data-id="2"]'), other = $('[data-id="4"]');
    await cal.events.update(1, { title: 'Lina H.' });
    cal.flush();
    expect(cal.viewStats.columns - before).toBe(1);
    expect($('[data-id="2"]')).toBe(keep);
    expect($('[data-id="4"]')).toBe(other);
    expect($('[data-id="1"] .mw-cap-name').textContent).toBe('Lina H.');
    await cal.events.remove(2); cal.flush();
    expect($('[data-id="2"]')).toBeNull();
    await cal.events.add({ id: 9, resourceId: 'R1', start: `${DAY}T11:00`, end: `${DAY}T11:15`, title: 'New' }); cal.flush();
    expect($('[data-id="9"]')).not.toBeNull();
  });
  it('a focused capsule keeps focus when it is redrawn', async () => {
    const { cal, $ } = make();
    $('[data-id="1"]').focus();
    await cal.events.update(1, { title: 'Again' }); cal.flush();
    expect(document.activeElement).toBe($('[data-id="1"]'));
  });
  it('navigation, view and options redraw in the next frame', async () => {
    const { cal, $, $$ } = make();
    await cal.setView('day'); cal.flush();
    expect($$('.mw-col')).toHaveLength(1);
    await cal.next(); cal.flush();
    expect($('.mw-col').dataset.day).toBe('2026-12-15');
    cal.set({ capsule_theme: 'coin', theme: 'dark', tokens: { accent: '#123456' } }); cal.flush();
    expect(cal.el.dataset.capsule).toBe('patient-coin');
    expect(cal.el.dataset.theme).toBe('dark');
    expect(cal.el.style.getPropertyValue('--mw-accent')).toBe('#123456');
    expect(cal.el.style.getPropertyValue('--mw-slot-h')).toBe('34px');
  });
  it('Arabic: right to left, Arabic strings, Arabic-Indic digits and Hijri dates', () => {
    const { cal, $ } = make({ locale: 'ar', digits: 'arab', hijri: 'secondary' });
    expect(cal.el.getAttribute('dir')).toBe('rtl');
    expect(cal.el.getAttribute('lang')).toBe('ar');
    expect($('.mw-head-cell.today .dnum').textContent).toBe('١٤');
    expect($('.mw-head-cell.today .hij').textContent.length).toBeGreaterThan(2);
    expect($('[data-id="1"] .mw-cap-hrn-l').textContent.trim()).toBe('رقم الملف');
    cal.set({ dir: 'ltr', hijri: 'primary' }); cal.flush();
    expect(cal.el.getAttribute('dir')).toBe('ltr');
    expect($('.mw-head-cell.today .hij').textContent).toMatch(/١٤/);  // Gregorian moves under the Hijri day
  });
  it('a private language code keeps the Hijri calendar and the digits', () => {
    register('ar-x-clinic', { ...pack('ar'), ref: 'رقم الموعد' });
    const { cal, $ } = make({ locale: 'ar-x-clinic', digits: 'arab', hijri: 'secondary', toolbar: true });
    const hijri = /** @type {HTMLElement} */ ($('.mw-head-cell.today .hij')).textContent;
    const title = /** @type {HTMLElement} */ ($('.mw-toolbar')).textContent;
    cal.set({ locale: 'ar' }); cal.flush();
    expect(hijri).toBe(/** @type {HTMLElement} */ ($('.mw-head-cell.today .hij')).textContent);   // the same as plain Arabic
    expect(hijri).toMatch(/رجب|جمادى/);
    expect(title).toMatch(/رجب|جمادى/);
    register('ur-x-clinic', { dir: 'rtl' });                          // no name lists: Intl writes the times too
    cal.set({ locale: 'ur-x-clinic' }); cal.flush();
    expect($('.mw-head-cell.today .dnum').textContent).toBe('١٤');
  });
  it('multi-clinic day: one column per clinic, clinic headers, each with its own slot lines', async () => {
    const { cal, $, $$ } = make({ enable_multi_mode: true });
    await cal.setMode('multi'); cal.flush();
    expect($$('.mw-col').map(c => c.dataset.rid)).toEqual(['R1', 'R2']);
    expect($('.mw-col.home').dataset.rid).toBe('R1');
    expect($('.mw-head-cell.clinic.home .chip.home').textContent).toBe('Your clinic');
    expect($$('.mw-clinichead b').map(b => b.textContent)).toEqual(['Dermatology', 'Cardio <b>']);
    expect($('.mw-col[data-rid="R2"]').getAttribute('style').replace(/\s/g, '')).toContain('--cc:rgb(10,20,30)');
    // shared clock = 15 (finest that fits 15 and 30); R2 slot lines are two units tall
    expect($('.mw-col[data-rid="R2"] .mw-lines').getAttribute('style').replace(/\s/g, '')).toContain('--mw-slot-h:68px');
    expect($$('.mw-col[data-rid="R2"] .mw-pips b').map(b => b.textContent)).toContain('1/5');   // > 3 places: a number
    expect($$('.mw-scale span:not(.mw-scale-now)').every(s => /:(00|30)$/.test(s.textContent))).toBe(true);
    expect($('.mw-clinicsub .chip').textContent).toBe('15 min');
  });
  it('the past veil and now line follow the clock', () => {
    const { $, cal } = make();
    expect($('.mw-col[data-day="2026-12-13"] .mw-veil').style.height).toBe('100%');
    const today = $(`.mw-col[data-key="${DAY}~R1"]`);
    const y = (10 * 60 + 20 - 7 * 60) / 15 * 34;
    expect(parseFloat(today.querySelector('.mw-veil').style.height)).toBeCloseTo(y, 3);
    expect(today.querySelector('.mw-now-tag').textContent).toBe('10:20');
    expect($('.mw-col[data-day="2026-12-15"] .mw-nowlayer').innerHTML).toBe('');
    cal.set({ now_style: 'line' }); cal.flush();
    expect($('.mw-col[data-day="2026-12-15"] .mw-now.faint')).not.toBeNull();
    expect($('.mw-scale .mw-now-pill').textContent).toBe('10:20');
    cal.set({ now_style: 'none' }); cal.flush();
    expect($('.mw-now')).toBeNull();
  });
  it('coin theme stacks three or more patients in a slot; a click opens the stack', () => {
    const extra = [6, 7].map(id => ({ id, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:15`, title: 'P' + id }));
    const { cal, $, $$ } = make({ capsule_theme: 'patient-coin', events: [...evts(), ...extra] });
    const st = $('.mw-stack');
    expect(st.getAttribute('aria-label')).toMatch(/^4 patients/);
    expect($('[data-id="1"]')).toBeNull();
    st.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect($('.mw-stack')).not.toBeNull();
    st.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect($('.mw-stack')).toBeNull();
    expect($$(`.mw-col[data-key="${DAY}~R1"] .mw-ev[data-id]`).length).toBeGreaterThanOrEqual(5);
    expect(cal.el.ownerDocument.activeElement.classList.contains('mw-ev')).toBe(true);
    $('.mw-grid').dispatchEvent(new MouseEvent('click', { bubbles: true }));   // a click elsewhere does nothing
  });
  it('shows loading while the provider answers, then draws the data', async () => {
    const fake = createFakeProvider({ events: evts(), timespans: spans(DAY), manual: true });
    const { cal, $ } = make({ events: undefined, timespans: undefined, provider: fake.provider });
    await tick();
    expect(cal.el.classList.contains('is-loading')).toBe(true);
    await fake.flush(); cal.flush();
    expect(cal.el.classList.contains('is-loading')).toBe(false);
    expect($('[data-id="1"]')).not.toBeNull();
  });
  it('far-off capsules are drawn as focusable shells and filled in place when scrolled near', async () => {
    const late = { id: 8, resourceId: 'R1', start: `${DAY}T16:00`, end: `${DAY}T16:15`, title: 'Late Patient' };
    const host = document.createElement('div'); document.body.appendChild(host);
    const cal = create(host, { resources: [R1, R2], events: [...evts(), late], timespans: spans(DAY), date: DAY, now: NOW, first_hour: 7, last_hour: 17, slot_height: 34, view: 'day' });
    live.push(cal);
    const body = cal.el.querySelector('.mw-body');
    Object.defineProperty(body, 'clientHeight', { configurable: true, get: () => 100 });   // a 100 px window at the top
    cal.flush();
    // the view scrolled to 09:20 (an hour before now): 09:00 is near, 16:00 is far
    expect(body.scrollTop).toBe((9 * 60 + 20 - 7 * 60) / 15 * 34 - 8);
    const near = cal.el.querySelector('[data-id="3"]'), far = cal.el.querySelector('[data-id="8"]');
    expect(near.querySelector('.mw-cap-name').textContent).toBe('Reem Odeh');
    expect(far.children).toHaveLength(0);                                   // shell: no content yet
    expect(far.getAttribute('aria-label')).toContain('Late Patient');       // still announced and focusable
    expect(far.getAttribute('tabindex')).toBe('0');
    far.focus();
    body.scrollTop = 9 * 4 * 34;                                            // 16:00 comes near
    body.dispatchEvent(new Event('scroll'));
    await new Promise(r => setTimeout(r, 40));
    expect(cal.el.querySelector('[data-id="8"]')).toBe(far);                // same element
    expect(far.querySelector('.mw-cap-name').textContent).toBe('Late Patient');
    expect(document.activeElement).toBe(far);
    await cal.events.update(8, { title: 'Late P.' }); cal.flush();
    expect(cal.el.querySelector('[data-id="8"] .mw-cap-name').textContent).toBe('Late P.');
  });
  it('render() and invalidate are safe to call any time', () => {
    const { cal } = make();
    cal.render(); cal.flush();
    expect(cal.viewStats.frames).toBeGreaterThan(1);
  });
});
