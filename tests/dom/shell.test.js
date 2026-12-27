// @vitest-environment happy-dom
/**
 * Phase 4: the shell around the grid (toolbar, strip, mini calendar, toasts, drawer, clinic
 * panel) wired to the engine. happy-dom does no layout; positions are not checked here
 * (tests/e2e/shell.spec.js covers real browsers, axe and screenshots).
 * @author Alaaldeen Hammad
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { create } from '../../src/create.js';
import { tick } from '../../fixtures/fake-provider.js';

const DAY = '2026-12-14';               // a Monday
const NOW = () => `${DAY}T10:20`;
const RES = [
  { id: 1, name: 'Dermatology', slotMinutes: 15, groups: ['g'] },
  { id: 2, name: 'Cardiology', slotMinutes: 30, groups: ['g'] },
  { id: 3, name: 'Neurology', slotMinutes: 20, groups: ['g'] }
];
const spans = [{ resourceId: 1, start: `${DAY}T08:00`, end: `${DAY}T12:00` }, { resourceId: 2, start: `${DAY}T08:00`, end: `${DAY}T12:00` }];

/** @type {any[]} */
let live = [];
function make(o = {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const cal = create(host, { resources: { groups: [{ id: 'g', name: 'Clinics' }], items: RES }, events: [], timespans: spans, date: DAY, view: 'day', now: NOW,
    first_hour: 7, last_hour: 17, enable_multi_mode: true, ...o });
  cal.flush();
  live.push(cal);
  return { cal, $: (/** @type {string} */ s) => cal.el.querySelector(s), $$: (/** @type {string} */ s) => [...cal.el.querySelectorAll(s)] };
}
afterEach(() => { live.forEach(c => c.destroy()); live = []; document.body.innerHTML = ''; localStorage.clear(); vi.useRealTimers(); });
const settle = async () => { await tick(); await tick(); };
const key = (/** @type {Element} */ el, /** @type {string} */ k, o = {}) => el.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));

describe('layout', () => {
  it('builds .mw-main > toolbar, strip, view; the grid draws into .mw-view', () => {
    const { cal, $ } = make();
    expect([...cal.el.children].map(c => c.className)).toContain('mw-main');
    expect([...$('.mw-main').children].map(c => c.className).slice(0, 3)).toEqual(['mw-toolbar', 'mw-strip', 'mw-view']);
    expect($('.mw-view > .mw-body')).not.toBeNull();
    expect($('.mw-panel')).toBeNull();   // picker is off by default
  });
  it('toolbar: false removes toolbar and strip, and true brings them back', async () => {
    const { cal, $ } = make({ toolbar: false });
    expect($('.mw-toolbar')).toBeNull();
    cal.set({ toolbar: true }); await settle();
    expect($('.mw-toolbar [data-act="next"]')).not.toBeNull();
    cal.set({ toolbar: false }); await settle();
    expect($('.mw-toolbar')).toBeNull();
    expect($('.mw-strip')).toBeNull();
  });
  it('destroy removes everything and leaves no listeners behind', () => {
    const { cal } = make({ picker: true });
    const el = cal.el;
    cal.destroy();
    expect(el.isConnected).toBe(false);
    expect(() => key(document.body, '/')).not.toThrow();
  });
});

