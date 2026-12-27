/**
 * R5: Mawid inside React, Vue and Angular (examples/frameworks/*), as built with each
 * framework's own tools from the packed package.
 *
 * For each app: the calendar draws; the theme follows the app's state through cal.set();
 * booking from a free slot goes through the app's createRequest handler; removing the
 * component destroys the calendar and leaves nothing behind, and it comes back; no script
 * errors and no Mawid warnings (the apps log every `warning` to the console).
 *
 * Needs the builds: CI's frameworks job makes them (MAWID_FRAMEWORKS=1 makes a missing build
 * fail). Locally: npm run build, then in each app npm ci && npm run build. Skipped otherwise.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

const APPS = ['react', 'vue', 'angular'];

for (const app of APPS) {
  test.describe(app, () => {
    const built = existsSync(`examples/frameworks/${app}/dist/index.html`);
    test.beforeAll(() => {
      if (!built && process.env.MAWID_FRAMEWORKS === '1') throw new Error(`examples/frameworks/${app} is not built`);
    });
    test.skip(!built, `examples/frameworks/${app} not built (see examples/frameworks/README.md)`);

    test('draws, follows the theme, books through the app, and unmounts cleanly', async ({ page }) => {
      const errors = [], warnings = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
        if (m.type() === 'warning' && m.text().startsWith('[mawid]')) warnings.push(m.text());
      });
      await page.goto(`examples/frameworks/${app}/dist/index.html`);
      const cal = page.locator('.mawid');
      await expect(cal).toHaveCount(1);
      await expect(cal).toHaveAttribute('aria-label', 'Appointments');
      await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();

      // the theme: app state → cal.set({ theme })
      await expect(cal).toHaveAttribute('data-theme', 'light');
      await page.getByRole('button', { name: 'Dark' }).click();
      await expect(cal).toHaveAttribute('data-theme', 'dark');

      // booking: next week (nothing in the past), a free slot, its menu, "New appointment" → the app adds it
      const title = page.locator('.mawid .mw-title');
      const thisWeek = await title.textContent();
      await page.getByRole('group', { name: 'Calendar controls' }).getByRole('button', { name: 'Next', exact: true }).click();
      await expect(title).not.toHaveText(thisWeek);
      // the new week has loaded when the count holds still with no load running
      let before = -1;
      await expect.poll(async () => {
        const n = await page.locator('.mawid:not(.is-loading) .mw-ev').count();
        const steady = n > 0 && n === before;
        before = n;
        return steady;
      }, { intervals: [150] }).toBe(true);
      await page.locator('.mw-cursor').focus();
      // the cursor starts at the time of day: search up, then down, for a free slot inside clinic hours (any hour CI runs at)
      const free = async () => /(\d+) of \1 places free$/.test(await page.locator('.mw-cursor').getAttribute('aria-label'));
      for (let i = 0; i < 100 && !(await free()); i++) await page.keyboard.press('ArrowUp');
      for (let i = 0; i < 100 && !(await free()); i++) await page.keyboard.press('ArrowDown');
      await expect(page.locator('.mw-cursor')).toHaveAttribute('aria-label', /(\d+) of \1 places free$/);
      await page.keyboard.press('Enter');
      await page.getByRole('menuitem', { name: 'New appointment' }).press('Enter');
      await expect(page.locator('.mawid .mw-ev')).toHaveCount(before + 1);
      await expect(page.locator('.mawid .mw-ev', { hasText: 'New patient' })).toHaveCount(1);
      await expect(page.locator('.mawid .mw-ev.is-pending')).toHaveCount(0);   // saved by the app's provider

      // unmount: destroy() leaves nothing behind; mount again: a fresh calendar
      await page.getByRole('button', { name: 'Remove the calendar' }).click();
      await expect(page.locator('.mawid, .mw-pop, .mw-drawer, .mw-toast')).toHaveCount(0);
      await page.getByRole('button', { name: 'Show the calendar' }).click();
      await expect(page.locator('.mawid')).toHaveCount(1);
      await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
      await expect(page.locator('.mawid')).toHaveAttribute('data-theme', 'dark');

      expect(errors).toEqual([]);
      expect(warnings).toEqual([]);
    });
  });
}
