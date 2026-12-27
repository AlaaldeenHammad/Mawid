// @vitest-environment happy-dom
/**
 * Phase 3: gestures, menu, cards and keyboard against the engine (happy-dom).
 * happy-dom does no layout, so element boxes are given here: the grid starts at y = 100,
 * column i spans x = 60 + 200·i … +200, and a capsule's box follows its inline top/height.
 * Real pointer behaviour in browsers is covered by tests/e2e/gestures.spec.js.
 * @author Alaaldeen Hammad
 */
import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from 'vitest';
import { create } from '../../src/create.js';
import { createFakeProvider, tick } from '../../fixtures/fake-provider.js';

const DAY = '2026-12-14';               // a Monday
const NOW = () => `${DAY}T10:20`;
const R1 = { id: 'R1', name: 'Dermatology', slotMinutes: 15, groups: ['g'], capacity: { perSlot: 2, overbookPerDay: 1, allowOverbook: true } };
const R2 = { id: 'R2', name: 'Cardiology', slotMinutes: 30, groups: ['g'] };
const spans = d => [
  { resourceId: 'R1', start: `${d}T08:00`, end: `${d}T12:00`, label: 'New patient' },
  { resourceId: 'R1', start: `${d}T10:00`, end: `${d}T10:30`, kind: 'blocked', label: 'Meeting' },
  { resourceId: 'R2', start: `${d}T09:00`, end: `${d}T11:00`, capacity: 5 }
];
const evts = () => [
  { id: 1, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:15`, title: 'Lina Haddad', data: { ref: '111' } },
  { id: 2, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:30`, title: 'Omar Saleh' },
  { id: 3, resourceId: 'R1', start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'Reem Odeh', status: 'referral' },
  { id: 5, resourceId: 'R2', start: `${DAY}T09:00`, end: `${DAY}T09:30`, title: 'Sami Odeh' },
  { id: 6, resourceId: 'R1', start: `${DAY}T11:45`, end: `${DAY}T12:00`, title: 'Late Patient' }
];

// ---------- layout stubs ----------
const TOP = 100, COLW = 200, H = 34, FIRST = 7 * 60, UNIT = 15;
/** client y of a time of day (the axis unit is 15 min in these tests) */
const yOf = (/** @type {string} */ hm) => { const [h, m] = hm.split(':').map(Number); return TOP + (h * 60 + m - FIRST) / UNIT * H; };
const xOf = (/** @type {number} */ i) => 60 + i * COLW + 50;
const box = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t, toJSON() {} });
let orig;
beforeAll(() => {
  const P = window.HTMLElement.prototype;
  orig = P.getBoundingClientRect;
  P.getBoundingClientRect = function () {
    const c = this.classList;
    if (c.contains('mw-grid')) return box(0, TOP, 1200, 4000);
    if (c.contains('mw-body')) return box(0, TOP, 1200, 2000);   // tall: no edge scrolling here
    if (c.contains('mw-col')) { const i = [...this.parentNode.querySelectorAll(':scope > .mw-col')].indexOf(this); return box(60 + i * COLW, TOP, COLW, 4000); }
    if (c.contains('mw-ev') && this.closest('.mw-col')) {
      const col = this.closest('.mw-col').getBoundingClientRect();
      return box(col.left + 2, TOP + parseFloat(this.style.top || '0'), COLW - 32, parseFloat(this.style.height || '0'));
    }
    return box(0, 0, 0, 0);
  };
});
afterAll(() => { window.HTMLElement.prototype.getBoundingClientRect = orig; });

// ---------- helpers ----------
/** @type {any[]} */
let live = [];
function make(o = {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const cal = create(host, { resources: [R1, R2], events: evts(), timespans: spans(DAY), date: DAY, view: 'day', now: NOW, first_hour: 7, last_hour: 17, slot_height: H, ...o });
  cal.flush();
  live.push(cal);
  return { cal, host, $: s => cal.el.querySelector(s), $$: s => [...cal.el.querySelectorAll(s)] };
}
afterEach(() => { live.forEach(c => c.destroy()); live = []; document.body.innerHTML = ''; vi.useRealTimers(); });
const frame = () => new Promise(r => setTimeout(r, 30));
function ptr(target, type, x, y, o = {}) {
  const ev = new window.PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...o });
  target.dispatchEvent(ev);
  return ev;
}
/** press on an element, move past the threshold, then to (x1, y1), release */
async function gesture(cal, el, x0, y0, x1, y1, { release = true } = {}) {
  const grid = cal.el.querySelector('.mw-grid');
  ptr(el, 'pointerdown', x0, y0);
  ptr(grid, 'pointermove', x0, y0 + 8);
  await frame();
  ptr(grid, 'pointermove', x1, y1);
  await frame();
  if (release) { ptr(grid, 'pointerup', x1, y1); await tick(); await tick(); cal.flush(); }
}
const key = (el, k, o = {}) => el.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
const capEl = (cal, id) => cal.el.querySelector(`.mw-ev[data-id="${id}"]`);