describe('toolbar', () => {
  it('prev / today / next move the date; the title follows', async () => {
    const { cal, $ } = make();
    expect($('.mw-title b').textContent).toContain('14');
    $('[data-act="next"]').click(); await settle();
    expect(cal.date).toBe('2026-12-15');
    await settle();
    expect($('.mw-title b').textContent).toContain('15');
    $('[data-act="today"]').click(); await settle();
    expect(cal.date).toBe(DAY);
  });
  it('view buttons switch the view and show the pressed one', async () => {
    const { cal, $ } = make();
    $('[data-view="week"]').click(); await settle();
    expect(cal.view).toBe('week');
    await settle();
    expect($('[data-view="week"]').getAttribute('aria-pressed')).toBe('true');
    expect($('[data-view="day"]').getAttribute('aria-pressed')).toBe('false');
  });
  it('mode radios switch modes, also with the arrow keys; view buttons hide in multi mode', async () => {
    const { cal, $ } = make();
    $('[data-mode="multi"]').click(); await settle();
    expect(cal.mode).toBe('multi');
    await settle();
    expect($('[data-mode="multi"]').getAttribute('aria-checked')).toBe('true');
    expect($('.mw-seg')).toBeNull();
    key($('[data-mode="multi"]'), 'ArrowLeft'); await settle();
    expect(cal.mode).toBe('single');
  });
  it('no mode switch without enable_multi_mode; legend items come from the option', async () => {
    const { $, $$ } = make({ enable_multi_mode: false, legend: [{ label: 'New patient', color: '#2E86AB' }, { label: 'Follow-up', color: { r: 110, g: 160, b: 64 } }] });
    expect($('.mw-mode')).toBeNull();
    expect($$('.mw-legend').map(x => x.textContent)).toEqual(['New patient', 'Follow-up']);
    expect($$('.mw-legend')[1].getAttribute('style')).toContain('rgb(110 160 64)');
  });
  it('multi mode: the tray lists the clinics on screen; a chip removes its clinic, the home clinic stays', async () => {
    const { cal, $, $$ } = make();
    cal.setMode('multi'); cal.resources.select([1, 2, 3]); await settle(); await settle();
    expect($$('.mw-tchip.on').length).toBe(3);
    expect($('.mw-tchip.home')).not.toBeNull();
    const chip = $('[data-mw-remove="2"]');
    expect(chip.textContent).toContain('Cardiology');            // the name starts with the visible text
    chip.click(); await settle();
    expect(cal.resources.selection()).toEqual([1, 3]);
  });
  it('multi mode: a clinic header "open alone" goes to single mode on that clinic', async () => {
    const { cal, $ } = make();
    cal.setMode('multi'); cal.resources.select([1, 2]); await settle(); cal.flush();
    $('[data-mw-open="2"]').click(); await settle();
    expect(cal.mode).toBe('single');
    expect(cal.resources.active).toBe(2);
  });
});

