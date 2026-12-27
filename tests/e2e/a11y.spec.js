/**
 * R5: what assistive technology gets, beyond axe's rules (the demo, built from dist/).
 *
 *   - screen readers: the accessible names and roles of the calendar's parts, pinned with
 *     Playwright's accessibility-tree snapshots, and what the live region announces; focus
 *     stays in the calendar after an appointment is deleted;
 *   - Windows high contrast (forced colours, Chromium and Firefox): appointments, the slot
 *     cursor and the chosen options stay visible without colour; axe clean;
 *   - reflow: at 320 and 640 CSS pixels wide (400% and 200% zoom on a 1280 screen) the page
 *     doesn't scroll sideways, every control is on screen, menus and the drawer fit; axe clean.
 * The manual pass with real screen readers is in docs/guide/accessibility-testing.md.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const NOW = new Date('2026-12-14T10:20:00');   // Monday morning, as in shell.spec.js

async function demo(page, path = 'examples/index.html') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => localStorage.clear());
  await page.goto(path);
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
  await page.waitForFunction(() => !window.cal.isLoading);
  return errors;
}
/** the polite live region's text: what a screen reader announces next */
const announced = page => page.locator('.mawid .mw-sr');
/** the focused element's role and name */
const focused = page => page.evaluate(() => {
  const a = document.activeElement;
  return { role: a.getAttribute('role') || a.tagName.toLowerCase(), name: (a.getAttribute('aria-label') || '').replace(/[\u2066-\u2069]/g, '') };
});
async function axeClean(page, state, skip = []) {
  const r = await new AxeBuilder({ page }).include('.mawid').disableRules(['label-content-name-mismatch', ...skip]).analyze();
  const bad = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${state}: ${v.id} ${v.nodes[0].target.join(' ')}`);
  expect(bad, state).toEqual([]);
}

test.describe('screen readers', () => {
  test('the calendar reads as a named region with named controls, days and appointments', async ({ page }) => {
    await demo(page);
    const cal = page.locator('.mawid').first();
    await expect(cal).toMatchAriaSnapshot(`
      - region "Appointments":
        - complementary "Clinics":
          - searchbox "Search clinics"
          - radiogroup "Clinics":
            - radio "All" [checked]
            - radio "Favourites"
        - group "Calendar controls":
          - button "Previous"
          - button "Today"
          - button "Next"
          - radiogroup "Scheduler mode":
            - radio "Single clinic" [checked]
            - radio "Multi-clinic"
          - group "View":
            - button "Day"
            - button "Work week" [pressed]
            - button "Week"
        - button "Find next free slot"
        - meter "19 of 114 places booked"
        - group "Monday, 14 December, Today"
    `);
    // an appointment says who, which record, when, how long and its status; not only its colour
    await expect(page.locator('.mw-col.today .mw-ev').first()).toHaveAccessibleName(/^[^,]+, HRN \d+, \d\d:\d\d–\d\d:\d\d, \d+ min, (Scheduled|Checked in|Referral \(locked\)|Walk-in|No-show), /);
    // hints for sighted keyboard users are not read out: shortcuts are aria-keyshortcuts instead
    await expect(page.locator('.mwp-search kbd')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('searchbox', { name: 'Search clinics' })).toHaveAttribute('aria-keyshortcuts', '/');
    // the time-now tag inside a day is not read as a stray number
    await expect(page.locator('.mw-now-tag')).toHaveAttribute('aria-hidden', 'true');
  });

  test('the slot cursor names its day, time and free places; menus are named after what they act on', async ({ page }) => {
    await demo(page);
    await page.locator('.mw-cursor').focus();
    expect(await focused(page)).toEqual({ role: 'button', name: expect.stringMatching(/^\w+day, \d+ December \d\d:\d\d–\d\d:\d\d\. \d+ of \d+ places free$/) });
    await page.keyboard.press('ArrowRight');
    expect((await focused(page)).name).toMatch(/^Monday, 14 December /);
    await page.keyboard.press('Enter');
    await expect(page.locator('.mw-pop[role="menu"]:visible')).toMatchAriaSnapshot(`
      - menu /Slot Monday, 14 December/:
        - menuitem "New appointment"
        - menuitem "Find next free slot"
    `);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await focused(page)).name).toMatch(/^Monday, 14 December /);   // focus came back

    const ev = page.locator('.mw-col.today .mw-ev').nth(4);
    const name = (await ev.getAttribute('aria-label')).split(',')[0];
    await ev.focus();
    await page.keyboard.press('Enter');
    const menu = page.locator('.mw-pop[role="menu"]:visible');
    await expect(menu).toHaveAccessibleName(new RegExp(`^${name} · \\d\\d:\\d\\d$`));
    // the shortcut is a property, not part of the name ("Delete appointment", not "… Del")
    await expect(menu.getByRole('menuitem', { name: 'Delete appointment', exact: true })).toHaveAttribute('aria-keyshortcuts', 'Delete');
    await page.keyboard.press('Escape');
  });

  test('Enter right after the arrow keys opens the slot menu, and it stays open', async ({ page }) => {
    // the cursor scrolls into view at once: a smooth scroll still running closed the menu again (Firefox)
    await demo(page);
    await page.locator('.mw-cursor').focus();
    for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const menu = page.locator('.mw-pop[role="menu"]');
    await expect(menu).toHaveClass(/open/);
    await page.waitForTimeout(400);                                    // longer than a smooth scroll
    await expect(menu).toHaveClass(/open/);
    expect((await focused(page)).role).toBe('menuitem');
    await page.keyboard.press('Escape');
  });

  test('results are announced, and focus stays in the calendar after a delete', async ({ page }) => {
    const errors = await demo(page);
    // Delete on an appointment: announced; the slot cursor takes its place (focus doesn't fall to the page)
    const ev = page.locator('.mw-col.today .mw-ev').nth(5);
    const [name, , time] = (await ev.getAttribute('aria-label')).split(', ');
    await ev.focus();
    await page.keyboard.press('Delete');
    await expect(announced(page)).toHaveText(`${name} removed`);
    expect(await focused(page)).toEqual({ role: 'button', name: expect.stringMatching(new RegExp(`^Monday, 14 December ${time}\\. `)) });
    // the same from the appointment's menu
    const ev2 = page.locator('.mw-col.today .mw-ev').nth(8);
    const name2 = (await ev2.getAttribute('aria-label')).split(', ')[0];
    await ev2.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Delete appointment' }).press('Enter');
    await expect(announced(page)).toHaveText(`${name2} removed`);
    expect((await focused(page)).name).toMatch(/^Monday, 14 December /);
    // next free slot from the cursor: announced with its day and time
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Find next free slot' }).press('Enter');
    await expect(announced(page)).toHaveText(/^Next free slot: Monday, 14 December \u2066?\d\d:\d\d\u2069?$/);
    expect(errors).toEqual([]);
  });

  test('a refused delete is announced with the server\'s reason, and the appointment comes back', async ({ page }) => {
    await demo(page, 'examples/custom-provider.html');
    await page.evaluate(() => { window.net.saves = 'refuse'; });
    const ev = page.locator('.mawid .mw-ev').last();                    // later in the week: not in the past
    const id = await ev.getAttribute('data-id');
    await ev.focus();
    await page.keyboard.press('Delete');
    await expect(announced(page)).toHaveText(/already checked in/);
    await expect(page.locator(`.mawid .mw-ev[data-id="${id}"]`)).toBeVisible();
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  });

  test('Arabic: the same names, in Arabic', async ({ page }) => {
    await demo(page);
    await page.selectOption('#locale', 'ar');
    await expect(page.getByRole('group', { name: 'أدوات التقويم' })).toBeVisible();
    await expect(page.locator('.mw-col.today')).toHaveAttribute('aria-label', /، اليوم$|, اليوم$/);
    await page.locator('.mw-cursor').focus();
    expect((await focused(page)).name).not.toMatch(/[A-Za-z]{3,}/);
  });
});

test.describe('Windows high contrast', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit has no forced-colours emulation');

  test('appointments, the cursor and chosen options stay visible without colour; axe clean', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    const errors = await demo(page);
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    const style = (sel, props) => page.locator(sel).first().evaluate((el, p) => { const s = getComputedStyle(el); return Object.fromEntries(p.map(k => [k, s.getPropertyValue(k)])); }, props);
    // an appointment has a frame (its fill is gone)
    expect(await style('.mw-ev .mw-cap', ['border-top-style', 'border-top-width'])).toEqual({ 'border-top-style': 'solid', 'border-top-width': '1px' });
    // the chosen view is marked with the system highlight, not a shade of grey
    const pressed = await style('.mw-seg button[aria-pressed="true"]', ['background-color']);
    const plain = await style('.mw-seg button[aria-pressed="false"]', ['background-color']);
    expect(pressed['background-color']).not.toBe(plain['background-color']);
    // the slot cursor has an outline when focused
    await page.locator('.mw-cursor').focus();
    expect((await style('.mw-cursor', ['outline-style']))['outline-style']).toBe('solid');
    // colour contrast is left out here: in forced colours every colour is the user's own system
    // palette (Highlight on HighlightText included); the emulated palettes are not real themes
    await axeClean(page, 'forced colours', ['color-contrast']);
    expect(errors).toEqual([]);
  });
});

test.describe('reflow and zoom', () => {
  for (const [width, height, zoom] of [[320, 256, '400%'], [640, 360, '200%']]) {
    test(`${width} px wide (${zoom} zoom): no sideways scroll, every control on screen, popups fit; axe clean`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const errors = await demo(page);
      const fit = () => page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const cal = document.querySelector('.mawid');
        const off = [...cal.querySelectorAll('button, input, [role="radio"], [tabindex="0"]')]
          .filter(e => e.offsetParent && !e.closest('.mw-body'))              // the grid scrolls inside itself (a two-dimensional table)
          .map(e => ({ e, b: e.getBoundingClientRect() }))
          .filter(({ b }) => b.left < -1 || b.right > vw + 1)
          .map(({ e }) => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20));
        return { page: document.scrollingElement.scrollWidth - vw, cal: cal.scrollWidth - cal.clientWidth, off };
      });
      expect(await fit()).toEqual({ page: 0, cal: 0, off: [] });
      // a menu and the drawer fit the screen
      await page.locator('.mw-cursor').focus();
      await page.keyboard.press('Enter');
      const menu = page.locator('.mw-pop[role="menu"]:visible');
      await expect(menu).toBeVisible();
      const mb = await menu.boundingBox();
      expect(mb.x).toBeGreaterThanOrEqual(0);
      expect(mb.x + mb.width).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.cal.drawer.open({ title: 'Book', content: b => { b.innerHTML = '<label>Name <input></label>'; }, actions: [{ id: 'ok', label: 'Book', primary: true }] }));
      const db = await page.locator('.mw-drawer').boundingBox();
      expect(db.width).toBeLessThanOrEqual(width);
      await expect(page.getByRole('button', { name: 'Book', exact: true })).toBeInViewport();
      await page.keyboard.press('Escape');
      await axeClean(page, `${width} px`);
      expect(errors).toEqual([]);
    });
  }
});
