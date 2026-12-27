/**
 * The management showcase (mockups/index.html) stays in step with the library.
 *
 * The showcase runs the built package (dist/; npm run build first) and holds no scheduling code of its own, so these
 * checks are about the host layer around it:
 *   - it loads without errors and shows the library's real version;
 *   - every Mawid option it sets exists in the library (a renamed option fails here);
 *   - every settings control changes something real: a Mawid option, the data set or the network;
 *   - every guided-tour step runs without an error;
 *   - booking works in both creation modes, including "also free" in multi-clinic mode;
 *   - no serious or critical axe findings, in English and Arabic.
 * When a phase adds a user-visible feature, add its control or tour step to the showcase;
 * this file then covers it with no change.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

async function open(page, q = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  await page.goto('mockups/index.html' + q);
  await page.waitForFunction(() => window.cal && !window.cal.isLoading);
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
  return errors;
}
const ready = page => page.waitForFunction(() => window.cal && !window.cal.isLoading);

test('loads the live library: version, clinics, appointments, every option known', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#facts')).toContainText(VERSION);
  expect(await page.evaluate(() => window.cal.version)).toBe(VERSION);
  const unknown = await page.evaluate(() => Object.keys(window.showcase.options()).filter(k => window.cal.get(k) === undefined));
  expect(unknown, 'options the showcase sets but the library does not know').toEqual([]);
  expect(errors).toEqual([]);
});

test('every settings control changes a Mawid option, the data or the network', async ({ page }) => {
  test.slow();
  const errors = await open(page, '?settings=1&tour=0');
  const state = () => page.evaluate(() => JSON.stringify({ o: Object.keys(window.showcase.options()).map(k => window.cal.get(k)), net: window.showcase.net, cal: window.cal.el.isConnected && window.__calId }));
  const buttons = await page.locator('#settings .seg button').evaluateAll(bs => bs.map(b => [b.dataset.k, b.dataset.v]));
  expect(buttons.length).toBeGreaterThan(30);
  for (const [k, v] of buttons) {
    const cur = await page.evaluate(k => window.showcase.S[k], k);
    if (cur === v) continue;
    await page.evaluate(() => { window.__calId = Math.random(); window.cal.__mark = window.__calId; });
    const before = await state();
    await page.locator(`#settings .seg button[data-k="${k}"][data-v="${v}"]`).click();
    await ready(page);
    const remounted = await page.evaluate(() => window.cal.__mark !== window.__calId);
    const after = await state();
    expect(remounted || after !== before, `${k}=${v} changed nothing`).toBe(true);
    await expect(page.locator(`#settings .seg button[data-k="${k}"][data-v="${v}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  // the custom accent reaches Mawid's tokens
  await page.locator('#accent').evaluate(i => { i.value = '#7a3db8'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await page.evaluate(() => window.cal.get('tokens').accent)).toBe('#7a3db8');
  expect(errors).toEqual([]);
});

test('every guided-tour step runs on the real calendar', async ({ page }) => {
  test.slow();
  const errors = await open(page);
  const n = await page.evaluate(() => window.showcase.steps);
  for (let i = 0; i < n; i++) {
    await page.evaluate(i => window.showcase.go(i), i);
    await expect(page.locator('#tour h2')).not.toBeEmpty();
    const run = page.locator('#tour [data-tour="run"]');
    if (await run.count()) { await run.click(); await expect(run).toBeEnabled({ timeout: 15000 }); }
    await page.keyboard.press('Escape');
  }
  // the network step: cut, then restored by "Next"
  await page.evaluate(() => window.showcase.go(10));
  await page.locator('#tour [data-tour="run"]').click();
  await expect(page.locator('.mawid .mw-toast.bad')).toBeVisible({ timeout: 10000 });
  await page.locator('#tour [data-tour="next"]').click();
  await expect.poll(() => page.evaluate(() => window.cal.failures().length), { timeout: 10000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('booking: modal mode from the menu; multi-clinic "also free" books in the chosen clinic', async ({ page }) => {
  const errors = await open(page, '?create=modal&tour=0');
  // keyboard path into the menu (no fixed clock here, but keys are what a clerk without a mouse uses)
  // nextFree() scrolls the grid, and a scroll closes menus (Firefox delivers it late): open the menu once it has stopped
  const f = await page.evaluate(async () => {
    const x = window.cal.nextFree();
    const body = document.querySelector('#cal .mw-body');
    for (let last = -1, still = 0, i = 0; i < 60 && still < 4; i++) { await new Promise(r => requestAnimationFrame(r)); const t = body ? body.scrollTop : 0; still = t === last ? still + 1 : 0; last = t; }
    window.cal.openMenu({ resourceId: x.resourceId, start: x.start });
    return x;
  });
  await expect(page.locator('.mw-menu.open')).toBeVisible();
  await page.locator('.mw-menu.open [role="menuitem"]').first().focus();
  await page.keyboard.press('Enter');
  const modal = page.locator('.mw-drawer.mw-modal');
  await expect(modal).toBeVisible();
  await page.keyboard.type('Showcase One');
  await page.keyboard.press('Enter');                                           // Enter books
  await expect(modal).toBeHidden();
  expect(await page.evaluate(s => window.cal.events.query({}).some(e => e.title === 'Showcase One' && e.start === s), f.start)).toBe(true);
  // multi-clinic: pick another free clinic in the form
  await page.evaluate(async () => { await window.cal.setMode('multi'); window.cal.resources.select(window.cal.resources.list().slice(0, 4).map(r => r.id)); });
  await ready(page);
  const target = await page.evaluate(() => {
    const ids = window.cal.resources.selection();
    for (const c of window.cal.columns()) for (let h = 8; h < 12; h++) {
      const s = `${c.day}T${String(h).padStart(2, '0')}:00`, e = `${c.day}T${String(h).padStart(2, '0')}:30`;
      const free = ids.filter(id => { const v = window.cal.check(id, s, e); return v.ok && !v.overbook; });
      if (free.length >= 2) { window.cal.emit('createRequest', Object.assign({ resourceId: free[0], day: c.day, start: s, end: e, slots: 1, overbook: false, close() {} }, { open: o => window.cal.drawer.open({ purpose: 'create', ...o }) })); return { other: String(free[1]), start: s }; }
    }
    return null;
  });
  expect(target).not.toBeNull();
  await page.locator(`.mw-drawer [data-alt="${target.other}"]`).click();
  await page.locator('.mw-drawer input[name="name"]').fill('Showcase Two');
  await page.locator('.mw-drawer [data-id="save"]').click();
  await expect(page.locator('.mw-drawer')).toBeHidden();
  expect(await page.evaluate(t => window.cal.events.query({}).some(e => e.title === 'Showcase Two' && String(e.resourceId) === t.other && e.start === t.start), target)).toBe(true);
  expect(errors).toEqual([]);
});

test('tour: the booking step opens the menu at its slot; leaving the search step clears the search', async ({ page }) => {
  await page.setViewportSize({ width: 1568, height: 737 });
  const errors = await open(page);
  await page.evaluate(() => window.showcase.go(1));
  await page.locator('#tour [data-tour="run"]').click();
  await expect(page.locator('.mwp-search input')).not.toHaveValue('');
  await page.locator('#tour [data-tour="next"]').click();
  await expect(page.locator('.mwp-search input')).toHaveValue('');
  await page.evaluate(() => window.showcase.go(4));
  const run = page.locator('#tour [data-tour="run"]');
  await run.click();
  // the step redraws the tour panel (a new, enabled Run button) before it opens the menu: wait for the menu
  await expect(page.locator('.mw-menu.open')).toBeVisible();
  const box = await page.locator('.mw-menu.open').boundingBox();
  expect(box && box.y, 'menu on screen, below the toolbar').toBeGreaterThan(150);
  expect(errors).toEqual([]);
});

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
for (const lang of ['en', 'ar']) {
  test(`accessibility (${lang}): no serious or critical axe findings, tour and settings open`, async ({ page }) => {
    await open(page, `?lang=${lang}&settings=1`);
    const [all, lab] = await stillAxe(page, async () => [
      await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze(),
      await new AxeBuilder({ page }).exclude('.mw-ev').withRules(['label-content-name-mismatch']).analyze()
    ]);
    const bad = [...all.violations, ...lab.violations].filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    expect(bad).toEqual([]);
  });
}
