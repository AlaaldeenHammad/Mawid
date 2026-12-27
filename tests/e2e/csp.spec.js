// @ts-check
/**
 * Mawid e2e: the shipped files under a strict Content-Security-Policy (R2).
 * A policy without 'unsafe-inline' blocks style attributes in parsed markup. Mawid sets its inline
 * styles from script (data-s, applyStyles), so nothing may be reported, and appointments must
 * keep their positions. Covers every part that draws markup: the grid, availability, the now
 * line, capsules and stacks, the menu, both cards, the drag ghost, a stretch, multi-clinic chips,
 * the clinic panel, the legend, the mini calendar, toasts and the drawer.
 * Needs dist/ (npm run build).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';

/** @param {import('@playwright/test').Page} page */
const violations = page => page.evaluate(() => window.violations);
/** @param {import('@playwright/test').Locator} l */
const mid = async l => { const b = await l.boundingBox(); if (!b) throw new Error('not on screen'); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };

test('strict CSP: no violation in any part, and appointments keep their positions', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('tests/e2e/pages/csp.html');
  await page.waitForFunction(() => window.cspReady && !window.cal.isLoading);
  await expect(page.locator('.mw-ev[data-id="1"]')).toBeVisible();

  // positions come from the styles: a capsule has height, a later one sits lower
  const a = (await mid(page.locator('.mw-ev[data-id="1"]'))).b;
  const later = (await mid(page.locator('.mw-ev[data-id], .mw-stack').last())).b;
  expect(a.height).toBeGreaterThan(10);
  expect(later.y).toBeGreaterThan(a.y + 10);
  await expect(page.locator('.mw-avail').first()).toBeVisible();
  await expect(page.locator('.mw-now')).toHaveCount(1);
  expect(await violations(page)).toEqual([]);

  // hover card, then the menu, then a drag (the ghost) cancelled with Esc
  const c1 = await mid(page.locator('.mw-ev[data-id="1"]'));
  await page.mouse.move(c1.x, c1.y);
  await expect(page.locator('.mw-card.open, .mw-pop.mw-card.open').first()).toBeVisible();
  await page.mouse.click(c1.x, c1.y);
  await expect(page.locator('.mw-menu.open')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.move(c1.x, c1.y);
  await page.mouse.down();
  await page.mouse.move(c1.x, c1.y + 40, { steps: 6 });
  await expect(page.locator('.mw-ghost')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();

  // a stretch on free time, and the slot card after a rest over it
  const av = (await mid(page.locator('.mw-avail').first())).b;
  const sx = av.x + av.width * 0.85, sy = av.y + av.height - 30;
  await page.mouse.move(sx, sy);
  await expect(page.locator('.mw-slotcard.open')).toBeVisible();
  await page.mouse.down();
  await page.mouse.move(sx, sy + 20, { steps: 4 });
  await expect(page.locator('.mw-stretch')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await violations(page)).toEqual([]);

  // multi-clinic: chips with clinic colours, per-clinic slot lines; the mini calendar
  await page.evaluate(async () => { await window.cal.setMode('multi'); window.cal.resources.select(['R1', 'R2', 'R3']); });
  await expect(page.locator('.mw-tchip.on')).toHaveCount(3);
  await page.locator('.mw-title').click();
  await expect(page.locator('.mw-minical')).toHaveClass(/open/);
  await page.keyboard.press('Escape');

  // toasts and the drawer
  await page.evaluate(() => {
    window.cal.toast('Saved', { tone: 'ok' });
    window.cal.drawer.open({ title: 'Book', content: b => { b.textContent = 'Form'; }, actions: [{ id: 'ok', label: 'Book', primary: true }] });
  });
  await expect(page.locator('.mw-toast').first()).toBeVisible();
  await expect(page.locator('.mw-drawer')).toBeVisible();

  expect(await violations(page)).toEqual([]);
  expect(errors).toEqual([]);
});