// ---------- drag ----------
describe('drag to move', () => {
  it('moves an appointment to the slot under it, reads it out and emits eventMove', async () => {
    const { cal, $ } = make();
    const moved = vi.fn(), started = vi.fn(), ended = vi.fn();
    cal.on('eventMove', moved); cal.on('gestureStart', started); cal.on('gestureEnd', ended);
    // grab 3 px below the capsule's top, drop with its top near 08:45
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:45`);
    expect(cal.events.get(1).end).toBe(`${DAY}T09:00`);
    expect(moved).toHaveBeenCalledTimes(1);
    expect(started).toHaveBeenCalledWith({ type: 'drag' });
    expect(ended).toHaveBeenCalledWith({ type: 'drag', committed: true });
    expect($('.mw-sr').textContent).toMatch(/Moved to Monday, 14 December/);
    expect($('.mw-ghost')).toBeNull();
    expect($('.mw-target')).toBeNull();
    expect($('.mw-timepill')).toBeNull();
  });
  it('shows the verdict while dragging: ghost, target and pill', async () => {
    const { cal, $ } = make();
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('10:00') + 4, { release: false });
    expect($('.mw-ghost')).not.toBeNull();
    expect($('.mw-ghost').getAttribute('data-id')).toBeNull();          // a copy without id or focus
    expect($('.mw-target').className).toContain('bad');                 // 10:00 is blocked
    expect($('.mw-timepill').textContent).toBe('That time is blocked.');
    cal.flush();
    expect(capEl(cal, 1).className).toContain('dragging-src');
    ptr($('.mw-grid'), 'pointermove', xOf(0), yOf('08:45') + 4);
    await frame();
    expect($('.mw-target').className).toBe('mw-target');
    expect($('.mw-timepill').textContent).toBe('08:00 → 08:45');
    key($('.mw-grid'), 'Escape');                                       // cancels: nothing saved
    cal.flush();
    expect($('.mw-ghost')).toBeNull();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
    expect(capEl(cal, 1).className).not.toContain('dragging-src');
  });
  it('refuses a drop the rules forbid, with a reason, and saves nothing', async () => {
    const { cal, $ } = make();
    const refused = vi.fn();
    cal.on('refused', refused);
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('10:00') + 4);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ action: 'move', reason: 'blocked', message: 'That time is blocked.' }));
    expect($('.mw-sr').textContent).toBe('That time is blocked.');
  });
  it('does not drag locked appointments (referral, read-only, movable:false, can())', async () => {
    const { cal } = make({ can: (a, ctx) => !(a === 'move' && ctx.event && ctx.event.id === 6) });
    cal.events.update(2, { movable: false });
    cal.flush();
    const refused = vi.fn();
    cal.on('refused', refused);
    await gesture(cal, capEl(cal, 3), xOf(0), yOf('09:00') + 4, xOf(0), yOf('11:00') + 4);
    await gesture(cal, capEl(cal, 2), xOf(0), yOf('08:00') + 4, xOf(0), yOf('11:00') + 4);
    await gesture(cal, capEl(cal, 6), xOf(0), yOf('11:45') + 4, xOf(0), yOf('11:00') + 4);
    expect(refused.mock.calls.map(c => c[0].reason)).toEqual(['referral', 'fixed', 'notAllowed']);
    expect(cal.events.get(3).start).toBe(`${DAY}T09:00`);
  });
  it('one change at a time: an appointment still being saved cannot be dragged again (Phase 5)', async () => {
    /** @type {(v: any) => void} */
    let finish = () => {};
    const provider = { events: async () => evts(), timespans: async () => spans(DAY), save: (/** @type {any} */ c) => new Promise(r => { finish = () => r(c.event); }) };
    const { cal } = make({ events: undefined, timespans: undefined, provider });
    await frame(); cal.flush();
    const refused = vi.fn();
    cal.on('refused', refused);
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    expect(cal.events.isPending(1)).toBe(true);
    cal.flush();
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:45') + 4, xOf(0), yOf('11:00') + 4);
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ action: 'move', reason: 'pending', message: 'This appointment is still being saved. Try again in a moment.' }));
    finish(null); await frame();
    expect(cal.events.isPending(1)).toBe(false);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:45`);
  });
  it('a drop on the same slot changes nothing', async () => {
    const { cal } = make();
    const moved = vi.fn();
    cal.on('eventMove', moved);
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:00') + 10);
    expect(moved).not.toHaveBeenCalled();
  });
  it('moves to another clinic in multi mode, rounded up to its slots', async () => {
    const { cal } = make({ enable_multi_mode: true });
    cal.resources.select(['R1', 'R2']);
    cal.setMode('multi');
    cal.flush();
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(1), yOf('09:00') + 4);
    const r = cal.events.get(1);
    expect([r.resourceId, r.start, r.end]).toEqual(['R2', `${DAY}T09:00`, `${DAY}T09:30`]);
    expect(cal.el.querySelector('.mw-sr').textContent).toMatch(/Moved to Cardiology/);
  });
  it('beforeEventMove can veto, or add fields to the change through target.patch', async () => {
    const { cal } = make();
    let veto = true;
    cal.on('beforeEventMove', (ev, t) => { if (veto) return false; t.patch.overbook = t.overbook ? 1 : 0; return true; });
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
    veto = false;
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:45`);
    expect(cal.events.get(1).overbook).toBe(0);
  });
  it('a refusal by the server puts it back, reads it out, and the capsule shows pending meanwhile', async () => {
    const fake = createFakeProvider({ events: evts(), timespans: spans(DAY), manual: true, withTimespans: true });
    const { cal, $ } = make({ provider: fake.provider, events: undefined, timespans: undefined });
    await fake.flush(); cal.flush();
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    cal.flush();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:45`);              // optimistic
    expect(capEl(cal, 1).className).toContain('is-pending');
    fake.fail(0, new Error('Slot taken')); await tick(); await tick(); await fake.flush();
    cal.flush();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
    expect($('.mw-sr').textContent).toBe('The change couldn’t be saved. It was put back.');
  });
});

// ---------- resize ----------
describe('resize', () => {
  it('is off by default (the handle is hidden)', () => {
    const { cal } = make();
    expect(cal.el.dataset.resize).toBe('off');
    cal.set({ drag: { move: true, resize: true, create: true } });
    expect(cal.el.dataset.resize).toBe('on');
  });
  it('extends to the slot under the pointer and saves the new end', async () => {
    const { cal, $ } = make({ drag: { resize: true } });
    const handle = capEl(cal, 1).querySelector('.mw-ev-resize');
    ptr(handle, 'pointerdown', xOf(0), yOf('08:15') - 2);
    ptr($('.mw-grid'), 'pointermove', xOf(0), yOf('08:30') + 10);
    await frame();
    expect(capEl(cal, 1).className).toContain('resizing');
    expect($('.mw-timepill').textContent).toBe('\u206608:00–08:45\u2069 · 45 min · 3 slots');
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('08:30') + 10);
    await tick(); await tick(); cal.flush();
    expect(cal.events.get(1).end).toBe(`${DAY}T08:45`);
    expect($('.mw-sr').textContent).toMatch(/^Now /);
  });
  it('refuses adding time outside the clinic hours', async () => {
    const { cal, $ } = make({ drag: { resize: true } });
    const refused = vi.fn();
    cal.on('refused', refused);
    ptr(capEl(cal, 6).querySelector('.mw-ev-resize'), 'pointerdown', xOf(0), yOf('12:00') - 2);
    ptr($('.mw-grid'), 'pointermove', xOf(0), yOf('12:15') + 10);
    await frame();
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('12:15') + 10);
    await tick(); cal.flush();
    expect(cal.events.get(6).end).toBe(`${DAY}T12:00`);
    expect(refused.mock.calls[0][0].reason).toBe('resizeOutside');
    expect(capEl(cal, 6).className).not.toContain('resizing');
  });
});

