/**
 * Phase 2: the example pages run in every browser, and the library's own markup is scanned
 * with axe-core (recorded; Phase 4 makes "no serious or critical" a gate, as for the mockup).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const page of ['plain-html', 'multi-instance']) {
  test(`examples/${page}.html draws without script errors`, async ({ page: p }) => {
    const errors = []; p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(`examples/${page}.html`);
    await expect(p.locator('.mawid .mw-ev').first()).toBeVisible();
    expect(await p.locator('.mawid .mw-col').count()).toBeGreaterThan(0);
    expect(await p.locator('style').count()).toBeLessThanOrEqual(1);   // the page's own; Mawid injects none
    expect(errors).toEqual([]);
  });
}

test('plain-html: language, mode and theme switches redraw in place', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('examples/plain-html.html');
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
  await page.selectOption('#locale', 'ar');
  await expect(page.locator('.mawid')).toHaveAttribute('dir', 'rtl');
  await page.selectOption('#mode', 'multi');
  await expect(page.locator('.mawid .mw-head-cell.clinic').first()).toBeVisible();
  await page.selectOption('#capsule', 'patient-coin');
  await expect(page.locator('.mawid')).toHaveAttribute('data-capsule', 'patient-coin');
  await page.selectOption('#theme', 'dark');
  await expect(page.locator('.mawid')).toHaveAttribute('data-theme', 'dark');
  await page.click('#next');
  await expect(page.locator('.mawid .mw-col').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('accessibility of the library markup (axe-core, recorded)', async ({ page }, info) => {
  await page.goto('examples/plain-html.html');
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
  const r = await new AxeBuilder({ page }).include('.mawid').analyze();
  const byImpact = r.violations.reduce((a, v) => ({ ...a, [v.impact]: (a[v.impact] || 0) + v.nodes.length }), {});
  await info.attach('axe-summary', { body: JSON.stringify({ byImpact, rules: r.violations.map(v => `${v.impact}: ${v.id} (${v.nodes.length})`) }, null, 2), contentType: 'application/json' });
  console.log(`[axe ${info.project.name}]`, JSON.stringify(byImpact), r.violations.map(v => `${v.impact}:${v.id}(${v.nodes.length})`).join(' '));
  expect(r.violations).toBeDefined();
});