describe('mini calendar', () => {
  it('the title opens it; a day click sets the date and closes it', async () => {
    const { cal, $ } = make();
    $('[data-act="title"]').click();
    const mc = $('.mw-minical');
    expect(mc.classList.contains('open')).toBe(true);
    expect($('[data-act="title"]').getAttribute('aria-expanded')).toBe('true');
    mc.querySelector('[data-day="2026-12-22"]').click(); await settle();
    expect(cal.date).toBe('2026-12-22');
    expect(mc.classList.contains('open')).toBe(false);
  });
  it('keyboard: arrows move the focused day, Enter picks, Escape closes and returns focus', async () => {
    const { cal, $ } = make();
    const title = $('[data-act="title"]');
    title.focus(); title.click();
    const mc = $('.mw-minical');
    expect(document.activeElement?.getAttribute('data-day')).toBe(DAY);
    key(document.activeElement, 'ArrowRight');
    expect(document.activeElement?.getAttribute('data-day')).toBe('2026-12-15');
    key(document.activeElement, 'ArrowDown');
    expect(document.activeElement?.getAttribute('data-day')).toBe('2026-12-22');
    key(document.activeElement, 'Escape');
    expect(mc.classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe($('[data-act="title"]'));
    expect(cal.date).toBe(DAY);
  });
  it('marks today and the days in view', () => {
    const { $ } = make();
    $('[data-act="title"]').click();
    expect($(`.mw-mc-day[data-day="${DAY}"]`).getAttribute('aria-current')).toBe('date');
    expect($(`.mw-mc-day[data-day="${DAY}"]`).classList.contains('inview')).toBe(true);
  });
});

describe('mini calendar: paging', () => {
  it('Home/End go to the week edges; PageUp/PageDown move a month (Shift: a year); the arrows page months', () => {
    const { $ } = make({ hijri: 'secondary' });
    $('[data-act="title"]').click();
    const at = () => document.activeElement?.getAttribute('data-day');
    const k = (/** @type {string} */ x, o = {}) => key(/** @type {Element} */ (document.activeElement), x, o);
    k('Home'); expect(at()).toBe('2026-12-13');
    k('End'); expect(at()).toBe('2026-12-19');
    k('PageDown'); expect(at()).toBe('2027-01-19');
    k('PageUp', { shiftKey: true }); expect(at()).toBe('2026-01-19');
    k('PageDown', { shiftKey: true }); expect(at()).toBe('2027-01-19');
    k('ArrowLeft'); k('ArrowUp'); expect(at()).toBe('2027-01-11');
    const title = $('.mw-minical .mw-mc-head b').textContent;
    $('.mw-minical [data-mc="-1"]').click();
    expect($('.mw-minical .mw-mc-head b').textContent).not.toBe(title);
    $('.mw-minical [data-mc="1"]').click();
    expect($('.mw-minical .mw-mc-head b').textContent).toBe(title);
    expect($('.mw-minical .mw-mc-day .h')).not.toBeNull();   // Hijri day numbers under the dates
  });
  it('a press outside closes it; Enter picks; cal.openDatePicker opens it from code', async () => {
    const { cal, $ } = make();
    expect(cal.openDatePicker()).toBe(true);
    document.body.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
    expect($('.mw-minical').classList.contains('open')).toBe(false);
    cal.openDatePicker();
    key(/** @type {Element} */ (document.activeElement), 'ArrowRight');
    key(/** @type {Element} */ (document.activeElement), 'Enter'); await settle();
    expect(cal.date).toBe('2026-12-15');
    cal.set({ toolbar: false }); await settle();
    expect(cal.openDatePicker()).toBe(false);
  });
});

describe('toasts', () => {
  it('a refused action shows a toast with the reason', async () => {
    const { cal, $$ } = make();
    cal.emit('refused', { action: 'create', reason: 'readonly', message: 'This calendar is read-only' });
    expect($$('.mw-toast.bad .mw-toast-text').map(x => x.textContent)).toEqual(['This calendar is read-only']);
  });
  it('cal.toast shows a message, keeps at most three, and the X dismisses', () => {
    const { cal, $, $$ } = make();
    for (const t of ['a', 'b', 'c', 'd']) cal.toast(t, { timeout: 0 });
    expect($$('.mw-toast').map(x => x.querySelector('.mw-toast-text').textContent)).toEqual(['b', 'c', 'd']);
    $('.mw-toast .mw-toast-x').click();
    expect($$('.mw-toast').length).toBe(2);
  });
  it('closes after the timeout; an action runs and closes it', () => {
    vi.useFakeTimers();
    const { cal, $$ } = make();
    cal.toast('gone', { timeout: 1000 });
    const run = vi.fn();
    cal.toast('undo me', { timeout: 0, action: { label: 'Undo', run } });
    vi.advanceTimersByTime(1100);
    expect($$('.mw-toast').length).toBe(1);
    /** @type {HTMLElement} */ ($$('.mw-toast-act')[0]).click();
    expect(run).toHaveBeenCalledOnce();
    expect($$('.mw-toast').length).toBe(0);
  });
  it('a failed save shows a toast unless the host calls preventDefault()', async () => {
    const provider = { events: async () => [], save: async () => { throw new Error('down'); } };
    const { cal, $$ } = make({ events: undefined, provider });
    await settle();
    await cal.events.add({ resourceId: 1, start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'A' }).catch(() => {});
    await settle();
    expect($$('.mw-toast.bad').length).toBe(1);
    cal.on('commitError', (/** @type {any} */ e) => e.preventDefault());
    await cal.events.add({ resourceId: 1, start: `${DAY}T09:15`, end: `${DAY}T09:30`, title: 'B' }).catch(() => {});
    await settle();
    expect($$('.mw-toast.bad').length).toBe(1);
  });
  it('toasts: false keeps the default messages off', async () => {
    const provider = { events: async () => [], save: async () => { throw new Error('down'); } };
    const { cal, $$ } = make({ events: undefined, provider, toasts: false });
    await settle();
    await cal.events.add({ resourceId: 1, start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'A' }).catch(() => {});
    await settle();
    expect($$('.mw-toast').length).toBe(0);
  });
});

describe('data failures (Phase 5)', () => {
  /** a provider that fails until `ok` is set; loading options keep the tests fast */
  function flaky() {
    const st = { ok: false, calls: 0 };
    const provider = { events: async () => { st.calls++; if (!st.ok) throw new Error('HTTP 503'); return []; } };
    return { st, provider, opts: { events: undefined, timespans: undefined, provider, loading: { retry: 0, timeout: 0 } } };
  }
  it('a failed load shows one sticky message with Retry and hatches the column', async () => {
    const f = flaky();
    const { cal, $, $$ } = make(f.opts);
    await settle(); cal.flush();
    expect($$('.mw-toast.bad').length).toBe(1);
    expect($('.mw-toast-text').textContent).toBe('Appointments for 1 column couldn’t be loaded.');
    expect($('.mw-col').classList.contains('failed')).toBe(true);
    expect($('.mw-head .chip.failed').textContent).toBe('Not loaded');  // not "No clinic hours": nothing was seen
    expect(cal.dayState(1, DAY)).toBe('failed');
    expect(cal.failures()).toHaveLength(1);
    f.st.ok = true;
    /** @type {HTMLElement} */ ($('.mw-toast-act')).click();          // Retry
    await settle(); cal.flush();
    expect(f.st.calls).toBe(2);
    expect($$('.mw-toast').length).toBe(0);
    expect($('.mw-col').classList.contains('failed')).toBe(false);
    expect($('.mw-head .chip.failed')).toBeNull();
    expect($('.mw-head .chip.off').textContent).toBe('No clinic hours');   // now known: the provider gave no hours
    expect(cal.dayState(1, DAY)).toBe('loaded');
  });
  it('the message closes itself when the days load another way (online)', async () => {
    const f = flaky();
    const { cal, $$ } = make(f.opts);
    await settle();
    expect($$('.mw-toast.bad').length).toBe(1);
    f.st.ok = true;
    window.dispatchEvent(new window.Event('online'));                   // the network came back
    await settle();
    expect(f.st.calls).toBe(2);
    expect($$('.mw-toast').length).toBe(0);
    expect(cal.failures()).toEqual([]);
  });
  it('online does nothing when nothing failed', async () => {
    const f = flaky(); f.st.ok = true;
    make(f.opts);
    await settle();
    window.dispatchEvent(new window.Event('online'));
    await settle();
    expect(f.st.calls).toBe(1);
  });
  it('nothing can be booked on a failed or still-loading day; the refusal says why', async () => {
    const f = flaky();
    const { cal } = make(f.opts);
    expect(cal.check(1, `${DAY}T09:00`, `${DAY}T09:15`)).toMatchObject({ ok: false, reason: 'notLoaded' });
    await settle();
    expect(cal.check(1, `${DAY}T09:00`, `${DAY}T09:15`)).toMatchObject({ ok: false, reason: 'loadFailed' });
    expect(cal.findFree(1, `${DAY}T09:00`, 15)).toBeNull();
  });
  it('loadError.preventDefault() keeps the default message off; the column is still marked', async () => {
    const f = flaky();
    const { cal, $$ } = make({ ...f.opts, date: '2026-12-21' });
    cal.on('loadError', (/** @type {any} */ e) => e.preventDefault());
    await settle(); cal.flush();
    // the first load (in create) fired before the listener existed; navigate for a load it sees
    $$('.mw-toast').forEach(t => /** @type {HTMLElement} */ (t.querySelector('.mw-toast-x')).click());
    await cal.setDate('2026-12-22'); await settle(); cal.flush();
    expect($$('.mw-toast').length).toBe(0);
    expect(cal.el.querySelector('.mw-col.failed')).not.toBeNull();
  });
  it('a failed save shows the host message for the clerk (userMessage), never the technical one', async () => {
    const provider = { events: async () => [], save: async () => { throw Object.assign(new Error('server refused: -5'), { userMessage: 'Slot is full.' }); } };
    const { cal, $ } = make({ events: undefined, provider });
    await settle();
    await cal.events.add({ resourceId: 1, start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'A' }).catch(() => {});
    await settle();
    expect($('.mw-toast.bad .mw-toast-text').textContent).toBe('Slot is full. The change was put back.');
  });
  it('the loading option is checked', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = make({ loading: { retry: 9 } }).cal;                    // invalid: warned, default kept
    expect(bad.get('loading')).toEqual({ timeout: 30000, retry: 1, retryDelay: 1000 });
    warn.mockRestore();
    const { cal } = make({ loading: { timeout: 5000 } });
    expect(cal.get('loading')).toEqual({ timeout: 5000, retry: 1, retryDelay: 1000 });
    cal.set({ loading: { retry: 0 } });
    expect(cal.get('loading').retry).toBe(0);
  });
});