// ---------- stretch ----------
describe('stretch to select', () => {
  it('asks the host to create for the stretched slots; the draft stays until ctx.close()', async () => {
    const { cal, $ } = make();
    /** @type {any} */
    let got = null;
    cal.on('createRequest', ctx => { got = ctx; });
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10, { release: false });
    expect($('.mw-stretch .mw-ev.s-draft')).not.toBeNull();
    expect($('.mw-stretch-segs').children).toHaveLength(2);
    expect($('.mw-timepill').textContent).toContain('30 min · 2 slots');
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('11:15') + 10);
    await tick(); await tick();
    expect(got).toMatchObject({ type: 'range', resourceId: 'R1', start: `${DAY}T11:00`, end: `${DAY}T11:30`, slots: 2, overbook: false });
    expect($('.mw-stretch.pending')).not.toBeNull();
    got.close();
    expect($('.mw-stretch')).toBeNull();
  });
  it('ctx.open() shows the host form per appointment_creation_mode; closing it removes the draft', async () => {
    const { cal, $ } = make({ appointment_creation_mode: 'modal' });
    const closed = vi.fn();
    /** @type {any} */
    let h = null;
    cal.on('createRequest', ctx => { h = ctx.open({ title: 'Book', content: (/** @type {HTMLElement} */ b) => { b.innerHTML = '<input>'; }, onClose: closed }); });
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10);
    await tick(); await tick();
    expect(h.presentation).toBe('modal');
    expect(cal.el.querySelector('.mw-drawer.mw-modal')).not.toBeNull();
    expect($('.mw-stretch.pending')).not.toBeNull();
    h.close('saved');
    expect(closed).toHaveBeenCalledWith('saved');
    expect($('.mw-stretch')).toBeNull();
  });
  it('the draft goes away when an appointment is saved there', async () => {
    const { cal, $ } = make();
    cal.on('createRequest', ctx => { cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New' }); });
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10);
    expect($('.mw-stretch')).toBeNull();
    expect(cal.events.query({ resourceId: 'R1' }).some(e => e.title === 'New')).toBe(true);
  });
  it('refuses a range with a full slot, and beforeEventCreate can veto', async () => {
    const { cal, $ } = make();
    const created = vi.fn(), refused = vi.fn();
    cal.on('createRequest', created); cal.on('refused', refused);
    await gesture(cal, $('.mw-col'), xOf(0), yOf('08:00') + 6, xOf(0), yOf('08:00') + 25);   // 08:00 has 2 of 2 booked
    expect(refused.mock.calls[0][0]).toMatchObject({ action: 'create', reason: 'full' });
    cal.on('beforeEventCreate', () => false);
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10);
    expect(created).not.toHaveBeenCalled();
    expect($('.mw-stretch')).toBeNull();
  });
  it('outside the hours it is an overbook (warn), and read-only clinics refuse', async () => {
    const { cal, $ } = make();
    await gesture(cal, $('.mw-col'), xOf(0), yOf('13:00') + 6, xOf(0), yOf('13:00') + 20, { release: false });
    expect($('.mw-stretch').className).toContain('warn');
    expect($('.mw-timepill').textContent).toContain('overbook');
    key($('.mw-grid'), 'Escape');
    expect($('.mw-stretch')).toBeNull();
    cal.resources.update('R1', { readOnly: true });
    cal.flush();
    const refused = vi.fn();
    cal.on('refused', refused);
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10);
    expect(refused.mock.calls[0][0].reason).toBe('readonly');
  });
  it('echo: in multi mode the same time is checked in the other clinics', async () => {
    const { cal, $$ } = make({ enable_multi_mode: true });
    cal.resources.select(['R1', 'R2']);
    cal.setMode('multi');
    cal.flush();
    await gesture(cal, cal.el.querySelector('.mw-col'), xOf(0), yOf('09:15') + 6, xOf(0), yOf('09:15') + 20, { release: false });
    const echo = $$('.mw-echo');
    expect(echo).toHaveLength(1);
    expect(echo[0].className).toBe('mw-echo free');
    expect(echo[0].textContent).toBe('Free');
    // the echo covers R2's own 30-minute slot: 09:00–09:30
    expect(parseFloat(echo[0].style.top)).toBe(yOf('09:00') - TOP);
  });
});

