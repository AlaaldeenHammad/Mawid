/**
 * Phase 4 gate: the shell in real browsers, on the demo page built from dist/ only.
 *   - the demo loads nothing from src/ and logs no errors;
 *   - axe: no serious or critical findings in any state (single, multi, mini calendar, drawer,
 *     toasts, light and dark, English and Arabic, four brands). One known exception: the
 *     capsule's spoken label cannot hold all of its visible digits in one run
 *     (label-content-name-mismatch on .mw-ev);
 *   - keyboard map and the booking flow (drag → drawer → toast);
 *   - screenshots of the demo (fixed clock; in CI, or with MAWID_SCREENSHOTS=1).
 * Run `npm run build` first (npm run e2e does).
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const NOW = new Date('2026-12-14T10:20:00');   // a Monday morning: the same screen every run

/** open the demo with a fixed clock; collect script errors and any request into src/ */
async function demo(page) {
  const errors = [], src = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (/\/mawid\/src\//.test(r.url())) src.push(r.url()); });
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => localStorage.clear());
  await page.goto('examples/index.html');
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
  return { errors, src };
}
/**
 * wait until no animation that ends is running (the loading bar repeats for ever), at most 3 s:
 * axe reads colours mid-fade otherwise, and WebKit in CI fades slower than a fixed wait
 */
const settle = page => page.evaluate(() => new Promise(done => {
  // a theme switch starts its transitions a frame later, so wait for 200 ms with none running, not just for those running now
  const t0 = performance.now();
  const busy = () => document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations !== Infinity);
  let quiet = 0;
  const check = () => { quiet = busy() ? 0 : quiet + 1; if (quiet >= 4 || performance.now() - t0 > 3000) done(null); else setTimeout(check, 50); };
  setTimeout(check, 50);
}));
/**
 * axe reads the final colours: transitions and animations are off while it runs (WebKit can hold a
 * transition at its first colour when its frames stall under load), then back on
 */