describe('drawer', () => {
  it('opens with focus on the first field, traps Tab, Escape closes and returns focus', () => {
    const { cal, $ } = make();
    const opener = $('[data-act="next"]');
    opener.focus();
    const onClose = vi.fn();
    const h = cal.drawer.open({ title: 'Book', content: (/** @type {HTMLElement} */ b) => { b.innerHTML = '<input id="a"><input id="b">'; },
      actions: [{ id: 'save', label: 'Save', primary: true, run: (/** @type {any} */ x) => x.close('saved') }], onClose });
    const d = $('.mw-drawer');
    expect(d.hidden).toBe(false);
    expect(d.getAttribute('role')).toBe('dialog');
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(d.getAttribute('aria-labelledby'))?.textContent).toBe('Book');
    expect(cal.el.classList.contains('has-drawer')).toBe(true);
    expect(document.activeElement?.id).toBe('a');
    const save = d.querySelector('[data-id="save"]');
    save.focus();
    key(save, 'Tab');
    expect(document.activeElement?.classList.contains('mw-drawer-x')).toBe(true);   // wrapped to the first
    key(document.activeElement, 'Escape');
    expect(onClose).toHaveBeenCalledWith('escape');
    expect(h.isOpen).toBe(false);
    expect(d.hidden).toBe(true);
    expect(document.activeElement).toBe($('[data-act="next"]'));
  });
  it('presentation: drawer by default; modal when asked, or for a creation form in modal mode', () => {
    const { cal, $ } = make();
    const d = $('.mw-drawer');
    expect(cal.get('appointment_creation_mode')).toBe('drawer');
    let h = cal.drawer.open({ title: 'A', purpose: 'create' });
    expect(h.presentation).toBe('drawer');
    expect(d.classList.contains('mw-modal')).toBe(false);
    h = cal.drawer.open({ title: 'B', presentation: 'modal' });
    expect(h.presentation).toBe('modal');
    expect(d.classList.contains('mw-modal')).toBe(true);
    expect($('.mw-scrim').classList.contains('modal')).toBe(true);
    cal.set({ appointment_creation_mode: 'modal' });
    expect(cal.drawer.open({ title: 'C' }).presentation).toBe('drawer');             // not a creation form
    expect(cal.drawer.open({ title: 'D', purpose: 'create' }).presentation).toBe('modal');
    expect(cal.drawer.open({ title: 'E', purpose: 'create', presentation: 'drawer' }).presentation).toBe('drawer');
    cal.set({ appointment_creation_mode: 'sideways' });                              // invalid: kept
    expect(cal.get('appointment_creation_mode')).toBe('modal');
    cal.drawer.close();
    expect(d.hidden).toBe(true);
    expect(d.classList.contains('mw-modal')).toBe(false);
  });
  it('unsaved changes: close, Esc, scrim and cancel ask first; keep editing or discard', () => {
    const { cal, $ } = make();
    const onClose = vi.fn();
    const h = cal.drawer.open({ title: 'Book', content: (/** @type {HTMLElement} */ b) => { b.innerHTML = '<input id="n">'; },
      actions: [{ id: 'cancel', label: 'Cancel', run: (/** @type {any} */ x) => x.close('cancel') }, { id: 'save', label: 'Save', run: (/** @type {any} */ x) => x.close('saved') }], onClose });
    const d = $('.mw-drawer');
    key(d, 'Escape');                                                               // nothing typed: closes
    expect(onClose).toHaveBeenCalledWith('escape');
    const h2 = cal.drawer.open({ title: 'Book', content: (/** @type {HTMLElement} */ b) => { b.innerHTML = '<input id="n">'; },
      actions: [{ id: 'cancel', label: 'Cancel', run: (/** @type {any} */ x) => x.close('cancel') }, { id: 'save', label: 'Save', run: (/** @type {any} */ x) => x.close('saved') }], onClose });
    const input = /** @type {HTMLInputElement} */ ($('#n'));
    input.value = 'x'; input.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(h2.isDirty).toBe(true);
    key(input, 'Escape');
    expect(h2.isOpen).toBe(true);
    expect($('.mw-discard')).not.toBeNull();
    expect(document.activeElement?.getAttribute('data-ask')).toBe('keep');
    key(document.activeElement, 'Escape');                                         // Esc again: back to the form
    expect($('.mw-discard')).toBeNull();
    expect(document.activeElement?.id).toBe('n');
    $('.mw-drawer [data-id="cancel"]').click();
    expect(h2.isOpen).toBe(true);
    $('.mw-discard [data-ask="discard"]').click();
    expect(h2.isOpen).toBe(false);
    expect(onClose).toHaveBeenLastCalledWith('cancel');
    // saving never asks; confirmDiscard: false turns the guard off; setDirty(false) after a save
    const h3 = cal.drawer.open({ title: 'B', content: (/** @type {HTMLElement} */ b) => { b.innerHTML = '<input>'; }, confirmDiscard: false });
    h3.setDirty(true); $('.mw-scrim').click();
    expect(h3.isOpen).toBe(false);
    const h4 = cal.drawer.open({ title: 'C' });
    h4.setDirty(true); h4.setDirty(false); $('.mw-drawer-x').click();
    expect(h4.isOpen).toBe(false);
    expect(h.isOpen).toBe(false);
  });
  it('actions run with the handle; the drawer emits open and close', () => {
    const { cal, $ } = make();
    const seen = [];
    cal.on('drawerOpen', () => seen.push('open'));
    cal.on('drawerClose', (/** @type {string} */ r) => seen.push('close:' + r));
    cal.drawer.open({ title: 'T', content: (/** @type {HTMLElement} */ b) => { b.textContent = 'x'; }, actions: [{ id: 'ok', label: 'OK', run: (/** @type {any} */ h) => h.close('ok') }] });
    expect(cal.drawer.isOpen).toBe(true);
    $('.mw-drawer [data-id="ok"]').click();
    expect(seen).toEqual(['open', 'close:ok']);
    expect(cal.drawer.isOpen).toBe(false);
  });
});

