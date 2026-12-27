/**
 * The home page: its live calendars, and the page around them.
 *
 *   - the first calendar books and moves; each desk draws; later calendars wait until they are near;
 *   - capacity answers, the Arabic switches and the accent do what the page says;
 *   - it looks the same whatever day and hour it is opened;
 *   - no sideways scrolling from 320 px up, no layout shift, a weight budget, touch scrolls past a calendar;
 *   - axe: no serious or critical findings, for every accent in light and dark, and on a phone.
 *
 * Needs the site built for this server's path, as site.spec.js does.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync } from 'node:fs';

const BASE = '/site/dist/';
const index = new URL('../../site/dist/index.html', import.meta.url);
const built = existsSync(index) && readFileSync(index, 'utf8').includes(`${BASE}assets/`);
test.beforeEach(() => {
  if (!built && process.env.CI) throw new Error(`The site is not built for ${BASE}: run MAWID_SITE_BASE=${BASE} npm run site:build`);
  test.skip(!built, `site not built for ${BASE} (MAWID_SITE_BASE=${BASE} npm run site:build)`);
});

const live = (page, name) => page.locator(`.live[data-live="${name}"]`);
const option = (page, name) => page.locator('.land label', { hasText: new RegExp(`^\\s*${name}\\s*$`) });
async function open(page) {
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  await page.goto(BASE);
  await expect(live(page, 'desk').locator('.mw-ev').first()).toBeVisible();
  return problems;
}
async function reach(page, name) {
  await live(page, name).scrollIntoViewIfNeeded();
  await expect(live(page, name).locator('.mw-ev').first()).toBeVisible();
}
async function axe(page) {
  const r = await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze();   // the capsule's spoken label (see shell.spec.js)
  return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
}

test('the first calendar: a stretch books, a drag moves an appointment, and every desk draws', async ({ page }) => {
  const problems = await open(page);
  const desk = live(page, 'desk');
  const yusuf = await desk.locator('.mw-ev', { hasText: 'Yusuf Kaya' }).boundingBox();
  const x = yusuf.x + 100, y = yusuf.y - 40;                              // free time above it
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 8, { steps: 3 });
  await page.mouse.move(x, y + 20, { steps: 3 });
  await page.mouse.up();
  await expect(desk.locator('.mw-ev', { hasText: 'New patient' })).toBeVisible();

  const ana = desk.locator('.mw-ev', { hasText: 'Ana Silva' });
  const before = await ana.getAttribute('aria-label');
  const a = await ana.boundingBox();
  await page.mouse.move(a.x + 120, a.y + 12);
  await page.mouse.down();
  await page.mouse.move(a.x + 120, a.y + 40, { steps: 4 });
  await page.mouse.move(a.x + 120, a.y + 12 + 72, { steps: 6 });       // one 30-minute slot down
  await page.mouse.up();
  await expect(ana).not.toHaveAttribute('aria-label', before);
  await expect(ana).toHaveAttribute('aria-label', /11:00/);

  for (const [name, column] of [['Meeting rooms', 'Atlas'], ['Hair salon', 'Rana'], ['Sports courts', 'Padel'], ['Clinic', 'Cardiology']]) {
    await option(page, name).click();
    await expect(desk).toContainText(column);
    await expect(desk.locator('.mw-ev').first()).toBeVisible();
    await expect(desk.locator('.mawid')).toHaveCount(1);
  }
  expect(problems).toEqual([]);
});

test('later calendars are made only when they are near', async ({ page }) => {
  await open(page);
  await expect(live(page, 'themes').locator('.mawid')).toHaveCount(0);
  await reach(page, 'themes');
});

test('capacity: the dots set the places and the answers follow', async ({ page }) => {
  await open(page);
  await reach(page, 'capacity');
  const row = time => page.locator('.asks tr', { hasText: time });
  await expect(row('09:00')).toContainText('Refused, the slot is full');
  await expect(row('09:30')).toContainText('1 of 2 places free');
  await expect(row('11:00')).toContainText('Refused, the time is blocked');
  await expect(row('13:00')).toContainText('overbook');
  await page.locator('.dots label').nth(2).click();
  await expect(row('09:00')).toContainText('1 of 3 places free');
  await page.keyboard.press('ArrowLeft');                               // a radio group: the arrows work too
  await page.keyboard.press('ArrowLeft');
  await expect(row('09:30')).toContainText('Refused, the slot is full');
});

test('Arabic: right to left with Hijri dates, and each switch changes the calendar', async ({ page }) => {
  await open(page);
  await reach(page, 'arabic');
  const cal = live(page, 'arabic').locator('.mawid');
  await expect(cal).toHaveAttribute('dir', 'rtl');
  await expect(cal.locator('.hij').first()).toHaveText(/محرم|صفر|ربيع|جمادى|رجب|شعبان|رمضان|شوال|ذو/);   // a Hijri month, not a Gregorian one
  await expect(cal.locator('.dnum').first()).toHaveText(/[٠-٩]/);
  await option(page, 'Arabic-Indic digits').click();
  await expect(cal.locator('.dnum').first()).toHaveText(/[0-9]/);
  await option(page, 'Hijri dates').click();
  await expect(cal.locator('.hij')).toHaveCount(0);
  await option(page, 'English').click();
  await expect(live(page, 'arabic').locator('.mawid')).toHaveAttribute('dir', 'ltr');
});

test('themes: the accent colours the page and its calendars, and leaves with the page', async ({ page }) => {
  await open(page);
  await reach(page, 'themes');
  await option(page, 'Brick').click();
  await expect(page.locator('.btn-main')).toHaveCSS('background-color', 'rgb(163, 58, 36)');
  for (const name of ['desk', 'themes']) expect(await live(page, name).locator('.mawid').evaluate(e => getComputedStyle(e).getPropertyValue('--mw-accent').trim())).toBe('#A33A24');
  await option(page, 'Coin').click();
  await expect(live(page, 'themes').locator('.mawid')).toHaveAttribute('data-capsule', 'patient-coin');
  await option(page, 'Dark mode').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(live(page, 'desk').locator('.mawid')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.next a', { hasText: 'Getting started' }).click();
  await expect(page.locator('h1')).toHaveText(/Getting started/);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--vp-c-brand-1'))).toBe('');
});

for (const [when, now] of [['early on a Monday', '2027-03-01T06:10:00'], ['late on a Thursday', '2027-03-04T23:50:00'], ['on a Saturday', '2027-03-06T13:00:00']]) {
  test(`opened ${when}: the calendars are full and nothing is past`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(now));
    const problems = await open(page);
    expect(await live(page, 'desk').locator('.mw-ev').count()).toBeGreaterThan(8);
    await reach(page, 'themes');
    expect(await live(page, 'themes').locator('.mw-ev').count()).toBe(12);
    await expect(page.locator('.mw-head-cell.past')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
}

test('no sideways scrolling, from 320 px to a wide screen', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    for (const n of ['capacity', 'arabic', 'themes']) await reach(page, n);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});

test('the install command is copied', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.getByRole('button', { name: /npm install/ }).click();
  await expect(page.locator('.copied')).not.toBeEmpty();
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('npm install @alaaldeen.hammad/mawid');
});

test('weight and stability: the first screen stays light and nothing jumps', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'measured with Chromium');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  /** @type {Map<string, string>} */
  const kinds = new Map();
  const bytes = { all: 0, fonts: 0 };
  cdp.on('Network.responseReceived', e => kinds.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', e => { bytes.all += e.encodedDataLength; if (kinds.get(e.requestId) === 'Font') bytes.fonts += e.encodedDataLength; });
  await page.addInitScript(() => { window.shift = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.shift += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await open(page);
  await page.waitForLoadState('networkidle');
  expect(bytes.fonts).toBeLessThan(45_000);                             // two faces; the Arabic one waits for Arabic text
  expect(bytes.all).toBeLessThan(1_100_000);                            // this server doesn't compress: about 300 KB on GitHub Pages
  for (const n of ['capacity', 'arabic', 'themes']) await reach(page, n);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.shift)).toBeLessThan(0.05);
});

test('phone: one resource, and a finger scrolls the page past a calendar', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch input needs Chromium’s protocol');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await open(page);
  await expect(live(page, 'desk').locator('.mw-head-cell[data-key]')).toHaveCount(1);
  await expect(page.locator('.hint')).toContainText('Press and hold');
  const box = await live(page, 'desk').boundingBox();
  expect(box.height).toBeLessThan(844 * 0.6);
  const cdp = await context.newCDPSession(page);
  for (let i = 0; i < 6; i++) await cdp.send('Input.synthesizeScrollGesture', { x: 200, y: 700, yDistance: -500, speed: 3000 });
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(box.y + box.height);
  expect(await axe(page)).toEqual([]);
  await context.close();
});

for (const scheme of /** @type {const} */ (['light', 'dark'])) {
  test(`axe: no serious or critical findings, every accent in ${scheme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page);
    for (const n of ['capacity', 'arabic', 'themes']) await reach(page, n);
    for (const accent of ['Teal', 'Cobalt', 'Brick', 'Moss', 'Graphite']) {
      await option(page, accent).click();
      await page.waitForTimeout(250);                                   // colours settle
      expect(await axe(page), accent).toEqual([]);
    }
  });
}