// ---------- clicks and the menu ----------
describe('clicks and the context menu', () => {
  it('a click opens the menu (menu_on_click); keys move, Enter runs, Esc returns focus', async () => {
    const { cal, $ } = make();
    const edit = vi.fn(), click = vi.fn(), pick = vi.fn();
    cal.on('editRequest', edit); cal.on('eventClick', click); cal.on('menuClick', pick);
    const el = capEl(cal, 1);
    el.focus();
    ptr(el, 'pointerdown', xOf(0), yOf('08:00') + 4);
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('08:00') + 4);
    expect(click).toHaveBeenCalledWith(expect.objectContaining({ type: 'event', resourceId: 'R1' }));
    const menu = $('.mw-menu');
    expect(menu.className).toContain('open');
    expect(menu.getAttribute('role')).toBe('menu');
    expect($('.mw-menu-head').textContent).toBe('Lina Haddad · 08:00');
    const items = [...menu.querySelectorAll('[role="menuitem"]')].map(b => b.textContent);
    expect(items).toEqual(['Edit', 'Delete appointmentDel']);
    expect(document.activeElement.textContent).toBe('Edit');
    key(document.activeElement, 'ArrowDown');
    expect(document.activeElement.textContent).toBe('Delete appointmentDel');
    key(document.activeElement, 'ArrowDown');                                 // wraps
    expect(document.activeElement.textContent).toBe('Edit');
    key(document.activeElement, 'Escape');
    expect(menu.className).not.toContain('open');
    expect(document.activeElement).toBe(capEl(cal, 1));
    cal.openMenu({ eventId: 1 });
    key(document.activeElement, 'Enter');
    expect(pick).toHaveBeenCalledWith('edit', expect.anything());
    expect(edit).toHaveBeenCalledWith(cal.events.get(1), expect.anything());
  });
  it('a click inside the menu right after it opened is ignored (double-click safety)', () => {
    const { cal, $ } = make();
    cal.on('editRequest', () => {});
    cal.openMenu({ eventId: 1 });
    $('.mw-menu button').click();
    expect($('.mw-menu').className).toContain('open');
  });
  it('slot menu: new appointment or overbook depending on the slot, and find next free', async () => {
    const { cal, $ } = make();
    cal.on('createRequest', () => {});
    cal.openMenu({ resourceId: 'R1', start: `${DAY}T11:00` });
    expect($('.mw-menu-head').textContent).toBe('Slot Monday, 14 December ⁦11:00⁩');
    expect([...$('.mw-menu').querySelectorAll('button')].map(b => [b.textContent, b.disabled])).toEqual([['New appointment', false], ['Find next free slot', false]]);
    cal.openMenu({ resourceId: 'R1', start: `${DAY}T13:00` });
    expect($('.mw-menu button').textContent).toBe('Add overbook');
    cal.openMenu({ resourceId: 'R1', start: `${DAY}T08:00` });          // full
    expect($('.mw-menu button').disabled).toBe(true);
  });
  it('host items: contextMenu.items(ctx, defaults) decides, hidden items and stray separators drop out', () => {
    const { cal, $ } = make({ contextMenu: { items: (ctx, defs) => [{ type: 'separator' }, { id: 'checkin', label: 'Check in', icon: 'check', run: () => {} }, { id: 'x', label: 'Hidden', hidden: true }, { type: 'separator' }, ...defs.filter(d => d.id === 'remove')] } });
    cal.openMenu({ eventId: 1 });
    expect([...$('.mw-menu').children].map(c => c.tagName + ':' + c.textContent)).toEqual(['DIV:Lina Haddad · 08:00', 'BUTTON:Check in', 'HR:', 'BUTTON:Delete appointmentDel']);
    cal.set({ contextMenu: { items: () => [] } });
    expect(cal.openMenu({ eventId: 1 })).toBe(false);
  });
  it('right-click opens the menu unless a contextMenu handler prevents it', () => {
    const { cal, $ } = make();
    const ev = new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: xOf(0), clientY: yOf('11:00') + 4 });
    $('.mw-col').dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect($('.mw-menu').className).toContain('open');
    cal.closePopups();
    cal.on('contextMenu', ctx => ctx.preventDefault());
    $('.mw-col').dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: xOf(0), clientY: yOf('11:00') + 4 }));
    expect($('.mw-menu').className).not.toContain('open');
  });
  it('menu_on_click: false → a click pins the card with quick actions; double-clicks ask to edit or create', async () => {
    const quick = vi.fn(), edit = vi.fn(), createReq = vi.fn();
    const { cal, $ } = make({ menu_on_click: false, quick_actions: ev => [{ id: 'checkin', label: 'Check in', icon: 'check', run: quick }, { id: 'no', label: 'No', hidden: true }] });
    cal.on('editRequest', edit); cal.on('createRequest', createReq);
    const qa = vi.fn();
    cal.on('quickAction', qa);
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4);
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('08:00') + 4);
    cal.flush();
    expect($('.mw-card').className).toContain('open');
    expect($('.mw-card').getAttribute('role')).toBe('dialog');
    expect(capEl(cal, 1).className).toContain('pinned');
    expect($('.mw-card .mw-card-name').textContent).toBe('Lina Haddad');
    expect($('.mw-card dl').textContent).toContain('111');
    $('.mw-card [data-qa="0"]').click();
    expect(qa).toHaveBeenCalledWith('checkin', cal.events.get(1));
    expect(quick).toHaveBeenCalled();
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4);          // again: unpins
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('08:00') + 4);
    cal.flush();
    expect($('.mw-card').className).not.toContain('open');
    capEl(cal, 1).dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, clientX: xOf(0), clientY: yOf('08:00') + 4 }));
    expect(edit).toHaveBeenCalledTimes(1);
    $('.mw-col').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, clientX: xOf(0), clientY: yOf('11:00') + 4 }));
    await tick();
    expect(createReq.mock.calls[0][0]).toMatchObject({ type: 'slot', start: `${DAY}T11:00`, end: `${DAY}T11:15` });
  });
  it('a slot click emits slotClick with what is under the pointer (getActionData)', () => {
    const { cal, $ } = make({ menu_on_click: false });
    const got = vi.fn();
    cal.on('slotClick', got);
    ptr($('.mw-col'), 'pointerdown', xOf(0), yOf('09:30') + 4);
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('09:30') + 4);
    expect(got.mock.calls[0][0]).toMatchObject({ type: 'slot', start: `${DAY}T09:30`, usage: { free: 2, perSlot: 2 }, timespan: { label: 'New patient' } });
    const ctx = cal.getActionData({ target: $('.mw-col'), clientY: yOf('10:00') + 4 });
    expect(ctx.usage.blocked).toBe(true);
    expect(cal.getActionData({ target: capEl(cal, 1) }).event.id).toBe(1);
    expect(cal.getActionData({ target: document.body })).toBeNull();
  });
});