describe('drawer: handle', () => {
  it('setTitle, setBusy, a Node as content, the scrim and the X close it; a second open replaces the first', () => {
    const { cal, $ } = make();
    const node = document.createElement('p'); node.textContent = 'hello';
    const reasons = [];
    const push = (/** @type {string} */ r) => reasons.push(r);
    const h = cal.drawer.open({ title: 'One', content: node, actions: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }], onClose: push });
    expect(h.body.textContent).toBe('hello');
    expect(document.activeElement?.classList.contains('mw-drawer-x')).toBe(true);   // no field: the close button
    h.setTitle('Two');
    expect($('.mw-drawer h2').textContent).toBe('Two');
    h.setBusy(true);
    expect($('.mw-drawer [data-id="a"]').disabled).toBe(true);
    h.setBusy(false);
    expect($('.mw-drawer [data-id="a"]').disabled).toBe(false);
    expect($('.mw-drawer [data-id="b"]').disabled).toBe(true);
    $('.mw-drawer [data-id="a"]').click();                       // no run(): closes with the action id
    expect(reasons).toEqual(['a']);
    cal.drawer.open({ title: 'X', onClose: push });
    cal.drawer.open({ title: 'Y', onClose: push });
    expect(cal.drawer.current).not.toBeNull();
    $('.mw-scrim').click();
    expect(reasons).toEqual(['a', 'replaced', 'scrim']);
    cal.drawer.open({ title: 'Z', onClose: push });
    $('.mw-drawer-x').click();
    expect(reasons.at(-1)).toBe('close');
  });
});