async function stillAxe(page, run) {
  await settle(page);
  const tag = await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  try { return await run(); } finally { await tag.evaluate(el => el.remove()); }
}
/** axe over the calendar: no serious/critical finding (capsule label rule checked apart, see above) */
async function axeClean(page, state) {
  const [all, lab] = await stillAxe(page, async () => [
    await new AxeBuilder({ page }).include('.mawid').disableRules(['label-content-name-mismatch']).analyze(),
    await new AxeBuilder({ page }).include('.mawid').exclude('.mw-ev').withRules(['label-content-name-mismatch']).analyze()
  ]);
  const bad = [...all.violations, ...lab.violations].filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => `${state}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
  expect(bad, state).toEqual([]);
}

test('the demo runs from dist/ only, without errors', async ({ page }) => {
  const { errors, src } = await demo(page);
  await expect(page.locator('.mawid .mw-panel .mwp-row').first()).toBeVisible();
  await expect(page.locator('.mawid .mw-toolbar .mw-title')).toContainText('2026');
  expect(src).toEqual([]);
  expect(errors).toEqual([]);
});

test('axe: no serious or critical findings in any state', async ({ page }) => {
  test.setTimeout(180_000);
  await demo(page);
  await axeClean(page, 'single');
  await page.click('.mw-title');
  await expect(page.locator('.mw-minical')).toHaveClass(/open/);
  await axeClean(page, 'mini calendar');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.cal.setMode('multi'); window.cal.resources.select(window.cal.resources.list().slice(0, 3).map(r => r.id)); });
  await expect(page.locator('.mw-tchip.on')).toHaveCount(3);
  await axeClean(page, 'multi');
  await page.evaluate(() => { window.cal.toast('Saved', { tone: 'ok' }); window.cal.toast('Not saved', { tone: 'bad', action: { label: 'Retry', run() {} } }); });
  await axeClean(page, 'toasts');
  await page.evaluate(() => window.cal.drawer.open({ title: 'Book', content: b => { b.innerHTML = '<label>Name <input></label>'; }, actions: [{ id: 'ok', label: 'Book', primary: true }] }));
  await axeClean(page, 'drawer');
  await page.keyboard.press('Escape');
  await page.selectOption('#locale', 'ar');
  for (const brand of ['teal', 'navy', 'slate', 'ocean']) {
    await page.selectOption('#brand', brand);
    for (const theme of ['light', 'dark']) {
      await page.selectOption('#theme', theme);
      await axeClean(page, `${brand} ${theme} ar`);
    }
  }
});

test('keyboard map: "/", m, t, PageDown, mini calendar, drawer focus', async ({ page }) => {
  await demo(page);
  const body = page.locator('.mawid .mw-body');
  await body.focus();
  await page.keyboard.press('/');
  await expect(page.locator('.mwp-search input')).toBeFocused();
  await page.keyboard.press('Escape');
  await body.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => page.evaluate(() => window.cal.date)).toBe('2026-12-21');
  await page.keyboard.press('t');
  await expect.poll(() => page.evaluate(() => window.cal.date)).toBe('2026-12-14');
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => window.cal.mode)).toBe('multi');
  await page.keyboard.press('m');
  // the mini calendar: open from the title, arrows, Enter picks
  await page.locator('.mw-title').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mw-mc-day[data-day="2026-12-14"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.cal.date)).toBe('2026-12-21');
  await expect(page.locator('.mw-title')).toBeFocused();
  // the drawer: focus inside, Tab stays inside, Escape returns focus to the opener
  await page.locator('[data-act="next"]').focus();
  await page.evaluate(() => window.cal.drawer.open({ title: 'T', content: b => { b.innerHTML = '<input id="f1"><input id="f2">'; } }));
  await expect(page.locator('#f1')).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement.closest('.mw-drawer'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.mw-drawer')).toBeHidden();
  await expect(page.locator('[data-act="next"]')).toBeFocused();
});

test('booking: drag an empty slot, fill the drawer form, book; a delete can be undone', async ({ page }) => {
  const { errors } = await demo(page);
  await page.evaluate(() => window.cal.setDate('2026-12-15'));           // a future day, all of it free to book
  await page.evaluate(() => window.cal.setView('day'));
  await page.waitForFunction(() => !window.cal.isLoading);                  // the day's appointments are in (120 ms fake network)
  await page.evaluate(() => window.cal.flush());
  // an empty spot in the day column
  const spot = await page.evaluate(() => {
    const c = document.querySelector('.mw-col').getBoundingClientRect();
    const top = Math.max(c.top, document.querySelector('.mw-body').getBoundingClientRect().top);
    const evs = [...document.querySelectorAll('.mw-col .mw-ev')].map(e => e.getBoundingClientRect());
    const x = c.left + c.width * 0.5;
    const open = [...document.querySelectorAll('.mw-col .mw-avail')].map(e => e.getBoundingClientRect());   // inside opening hours
    for (let y = top + 20; y < Math.min(c.bottom, innerHeight) - 40; y += 9) {
      if (open.some(r => y >= r.top + 2 && y + 24 <= r.bottom) && !evs.some(r => x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 24)) return { x, y };
    }
    return null;
  });
  expect(spot).not.toBeNull();
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  await page.mouse.move(spot.x, spot.y + 12, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.mw-drawer')).toBeVisible();
  await expect(page.locator('.mw-drawer input[name="name"]')).toBeFocused();
  await page.locator('.mw-drawer [data-id="save"]').click();                    // empty name: the form says so
  await expect(page.locator('.mw-drawer .err')).not.toBeEmpty();
  await page.keyboard.type('Test Patient');
  await page.locator('.mw-drawer input[name="hrn"]').fill('123456');
  await page.locator('.mw-drawer [data-id="save"]').click();
  await expect(page.locator('.mw-drawer')).toBeHidden();
  await expect(page.locator('.mw-toast.ok')).toContainText('Test Patient');
  const cap = page.locator('.mw-ev[aria-label^="Test Patient, HRN 123456"]');
  await expect(cap).toHaveCount(1);
  // delete from the host's details drawer, then undo from the toast
  const id = await cap.getAttribute('data-id');
  await page.evaluate(id => window.cal.emit('editRequest', window.cal.events.get(isNaN(+id) ? id : +id) || window.cal.events.get(id)), id);
  await page.locator('.mw-drawer [data-id="delete"]').click();
  await expect(cap).toHaveCount(0);
  await page.locator('.mw-toast-act').click();
  await expect(page.locator('.mw-ev[aria-label^="Test Patient"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('modal creation mode: the menu opens the same form centred; unsaved changes ask first; Arabic; axe', async ({ page }) => {
  test.setTimeout(180_000);                           // several axe passes: slow in WebKit under load
  const { errors } = await demo(page);
  await page.selectOption('#creation', 'modal');
  await page.evaluate(() => window.cal.setDate('2026-12-15'));
  await page.evaluate(() => window.cal.setView('day'));
  await page.waitForFunction(() => !window.cal.isLoading);
  await page.evaluate(() => window.cal.flush());
  // a free slot inside opening hours, then "New appointment" from its menu (click)
  const spot = await page.evaluate(() => {
    const c = document.querySelector('.mw-col').getBoundingClientRect();
    const top = Math.max(c.top, document.querySelector('.mw-body').getBoundingClientRect().top);
    const evs = [...document.querySelectorAll('.mw-col .mw-ev')].map(e => e.getBoundingClientRect());
    const x = c.left + c.width * 0.5;
    const open = [...document.querySelectorAll('.mw-col .mw-avail')].map(e => e.getBoundingClientRect());
    for (let y = top + 20; y < Math.min(c.bottom, innerHeight) - 40; y += 9) {
      if (open.some(r => y >= r.top + 2 && y + 24 <= r.bottom) && !evs.some(r => x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 24)) return { x, y };
    }
    return null;
  });
  expect(spot).not.toBeNull();
  const openForm = async () => {
    await page.mouse.click(spot.x, spot.y);
    // "New appointment" by keyboard: the clock is fixed, so the menu's 250 ms double-click guard never ends for a mouse click
    await page.locator('.mw-menu.open [role="menuitem"]').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.mw-drawer.mw-modal')).toBeVisible();
  };
  await openForm();
  const modal = page.locator('.mw-drawer.mw-modal');
  await expect(modal.locator('input[name="name"]')).toBeFocused();
  const box = await modal.boundingBox();
  const vp = page.viewportSize();
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(4);      // centred
  await axeClean(page, 'modal');
  // unsaved changes: Esc asks; Keep editing goes back; Discard closes and removes the draft
  await page.keyboard.type('Draft Patient');
  await page.keyboard.press('Escape');
  await expect(modal.locator('.mw-discard')).toBeVisible();
  await expect(modal.locator('[data-ask="keep"]')).toBeFocused();
  await axeClean(page, 'discard question');
  await modal.locator('[data-ask="keep"]').click();
  await expect(modal.locator('input[name="name"]')).toBeFocused();
  await expect(modal.locator('input[name="name"]')).toHaveValue('Draft Patient');
  await modal.locator('[data-id="cancel"]').click();
  await modal.locator('[data-ask="discard"]').click();
  await expect(page.locator('.mw-drawer')).toBeHidden();
  await expect(page.locator('.mw-stretch')).toHaveCount(0);
  // book through the modal
  await openForm();
  await page.keyboard.type('Modal Patient');
  await modal.locator('[data-id="save"]').click();
  await expect(page.locator('.mw-drawer')).toBeHidden();
  await expect(page.locator('.mw-ev[aria-label^="Modal Patient"]')).toHaveCount(1);
  // Arabic: the same modal, right to left, still centred and clean
  await page.selectOption('#locale', 'ar');
  await page.evaluate(() => window.cal.flush());
  const free = await page.evaluate(() => { const ev = document.querySelector('.mw-ev[aria-label^="Modal Patient"]'); return !!ev; });
  expect(free).toBe(true);
  await page.evaluate(() => window.cal.drawer.open({ title: 'حجز موعد', purpose: 'create', content: b => { b.innerHTML = '<label>الاسم <input></label>'; }, actions: [{ id: 'save', label: 'احجز', primary: true }] }));
  await expect(modal).toBeVisible();
  await axeClean(page, 'modal ar');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mw-drawer')).toBeHidden();
  // back to drawer mode: the same flow opens the side drawer
  await page.selectOption('#creation', 'drawer');
  await page.evaluate(() => window.cal.drawer.open({ title: 'x', purpose: 'create' }));
  await expect(page.locator('.mw-drawer:not(.mw-modal)')).toBeVisible();
  expect(errors).toEqual([]);
});

test('multi-clinic: the panel adds clinics, a tray chip removes one, a header opens one alone', async ({ page }) => {
  await demo(page);
  await page.locator('.mw-mode [data-mode="multi"]').click();
  await page.locator('.mwp-pane [data-clear]').click();                         // only the home clinic stays
  await expect(page.locator('.mw-tchip.on')).toHaveCount(1);
  await page.locator('.mwp-row[data-id="R2"]').click();
  await page.locator('.mwp-row[data-id="R3"]').click();
  await expect(page.locator('.mw-tchip.on')).toHaveCount(3);
  await expect(page.locator('.mawid .mw-head-cell.clinic')).toHaveCount(3);
  await page.locator('[data-k="rm-R2"]').click();
  await expect(page.locator('.mw-tchip.on')).toHaveCount(2);
  await page.locator('.mw-head-cell.clinic').last().hover();
  await page.locator('[data-mw-open="R3"]').click();
  await expect.poll(() => page.evaluate(() => [window.cal.mode, window.cal.resources.active])).toEqual(['single', 'R3']);
});

test.describe('screenshots', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'one browser keeps the baselines small');
  // the baselines come from CI's Playwright container (fixed fonts): .github/workflows/snapshots.yml.
  // Elsewhere fonts differ, so they run only in CI or with MAWID_SCREENSHOTS=1.
  test.skip(!process.env.CI && !process.env.MAWID_SCREENSHOTS, 'screenshots run in CI (or with MAWID_SCREENSHOTS=1)');
  for (const [name, setup] of [
    ['demo-light-en', async () => {}],
    ['demo-dark-ar-multi', async page => {
      await page.selectOption('#theme', 'dark'); await page.selectOption('#locale', 'ar');
      await page.evaluate(() => { window.cal.setMode('multi'); window.cal.resources.select(['R1', 'R2', 'R3']); });
      await expect(page.locator('.mw-tchip.on')).toHaveCount(3);
    }]
  ]) {
    test(name, async ({ page }) => {
      await demo(page);
      await setup(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await expect(page).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.01 });
    });
  }
});