// ---------- cards ----------
describe('hover and slot cards', () => {
  it('hovering an appointment shows its card after the delay; a template replaces the content', async () => {
    vi.useFakeTimers();
    const { cal, $ } = make({ templates: { hoverCard: (ev, h) => h`<b>${ev.title}</b> <i>${ev.data.ref}</i>` } });
    ptr(capEl(cal, 1), 'pointermove', xOf(0), yOf('08:00') + 4, { buttons: 0 });
    expect($('.mw-card').className).not.toContain('open');
    vi.advanceTimersByTime(450);
    expect($('.mw-card').className).toContain('open');
    expect($('.mw-card').innerHTML).toBe('<b>Lina Haddad</b> <i>111</i>');
    expect(capEl(cal, 1).getAttribute('aria-describedby')).toBe($('.mw-card').id);
    ptr($('.mw-grid'), 'pointerleave', 0, 0, { buttons: 0 });
    expect($('.mw-card').className).not.toContain('open');
  });
  it('resting on an empty slot shows how full it is, or the overbook rule outside the hours', () => {
    vi.useFakeTimers();
    const { cal, $ } = make();
    ptr($('.mw-col'), 'pointermove', xOf(0), yOf('11:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(700);
    expect($('.mw-slotcard').className).toContain('open');
    expect($('.mw-slotcard').textContent).toBe('New patient · ⁦11:00–11:15⁩2 of 2 places free');
    ptr($('.mw-col'), 'pointermove', xOf(0), yOf('13:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(700);
    expect($('.mw-slotcard').textContent).toContain('Outside clinic hours');
    expect($('.mw-slotcard').textContent).toContain('Overbooks used today: 0 of 1');
    cal.set({ ui: { slotCard: false } });
    ptr($('.mw-col'), 'pointermove', xOf(0), yOf('11:30') + 4, { buttons: 0 });
    vi.advanceTimersByTime(700);
    expect($('.mw-slotcard').className).not.toContain('open');
  });
});

// ---------- keyboard ----------
describe('keyboard', () => {
  it('the slot cursor moves on the clinic slot grid and reads the slot; Enter opens the menu', () => {
    const { cal, $ } = make();
    const cur = $('.mw-cursor');
    expect(cur.tabIndex).toBe(0);
    cur.focus();
    key(cur, 'Home');
    expect(cur.getAttribute('aria-label')).toBe('Monday, 14 December ⁦07:00–07:15⁩. Outside clinic hours: booking here is an overbook');
    for (let i = 0; i < 16; i++) key(cur, 'ArrowDown');                   // 07:00 + 16 × 15 min = 11:00
    expect(cur.getAttribute('aria-label')).toBe('Monday, 14 December ⁦11:00–11:15⁩. 2 of 2 places free');
    expect(parseFloat(cur.style.top)).toBe(yOf('11:00') - TOP);
    key(cur, 'ArrowUp');
    expect(cur.getAttribute('aria-label')).toContain('10:45');
    key(cur, 'Enter');
    expect($('.mw-menu').className).toContain('open');
    key(document.activeElement, 'Escape');
    expect(document.activeElement).toBe(cur);
  });
  it('Left/Right move between columns (mirrored in RTL); End goes to the last slot', () => {
    const { cal, $ } = make({ view: 'workweek' });
    const cur = $('.mw-cursor');
    cur.focus();
    key(cur, 'Home');
    key(cur, 'ArrowRight');
    expect(cur.getAttribute('aria-label')).toMatch(/^Monday/);
    cal.set({ locale: 'ar' }); cal.flush();
    const c2 = $('.mw-cursor');
    c2.focus(); key(c2, 'Home');
    // the cursor kept its column (Monday) across the language switch; in RTL, left is later
    key(c2, 'ArrowLeft');
    expect(c2.getAttribute('aria-label')).toMatch(/^الثلاثاء/);
    key(c2, 'ArrowRight');
    expect(c2.getAttribute('aria-label')).toMatch(/^الاثنين/);
    key(c2, 'End');
    expect(c2.getAttribute('aria-label')).toContain('16:45');
  });
  it('on an appointment: Up/Down go between appointments, Delete removes (beforeEventRemove first)', async () => {
    const { cal } = make();
    capEl(cal, 1).focus();
    key(capEl(cal, 1), 'ArrowDown');
    expect(document.activeElement.dataset.id).toBe('2');
    let ok = false;
    cal.on('beforeEventRemove', () => ok);
    key(document.activeElement, 'Delete');
    await tick();
    expect(cal.events.get(2)).toBeTruthy();
    ok = true;
    key(capEl(cal, 2), 'Delete');
    await tick(); await tick();
    expect(cal.events.get(2)).toBeNull();
    expect(cal.el.querySelector('.mw-sr').textContent).toBe('Omar Saleh removed');
  });
  it('global keys: T, D/W/F, M and PageUp/PageDown; none of them inside a form field', async () => {
    const { cal, $ } = make({ enable_multi_mode: true });
    key(cal.el, 'w'); await tick();
    expect(cal.view).toBe('week');
    key(cal.el, 'f'); await tick();
    expect(cal.view).toBe('workweek');
    key(cal.el, 'PageDown'); await tick();
    expect(cal.date).toBe('2026-12-21');
    key(cal.el, 't'); await tick();
    expect(cal.date).toBe(DAY);
    key(cal.el, 'm');
    expect(cal.mode).toBe('multi');
    key(cal.el, 'd'); await tick();                                       // the view is a single-mode choice
    expect(cal.view).toBe('workweek');
    const input = document.createElement('input');
    cal.el.appendChild(input);
    key(input, 'm');
    expect(cal.mode).toBe('multi');
  });
  it('focus on an appointment shows its card after the delay', () => {
    vi.useFakeTimers();
    const { cal, $ } = make();
    capEl(cal, 1).focus();
    vi.advanceTimersByTime(450);
    expect($('.mw-card').className).toContain('open');
    capEl(cal, 1).blur();
    expect($('.mw-card').className).not.toContain('open');
  });
});

// ---------- API ----------
describe('instance API', () => {
  it('nextFree() finds the earliest free slot from now on and puts the cursor there', () => {
    const { cal, $ } = make();
    const r = cal.nextFree();
    expect(r).toEqual({ resourceId: 'R1', start: `${DAY}T10:30`, end: `${DAY}T10:45` });   // 10:15 is blocked, now is 10:20
    expect($('.mw-flash')).not.toBeNull();
    expect(document.activeElement).toBe($('.mw-cursor'));
    expect($('.mw-sr').textContent).toBe('Next free slot: Monday, 14 December ⁦10:30⁩');
    cal.set({ now: () => `${DAY}T16:30` });
    expect(cal.nextFree()).toBeNull();
    expect($('.mw-sr').textContent).toBe('No free slot left on screen.');
  });
  it('focus(id) goes to the appointment, on another date too', async () => {
    const { cal } = make();
    cal.events.add({ id: 9, resourceId: 'R1', start: '2026-12-16T09:00', end: '2026-12-16T09:15', title: 'Later' });
    expect(await cal.focus(1)).toBe(true);
    expect(document.activeElement.dataset.id).toBe('1');
    expect(await cal.focus(9)).toBe(true);
    expect(cal.date).toBe('2026-12-16');
    expect(document.activeElement.dataset.id).toBe('9');
    expect(await cal.focus(404)).toBe(false);
  });
  it('scrollToTime and cancelGesture', async () => {
    const { cal, $ } = make();
    cal.scrollToTime('09:00');
    cal.scrollToTime(600);
    cal.scrollToTime('x');
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4, { release: false });
    cal.cancelGesture();
    cal.flush();
    expect($('.mw-ghost')).toBeNull();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
  });
  it('navigation drops gestures, drafts and popups drawn on the old columns', async () => {
    const { cal, $ } = make();
    cal.openMenu({ eventId: 1 });
    await cal.next(); cal.flush();
    expect($('.mw-menu').className).not.toContain('open');
    expect($('.mw-cursor').parentNode).toBe($('.mw-grid'));
  });
  it('destroy removes the popups and every document listener it added', () => {
    const add = vi.spyOn(document, 'addEventListener'), rem = vi.spyOn(document, 'removeEventListener');
    const { cal, host } = make();
    cal.destroy();
    expect(host.innerHTML).toBe('');
    const added = add.mock.calls.map(c => c[0] + String(c[2]));
    const removed = rem.mock.calls.map(c => c[0] + String(c[2]));
    expect(added.every(a => removed.includes(a))).toBe(true);
    add.mockRestore(); rem.mockRestore();
  });
});

// ---------- edge cases ----------
describe('edge cases', () => {
  it('touch: a swipe scrolls (no gesture); a long press without moving opens the menu', async () => {
    vi.useFakeTimers();
    const { cal, $ } = make();
    const grid = $('.mw-grid');
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4, { pointerType: 'touch' });
    ptr(grid, 'pointermove', xOf(0), yOf('08:00') + 40, { pointerType: 'touch' });   // a swipe
    vi.advanceTimersByTime(600);
    expect($('.mw-ghost')).toBeNull();
    ptr(grid, 'pointerup', xOf(0), yOf('08:00') + 40, { pointerType: 'touch' });
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4, { pointerType: 'touch' });
    vi.advanceTimersByTime(500);                                          // long press: a drag starts
    expect($('.mw-ghost')).not.toBeNull();
    const tm = new window.Event('touchmove', { bubbles: true, cancelable: true });
    grid.dispatchEvent(tm);
    expect(tm.defaultPrevented).toBe(true);                               // the page doesn't scroll under it
    ptr(grid, 'pointerup', xOf(0), yOf('08:00') + 4, { pointerType: 'touch' });
    expect($('.mw-ghost')).toBeNull();
    expect($('.mw-menu').className).toContain('open');
  });
  it('right button, stacks and pointercancel start nothing; a drag outside the columns hides the target', async () => {
    const { cal, $ } = make();
    const grid = $('.mw-grid');
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4, { button: 2 });
    ptr(grid, 'pointermove', xOf(0), yOf('09:00'));
    await frame();
    expect($('.mw-ghost')).toBeNull();
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, 5, yOf('09:00'), { release: false });
    expect($('.mw-target')).toBeNull();
    expect($('.mw-timepill').style.display).toBe('none');
    ptr(grid, 'pointercancel', 5, yOf('09:00'));
    expect($('.mw-ghost')).toBeNull();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
  });
  it('drag.move / drag.create off: presses stay clicks-only, nothing moves', async () => {
    const { cal, $ } = make({ drag: { move: false, create: false }, menu_on_click: false });
    const click = vi.fn();
    cal.on('eventClick', click);
    await gesture(cal, capEl(cal, 1), xOf(0), yOf('08:00') + 4, xOf(0), yOf('08:45') + 4);
    await gesture(cal, $('.mw-col'), xOf(0), yOf('11:00') + 6, xOf(0), yOf('11:15') + 10);
    expect(cal.events.get(1).start).toBe(`${DAY}T08:00`);
    expect($('.mw-stretch')).toBeNull();
    expect(click).not.toHaveBeenCalled();
  });
  it('resize refuses locked appointments and what can() forbids', async () => {
    const { cal, $ } = make({ drag: { resize: true }, can: a => a !== 'resize' });
    const refused = vi.fn();
    cal.on('refused', refused);
    ptr(capEl(cal, 1).querySelector('.mw-ev-resize'), 'pointerdown', xOf(0), yOf('08:15') - 2);
    ptr($('.mw-grid'), 'pointerup', xOf(0), yOf('08:15') - 2);
    expect(refused.mock.calls[0][0]).toMatchObject({ action: 'resize', reason: 'notAllowed' });
    cal.set({ readonly: true }); cal.flush();
    const { cal: c2 } = make({ drag: { resize: true } });
    c2.resources.update('R1', { readOnly: true }); c2.flush();
    const r2 = vi.fn(); c2.on('refused', r2);
    c2.openMenu({ eventId: 1 });
    expect([...c2.el.querySelectorAll('.mw-menu button')].map(b => b.textContent)).toEqual([]);   // nothing to offer
  });
  it('menu keys: Home/End, Space runs, Tab closes; a press outside closes it; disabled items are skipped', () => {
    const { cal, $ } = make({ contextMenu: { items: () => [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }, { id: 'c', label: 'C', danger: true }] } });
    const pick = vi.fn();
    cal.on('menuClick', pick);
    cal.openMenu({ eventId: 1 });
    key(document.activeElement, 'End');
    expect(document.activeElement.textContent).toBe('C');
    key(document.activeElement, 'Home');
    expect(document.activeElement.textContent).toBe('A');
    key(document.activeElement, 'ArrowUp');
    expect(document.activeElement.textContent).toBe('C');
    key(document.activeElement, ' ');
    expect(pick).toHaveBeenCalledWith('c', expect.anything());
    cal.openMenu({ eventId: 1 });
    key(document.activeElement, 'Tab');
    expect($('.mw-menu').className).not.toContain('open');
    cal.openMenu({ eventId: 1 });
    key(document.activeElement, 'x');                                     // other keys do nothing
    document.body.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
    expect($('.mw-menu').className).not.toContain('open');
  });
  it('a contextMenu.items that throws falls back to the defaults and warns', () => {
    const { cal, $ } = make({ contextMenu: { items: () => { throw new Error('boom'); } } });
    const warn = vi.fn();
    cal.on('warning', warn);
    cal.openMenu({ resourceId: 'R1', start: `${DAY}T11:00` });
    expect($('.mw-menu').textContent).toContain('Find next free slot');
    expect(warn.mock.calls[0][0].code).toBe('E_HANDLER');
    expect(cal.openMenu({ eventId: 404 })).toBe(false);
    expect(cal.openMenu({ resourceId: 'R9', start: `${DAY}T11:00` })).toBe(false);
  });
  it('keyboard on an appointment: menu keys, Left/Right to the cursor, Escape order', async () => {
    const { cal, $ } = make({ view: 'workweek', menu_on_click: false });
    const el = capEl(cal, 1);
    el.focus();
    key(el, 'F10', { shiftKey: true });
    expect($('.mw-menu').className).toContain('open');
    key(document.activeElement, 'Escape');
    key(el, 'Enter');                                                     // menu_on_click off: pins the card
    expect($('.mw-card').className).toContain('open');
    key(el, 'Enter');
    expect($('.mw-card').className).not.toContain('open');
    key(el, ' ');
    key(el, 'Escape');                                                    // closes the pinned card
    expect($('.mw-card').className).not.toContain('open');
    key(el, 'ArrowRight');
    expect(document.activeElement).toBe($('.mw-cursor'));
    expect($('.mw-cursor').getAttribute('aria-label')).toMatch(/^Tuesday, 15 December ⁦08:00/);
    key($('.mw-cursor'), 'ContextMenu');
    expect($('.mw-menu').className).toContain('open');
    key(document.activeElement, 'Escape');
    key($('.mw-cursor'), 'Enter');                                        // menu_on_click off: asks to create
    key(cal.el, 'Escape');                                                // nothing open: nothing to do
  });
  it('the slot card: no hours, blocked time, and the clinic name in multi mode', async () => {
    const { cal, $ } = make({ enable_multi_mode: true });
    await cal.setDate('2026-12-15'); cal.flush();
    vi.useFakeTimers();
    ptr($('.mw-col'), 'pointermove', xOf(0), yOf('11:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(700);
    expect($('.mw-slotcard').textContent).toBe('No clinic hours');
    vi.useRealTimers();
    await cal.setDate(DAY); cal.flush();
    vi.useFakeTimers();
    cal.resources.select(['R1', 'R2']); cal.setMode('multi'); cal.flush();
    ptr(cal.el.querySelector('.mw-col'), 'pointermove', xOf(0), yOf('10:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(700);
    expect($('.mw-slotcard').textContent).toBe('Dermatology⁦10:00–10:15⁩That time is blocked.');
    ptr($('.mw-col .mw-ev'), 'pointermove', xOf(0), yOf('08:00') + 4, { buttons: 0 });
    expect($('.mw-slotcard').className).not.toContain('open');
  });
  it('a hover-card template returning nothing shows no card; ui.hoverCard false switches it off', () => {
    vi.useFakeTimers();
    const { cal, $ } = make({ templates: { hoverCard: () => '' } });
    ptr(capEl(cal, 1), 'pointermove', xOf(0), yOf('08:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(450);
    expect($('.mw-card').className).not.toContain('open');
    cal.set({ templates: null, ui: { hoverCard: false } });
    ptr(capEl(cal, 2), 'pointermove', xOf(0), yOf('08:00') + 4, { buttons: 0 });
    vi.advanceTimersByTime(450);
    expect($('.mw-card').className).not.toContain('open');
  });
  it('the default card names the clinic in multi mode', () => {
    const { cal, $ } = make({ enable_multi_mode: true });
    cal.resources.select(['R1', 'R2']); cal.setMode('multi'); cal.flush();
    cal.set({ menu_on_click: false });
    ptr(capEl(cal, 5), 'pointerdown', xOf(1), yOf('09:00') + 4);
    ptr($('.mw-grid'), 'pointerup', xOf(1), yOf('09:00') + 4);
    expect($('.mw-card dl').textContent).toContain('Cardiology');
    expect($('.mw-card').getAttribute('aria-label')).toBe('Details of Sami Odeh');
  });
});

describe('placement and language packs', () => {
  it('place(): beside, flipped at the window edge, at a point and below, mirrored in RTL', async () => {
    const { place } = await import('../../src/ui/popup.js');
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.getBoundingClientRect = () => box(0, 0, 100, 50);
    const W = window.innerWidth;
    place(el, { left: 100, right: 200, top: 300, bottom: 320 }, 'side', false);
    expect([el.style.left, el.style.top]).toEqual(['210px', '300px']);
    place(el, { left: W - 150, right: W - 50, top: 300, bottom: 320 }, 'side', false);
    expect(el.style.left).toBe(W - 150 - 110 + 'px');
    place(el, { left: 300, right: 400, top: 300, bottom: 320 }, 'side', true);
    expect(el.style.left).toBe('190px');
    // a box as wide as the window (one wide column): below it, or above it near the bottom; never over it
    place(el, { left: 20, right: W, top: 300, bottom: 320 }, 'side', false);
    expect([el.style.left, el.style.top]).toEqual(['20px', '326px']);
    const H = window.innerHeight;
    place(el, { left: 20, right: W, top: H - 40, bottom: H - 20 }, 'side', false);
    expect(el.style.top).toBe(H - 40 - 50 - 6 + 'px');
    place(el, { left: 300, right: 300, top: 50, bottom: 50 }, 'point', true);
    expect(el.style.left).toBe('200px');
    place(el, { left: 300, right: 400, top: 50, bottom: 70 }, 'below', true);
    expect([el.style.left, el.style.top]).toEqual(['300px', '76px']);
    place(el, { left: -500, right: -400, top: 99999, bottom: 99999 }, 'below', false);
    expect(el.style.left).toBe('8px');
  });
  it('every gesture string exists in English and Arabic and formats its arguments', async () => {
    const { pack, register } = await import('../../src/i18n/index.js');
    for (const code of ['en', 'ar']) {
      const L = pack(code);
      for (const k of ['slots', 'span', 'stretchTip', 'stretchOb', 'moveTip', 'moved', 'movedTo', 'resized', 'removed', 'free', 'obLeft', 'nextFree', 'cursor', 'cardOf']) {
        expect(typeof L[k]).toBe('function');
        expect(L[k]('1', '2', '3')).toMatch(/\S/);
      }
      expect(L.slots('5')).toMatch(/5/);
      expect(L.echo.at('09:00')).toContain('09:00');
      expect(L.menu.slotAt('x')).toContain('x');
      for (const r of ['past', 'blocked', 'full', 'overbookNotAllowed', 'overbookLimit', 'locked', 'referral', 'fixed', 'readonly', 'notAllowed', 'noHours', 'resizeOutside', 'vetoed', 'failed']) expect(L.reasons[r]).toMatch(/\S/);
      for (const f of ['min', 'patients', 'booked', 'count', 'ob', 'slotLen']) expect(L[f]('1', '2')).toMatch(/\S/);
    }
    register('en', { reasons: { full: 'No room.' } });
    expect(pack('en').reasons.full).toBe('No room.');
    expect(pack('en').reasons.blocked).toBe('That time is blocked.');      // the other reasons stay
    register('en', { reasons: { full: 'That slot is full. Pick a slot with a free place.' } });
  });
});

describe('focus across rebuilds', () => {
  it('keyboard focus stays in the grid when a key rebuilds the view, and is not pulled back after leaving', async () => {
    const { cal, $ } = make({ view: 'workweek' });
    const cur = $('.mw-cursor');
    cur.focus(); key(cur, 'Home');
    key(cur, 'd'); await tick(); cal.flush(); await tick();
    expect(cal.view).toBe('day');
    expect(document.activeElement).toBe($('.mw-cursor'));
    key(document.activeElement, 'PageDown'); await tick(); cal.flush(); await tick();
    expect(cal.date).toBe('2026-12-15');
    expect(document.activeElement).toBe($('.mw-cursor'));
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    await cal.next(); cal.flush(); await tick();
    expect(document.activeElement).toBe(outside);
  });
});

// ---------- frames that stall (headless WebKit stops animation frames during a drag) ----------
describe('when animation frames stall', () => {
  /** @type {any} */ let saved;
  const wait = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));
  const stall = () => {
    saved = { raf: window.requestAnimationFrame, caf: window.cancelAnimationFrame };
    let n = 0;
    window.requestAnimationFrame = /** @type {any} */ (() => ++n);   // never calls back
    window.cancelAnimationFrame = /** @type {any} */ (() => {});
  };
  afterEach(() => { if (saved) { window.requestAnimationFrame = saved.raf; window.cancelAnimationFrame = saved.caf; saved = null; } });

  it('requestFrame runs once: at the frame, or by the timer when no frame comes; cancel drops it', async () => {
    const { requestFrame, FRAME_FALLBACK_MS } = await import('../../src/render/dom.js');
    const a = vi.fn();
    requestFrame(a);
    await wait(FRAME_FALLBACK_MS + 30);
    expect(a).toHaveBeenCalledTimes(1);                                 // the frame or the timer, never both
    stall();
    const b = vi.fn(), c = vi.fn();
    requestFrame(b);
    const cancel = requestFrame(c); cancel();
    await wait(FRAME_FALLBACK_MS + 30);
    expect(b).toHaveBeenCalledTimes(1);                                 // the timer ran it
    expect(c).not.toHaveBeenCalled();
  });

  it('a drag still follows the pointer', async () => {
    stall();
    const { cal, $ } = make();
    const grid = $('.mw-grid');
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4);
    ptr(grid, 'pointermove', xOf(0), yOf('08:00') + 12);
    await wait(60);
    ptr(grid, 'pointermove', xOf(0), yOf('08:45') + 4);
    await wait(60);
    expect($('.mw-timepill').textContent).toBe('08:00 → 08:45');
    ptr(grid, 'pointerup', xOf(0), yOf('08:45') + 4);
    await tick(); await tick();
    expect(cal.events.get(1).start).toBe(`${DAY}T08:45`);
  });

  it('the grid still scrolls by itself near its bottom edge', async () => {
    stall();
    const P = window.HTMLElement.prototype, inner = P.getBoundingClientRect;
    P.getBoundingClientRect = function () { return this.classList.contains('mw-body') ? box(0, TOP, 1200, 300) : inner.call(this); };
    try {
      const { cal, $ } = make();
      const grid = $('.mw-grid'), body = $('.mw-body');
      ptr(capEl(cal, 2), 'pointerdown', xOf(0), yOf('08:00') + 4);
      ptr(grid, 'pointermove', xOf(0), yOf('08:00') + 12);
      ptr(grid, 'pointermove', xOf(0), TOP + 300 - 10);                  // inside the bottom edge band
      await wait(200);
      expect(body.scrollTop).toBeGreaterThan(24);                        // more than two steps
      key(grid, 'Escape');
      ptr(grid, 'pointerup', xOf(0), TOP + 300 - 10);
    } finally { P.getBoundingClientRect = inner; }
  });

  it('a release right after the last move drops at that move, not at the previous frame', async () => {
    stall();
    const { cal, $ } = make();
    const grid = $('.mw-grid');
    ptr(capEl(cal, 1), 'pointerdown', xOf(0), yOf('08:00') + 4);
    ptr(grid, 'pointermove', xOf(0), yOf('08:00') + 12);
    await wait(60);
    ptr(grid, 'pointermove', xOf(0), yOf('09:00') + 4);
    ptr(grid, 'pointerup', xOf(0), yOf('09:00') + 4);                  // no frame in between
    await tick(); await tick();
    expect(cal.events.get(1).start).toBe(`${DAY}T09:00`);
  });

  it('a late scroll event for an earlier jump leaves a menu open; a real scroll closes it', () => {
    const { cal, $ } = make();
    const body = $('.mw-body');
    body.scrollTop = 120;                                                // a jump whose scroll event comes later
    cal.openMenu({ eventId: 1 });
    expect($('.mw-menu.open')).not.toBeNull();
    body.dispatchEvent(new window.Event('scroll'));                     // delivered after the menu opened
    expect($('.mw-menu.open')).not.toBeNull();
    body.scrollTop = 200;                                                // the user scrolls
    body.dispatchEvent(new window.Event('scroll'));
    expect($('.mw-menu.open')).toBeNull();
  });

  it('a change still redraws without flush()', async () => {
    stall();
    const { cal } = make();
    await cal.events.add({ id: 9, resourceId: 'R1', start: `${DAY}T11:00`, end: `${DAY}T11:15`, title: 'Nour Saleh' });
    await wait(60);
    expect(capEl(cal, 9)).not.toBeNull();
  });
});