describe('clinic panel', () => {
  it('cal.picker opens, closes and toggles the panel and lists favourites', async () => {
    const { cal } = make({ picker: { storageKey: null, favourites: [2] } });
    await settle();
    const p = cal.picker;
    p.close(); expect(p.isOpen).toBe(false);
    p.open(); expect(p.isOpen).toBe(true);
    p.toggle(); expect(p.isOpen).toBe(false);
    p.focusSearch(); expect(p.isOpen).toBe(true);
    expect(p.favourites()).toEqual([2]);
  });
  it('a changed picker option, language or clinic list updates the panel', async () => {
    const { cal, $ } = make({ picker: { storageKey: null } });
    await settle();
    cal.resources.update(2, { name: 'Heart clinic' }); await settle();
    expect($('.mwp-row[data-id="2"]').textContent).toContain('Heart clinic');
    cal.set({ locale: 'ar' }); await settle();
    expect($('.mwp-title').textContent).toContain('العيادات');
    cal.set({ picker: { storageKey: null, info: () => ({ meta: 'Room 4' }) } }); await settle();
    expect($('.mwp-row[data-id="1"]').textContent).toContain('Room 4');
  });
  it('picker: true adds the panel; a row click opens that clinic (numeric ids kept)', async () => {
    const { cal, $ } = make({ picker: { storageKey: null } });
    await settle();
    expect($('.mw-panel')).not.toBeNull();
    expect(cal.picker).not.toBeNull();
    $('.mwp-row[data-id="2"]').click(); await settle();
    expect(cal.resources.active).toBe(2);
  });
  it('multi mode: a row toggles the clinic on screen', async () => {
    const { cal, $ } = make({ picker: { storageKey: null } });
    cal.setMode('multi'); await settle(); await settle();
    expect(cal.resources.selection()).toContain(3);   // every clinic is on screen at first
    $('.mwp-row[data-id="3"]').click(); await settle();
    expect(cal.resources.selection()).not.toContain(3);
    $('.mwp-row[data-id="3"]').click(); await settle();
    expect(cal.resources.selection()).toContain(3);
  });
  it('"/" focuses the clinic search; the strip clinic button does too', async () => {
    const { cal, $ } = make({ picker: { storageKey: null } });
    await settle();
    key(cal.el.querySelector('.mw-body'), '/');
    expect(document.activeElement).toBe($('.mwp-search input'));
    $('[data-act="next"]').focus();
    $('[data-act="pickclinic"]').click();
    expect(document.activeElement).toBe($('.mwp-search input'));
  });
  it('the "open today" filter shows only when the host gives opening info', async () => {
    const a = make({ picker: { storageKey: null } });
    await settle();
    expect(a.$('[data-filter="open"]')).toBeNull();
    const b = make({ picker: { storageKey: null, info: (/** @type {any} */ r) => ({ off: r.id === 3 }) } });
    await settle();
    expect(b.$('[data-filter="open"]')).not.toBeNull();
  });
  it('picker: false removes the panel and cal.picker becomes null', async () => {
    const { cal, $ } = make({ picker: { storageKey: null } });
    cal.set({ picker: false }); await settle();
    expect($('.mw-panel')).toBeNull();
    expect(cal.picker).toBeNull();
  });
});

describe('tokens', () => {
  it('a token left out of a new tokens value is removed from the root', async () => {
    const { cal } = make({ tokens: { accent: '#00538E', ink: '#111111' } });
    expect(cal.el.style.getPropertyValue('--mw-ink')).toBe('#111111');
    cal.set({ tokens: { accent: '#0C71A8' } }); await settle(); cal.flush();
    expect(cal.el.style.getPropertyValue('--mw-accent')).toBe('#0C71A8');
    expect(cal.el.style.getPropertyValue('--mw-ink')).toBe('');
  });
});
