/**
 * Phase 3 gesture suite: real pointer and keyboard input in each browser (Chromium, Firefox;
 * WebKit when its system libraries are installed). Synthetic data, fixed clock.
 * The same behaviour is unit-tested in tests/dom/interaction.test.js; this suite proves it
 * with real layout, pointer capture, scrolling and focus.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';

const DAY = '2026-12-14';

/** mount one calendar on the harness page: R1 (15 min, 2 places) and R2 (30 min, 5 places) */
async function mount(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('tests/e2e/pages/harness.html');
  await page.waitForFunction(() => window.harnessReady);
  await page.evaluate(([DAY, opts]) => {
    const R1 = { id: 'R1', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 1, allowOverbook: true } };
    const R2 = { id: 'R2', name: 'Cardiology', slotMinutes: 30 };
    const timespans = [
      { resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T12:00`, label: 'New patient' },
      { resourceId: 'R1', start: `${DAY}T10:00`, end: `${DAY}T10:30`, kind: 'blocked', label: 'Meeting' },
      { resourceId: 'R2', start: `${DAY}T08:00`, end: `${DAY}T12:00`, capacity: 5 }
    ];
    const events = [
      { id: 1, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:15`, title: 'Lina Haddad' },
      { id: 2, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:30`, title: 'Omar Saleh' },
      { id: 3, resourceId: 'R2', start: `${DAY}T09:00`, end: `${DAY}T09:30`, title: 'Sami Odeh' }
    ];
    const cal = window.Mawid.create('#cal', { resources: [R1, R2], events, timespans, date: DAY, view: 'day', now: () => `${DAY}T07:30`, first_hour: 7, last_hour: 17, slot_height: 40, enable_multi_mode: true, toolbar: false, ...opts });   // the grid alone, as validated in Phase 3 (the shell: shell.spec.js)
    window.log = [];
    for (const n of ['createRequest', 'editRequest', 'eventMove', 'eventResize', 'refused', 'menuClick']) cal.on(n, (a, b) => window.log.push([n, n === 'refused' ? a.reason : n === 'createRequest' ? `${a.start}→${a.end}` : n === 'menuClick' ? a : a.start]));
    cal.flush();
    window.cal = cal;
  }, [DAY, opts]);
  return errors;
}
/** a capsule's grab point; retried, because a repaint after a save replaces the element (boundingBox() is null in between) */
const center = async loc => {
  let b = null;
  await expect.poll(async () => { await expect(loc).toBeVisible(); b = await loc.boundingBox(); return !!b; }).toBe(true);
  return { x: b.x + b.width / 2, y: b.y + Math.min(8, b.height / 2) };
};
/** client y of a time in the first column (from the grid's own geometry) */
const yAt = (page, hm) => page.evaluate(hm => {
  const [h, m] = hm.split(':').map(Number);
  const top = document.querySelector('.mw-grid').getBoundingClientRect().top;
  return top + (h * 60 + m - 7 * 60) / 15 * 40;
}, hm);
const colX = (page, i) => page.evaluate(i => { const r = document.querySelectorAll('.mw-col')[i].getBoundingClientRect(); return r.left + 40; }, i);

test('drag moves an appointment to another time; the rules refuse a blocked slot', async ({ page }) => {
  const errors = await mount(page);
  const cap = page.locator('.mw-ev[data-id="1"]');
  const from = await center(cap);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + 30, { steps: 5 });
  await page.mouse.move(from.x, (await yAt(page, '09:00')) + 6, { steps: 10 });
  await expect(page.locator('.mw-ghost')).toBeVisible();
  await expect(page.locator('.mw-timepill')).toHaveText('08:00 → 09:00');
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.cal.events.get(1).start)).toBe(`${DAY}T09:00`);
  await expect(page.locator('.mw-sr')).toHaveText(/Moved to Monday, 14 December/);
  // into the blocked meeting: refused before release, nothing saved
  const again = await center(page.locator('.mw-ev[data-id="1"]'));
  await page.mouse.move(again.x, again.y);
  await page.mouse.down();
  await page.mouse.move(again.x, (await yAt(page, '10:00')) + 6, { steps: 10 });
  await expect(page.locator('.mw-target.bad')).toBeVisible();
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.log.at(-1))).toEqual(['refused', 'blocked']);
  expect(await page.evaluate(() => window.cal.events.get(1).start)).toBe(`${DAY}T09:00`);
  expect(errors).toEqual([]);
});

test('drag to another clinic in multi mode takes its slot length', async ({ page }) => {
  const errors = await mount(page);
  await page.evaluate(() => { window.cal.resources.select(['R1', 'R2']); window.cal.setMode('multi'); window.cal.flush(); });
  const from = await center(page.locator('.mw-ev[data-id="1"]'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(await colX(page, 1), (await yAt(page, '11:00')) + 6, { steps: 12 });
  await expect(page.locator('.mw-timepill')).toHaveText('08:00 → Cardiology 11:00');
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => { const r = window.cal.events.get(1); return [r.resourceId, r.start, r.end]; })).toEqual(['R2', `${DAY}T11:00`, `${DAY}T11:30`]);
  expect(errors).toEqual([]);
});

test('stretch selects whole slots and asks the host to create; Esc cancels a stretch', async ({ page }) => {
  const errors = await mount(page);
  const x = await colX(page, 0);
  await page.mouse.move(x, (await yAt(page, '11:00')) + 5);
  await page.mouse.down();
  await page.mouse.move(x, (await yAt(page, '11:15')) + 20, { steps: 8 });
  await expect(page.locator('.mw-stretch .mw-ev.s-draft')).toBeVisible();
  await expect(page.locator('.mw-stretch-segs i')).toHaveCount(2);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.log.at(-1))).toEqual(['createRequest', `${DAY}T11:00→${DAY}T11:30`]);
  await expect(page.locator('.mw-stretch.pending')).toBeVisible();
  // a new press clears the draft; Esc cancels a stretch in progress
  await page.mouse.move(x, (await yAt(page, '11:45')) + 5);
  await page.mouse.down();
  await page.mouse.move(x, (await yAt(page, '12:30')) + 5, { steps: 6 });
  await expect(page.locator('.mw-stretch.warn')).toBeVisible();            // runs past the hours: overbook
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.mw-stretch')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the grid scrolls by itself while dragging near its bottom edge', async ({ page }) => {
  await mount(page);
  const body = page.locator('.mw-body');
  const before = await body.evaluate(b => b.scrollTop);
  const bb = await body.boundingBox();
  const from = await center(page.locator('.mw-ev[data-id="2"]'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, bb.y + bb.height - 10, { steps: 6 });
  await page.waitForTimeout(400);
  expect(await body.evaluate(b => b.scrollTop)).toBeGreaterThan(before + 40);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await page.evaluate(() => window.cal.events.get(2).start)).toBe(`${DAY}T08:00`);
});

test('click and right-click open the menu; keyboard runs it and Esc returns focus', async ({ page }) => {
  await mount(page);
  await page.evaluate(() => window.cal.on('editRequest', () => {}));
  const cap = page.locator('.mw-ev[data-id="1"]');
  await cap.click();
  const menu = page.locator('.mw-menu');
  await expect(menu).toHaveClass(/open/);
  await expect(page.locator('.mw-menu-head')).toHaveText('Lina Haddad · 08:00');
  await page.keyboard.press('Escape');
  await expect(menu).not.toHaveClass(/open/);
  await expect(cap).toBeFocused();
  await cap.click({ button: 'right' });
  await expect(menu).toHaveClass(/open/);
  await page.keyboard.press('Enter');
  // menuClick comes first, then the item runs (editRequest)
  await expect.poll(() => page.evaluate(() => window.log.slice(-2))).toEqual([['menuClick', 'edit'], ['editRequest', `${'2026-12-14'}T08:00`]]);
  // double-click: the second click lands on the open menu and must not run an item
  await page.evaluate(() => { window.log = []; });
  await cap.dblclick();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.log)).toEqual([]);
});

test('keyboard: the slot cursor and shortcuts', async ({ page }) => {
  await mount(page, { view: 'workweek' });
  await page.locator('.mw-cursor').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.mw-cursor')).toHaveAttribute('aria-label', /^Sunday, 13 December/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.mw-cursor')).toHaveAttribute('aria-label', /^Monday, 14 December .07:15/);
  await page.keyboard.press('Enter');
  await expect(page.locator('.mw-menu')).toHaveClass(/open/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('d');
  await expect.poll(() => page.evaluate(() => window.cal.view)).toBe('day');
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.evaluate(() => window.cal.date)).toBe('2026-12-15');
});

test('Arabic (RTL): drag, menu placement and the cursor follow the reading direction', async ({ page }) => {
  const errors = await mount(page, { locale: 'ar', view: 'workweek' });
  const from = await center(page.locator('.mw-ev[data-id="1"]'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, (await yAt(page, '09:00')) + 6, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.cal.events.get(1).start)).toBe(`${DAY}T09:00`);
  await page.locator('.mw-cursor').focus();
  await page.keyboard.press('Home');
  const a = await page.locator('.mw-cursor').getAttribute('aria-label');
  await page.keyboard.press('ArrowLeft');                                  // RTL: left is the next day
  const b = await page.locator('.mw-cursor').getAttribute('aria-label');
  expect(a.startsWith('الأحد')).toBe(true);
  expect(b.startsWith('الاثنين')).toBe(true);
  await page.locator('.mw-ev[data-id="1"]').click({ button: 'right' });
  const m = await page.locator('.mw-menu').boundingBox();
  const vw = page.viewportSize().width;
  expect(m.x).toBeGreaterThanOrEqual(8);
  expect(m.x + m.width).toBeLessThanOrEqual(vw - 8);
  expect(errors).toEqual([]);
});

test('resize (when switched on) extends to the slot under the pointer', async ({ page }) => {
  await mount(page, { drag: { resize: true } });
  const cap = page.locator('.mw-ev[data-id="1"]');
  await cap.hover();
  const handle = cap.locator('.mw-ev-resize');
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, (await yAt(page, '08:30')) + 10, { steps: 6 });
  await expect(page.locator('.mw-timepill')).toContainText('45 min');
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.cal.events.get(1).end)).toBe(`${DAY}T08:45`);
});
