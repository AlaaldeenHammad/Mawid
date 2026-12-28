/**
 * R4: the documentation site, its gallery and playground, on the built package.
 *
 *   - every gallery demo and the home page run with no error, on dist/ (never src/);
 *   - guides render, and `name.md` mentions link to their pages;
 *   - the playground runs its starter, runs edited code, and a copied link opens the same code;
 *   - the preview is sandboxed: it can't reach the page or its storage;
 *   - the showcase runs from the site, and the navigation's link reaches it;
 *   - titles stay right after moving between pages (the head tags themselves: site/check.mjs, in every build);
 *   - axe: no serious or critical findings on the home page, a gallery page and the playground.
 *
 * Needs the site built for this server's path:
 *   MAWID_SITE_BASE=/site/dist/ npm run site:build      (CI does this before the browser tests)
 * Without it the tests are skipped locally and fail in CI.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const BASE = '/site/dist/';
const index = new URL('../../site/dist/index.html', import.meta.url);
const built = existsSync(index) && readFileSync(index, 'utf8').includes(`${BASE}assets/`);
const DEMOS = readdirSync(new URL('../../docs/gallery/demos/', import.meta.url)).filter(f => f.endsWith('.js') && !f.startsWith('_')).map(f => f.slice(0, -3)).filter(n => n !== 'home');

test.beforeEach(() => {
  if (!built && process.env.CI) throw new Error(`The site is not built for ${BASE}: run MAWID_SITE_BASE=${BASE} npm run site:build`);
  test.skip(!built, `site not built for ${BASE} (MAWID_SITE_BASE=${BASE} npm run site:build)`);
});

/** collects page errors, console errors and requests for src/ */
function watch(page) {
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', r => { if (/\/src\/(core|views|ui|render|interaction)\//.test(r.url())) problems.push('loaded src/: ' + r.url()); });
  return problems;
}

test('home page: the live demo runs on the built package', async ({ page }) => {
  const problems = watch(page);
  const mawid = page.waitForRequest(r => r.url().endsWith(`${BASE}mawid/mawid.esm.min.js`));
  await page.goto(BASE);
  await mawid;
  await expect(page.locator('.live[data-live="desk"] .mawid')).toBeVisible();
  await expect(page.locator('.live-failed')).toHaveCount(0);
  expect(problems).toEqual([]);
});

for (const name of DEMOS) {
  test(`gallery: ${name} runs, and the page shows its code`, async ({ page }) => {
    const problems = watch(page);
    await page.goto(`${BASE}gallery/${name}.html`);
    const demo = page.locator(`.mw-demo[data-demo="${name}"]`);
    await expect(demo.locator(name === 'headless' ? 'pre' : '.mawid').first()).toBeVisible();
    await page.waitForTimeout(300);   // a demo's first frame and first loads
    await expect(page.locator('.mw-demo-error')).toHaveCount(0);
    const source = readFileSync(new URL(`../../docs/gallery/demos/${name}.js`, import.meta.url), 'utf8');
    const firstLine = source.split('\n').find(l => l.startsWith('//') && !l.startsWith('// #')) || '';
    const code = page.locator('div[class*="language-js"]').first();
    await expect(code).toContainText(firstLine.slice(0, 40));
    await expect(code).not.toContainText('@license');               // the file header stays out of the page
    expect(problems.filter(p => !(name === 'failures' && /simulated failure/.test(p)))).toEqual([]);
  });
}

test('guides render, and `name.md` mentions link to the guide', async ({ page }) => {
  await page.goto(`${BASE}guide/getting-started.html`);
  await expect(page.locator('h1')).toHaveText(/Getting started/);
  const link = page.locator('a[href$="guide/options.html"] code', { hasText: 'options.md' }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/guide\/options\.html$/);
  await expect(page.locator('h1')).toHaveText(/Options/);
});

/** the playground's console text */
const consoleText = page => page.locator('.mw-play-console').innerText();
/** replace the editor's code */
async function typeCode(page, code) {
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
}

test('playground: runs the starter, runs edited code, and a copied link brings the code back', async ({ page, context, browserName }) => {
  const problems = watch(page);
  await page.goto(`${BASE}playground.html`);
  const preview = page.frameLocator('iframe[title="Preview"]');
  await expect(preview.locator('.mawid')).toBeVisible();

  await typeCode(page, "const cal = create(container, { resources: [{ id: 'a', name: 'Room A' }], events: [] });\nconsole.log('columns', cal.columns().length);");
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect.poll(() => consoleText(page)).toContain('columns 5');

  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page).toHaveURL(/#code=/);
  const url = page.url();

  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator('.cm-content')).toContainText("name: 'Room A'");
  await expect.poll(() => consoleText(other)).toContain('columns 5');
  expect(problems).toEqual([]);
});

test('playground: a demo link opens that demo; a damaged link falls back', async ({ page }) => {
  await page.goto(`${BASE}playground.html#demo=courts`);
  await expect(page.locator('.cm-content')).toContainText('en-x-courts');
  await expect(page.locator('.cm-content')).not.toContainText('@license');   // starters come without the file header
  await page.goto(`${BASE}playground.html#code=AAAA`);   // valid in a URL, but not compressed code
  await page.reload();
  await expect(page.getByRole('status')).toContainText('damaged');
});

test('playground: the preview is sandboxed', async ({ page }) => {
  await page.goto(`${BASE}playground.html`);
  await expect(page.locator('.cm-content')).toBeVisible();   // VitePress sets the page title while it starts; the editor comes after
  await page.evaluate(() => { localStorage.setItem('mawid-site-secret', 'kept'); document.title = 'Untouched'; });
  await typeCode(page, [
    "try { parent.document.title = 'Changed'; console.log('parent reached'); } catch (e) { console.log('parent blocked'); }",
    "try { localStorage.getItem('mawid-site-secret'); console.log('storage reached'); } catch (e) { console.log('storage blocked'); }"
  ].join('\n'));
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect.poll(() => consoleText(page)).toContain('storage blocked');
  const text = await consoleText(page);
  expect(text).toContain('parent blocked');
  expect(text).not.toContain('reached');
  await expect(page).toHaveTitle('Untouched');
});

test('the showcase runs from the site, on its copy of dist/', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BASE}showcase/mockups/index.html?tour=0`);
  await page.waitForFunction(() => window.cal && !window.cal.isLoading);
  await expect(page.locator('.mawid')).toBeVisible();
  expect(problems.filter(p => !/fonts\.g/.test(p))).toEqual([]);
});

test('the navigation reaches the showcase', async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'Showcase' }).click();
  await expect(page).toHaveURL(/\/site\/dist\/showcase\/mockups\/index\.html/);
  await expect(page.locator('.mawid').first()).toBeVisible();
});

test('titles: the home page says what Mawid is, and pages opened from it name themselves', async ({ page }) => {
  await page.goto(BASE);
  await expect(page).toHaveTitle('Mawid: JavaScript appointment scheduler and booking calendar');
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'Guide' }).click();
  await expect(page).toHaveTitle('Getting started | Mawid JavaScript scheduler');
});

for (const path of ['', 'gallery/capacity.html', 'playground.html']) {
  test(`axe: no serious or critical findings on /${path}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(BASE + path);
    const mawid = path.startsWith('playground') ? page.frameLocator('iframe[title="Preview"]').locator('.mawid') : page.locator('.mawid');
    await expect(mawid.first()).toBeVisible();
    await page.waitForTimeout(500);
    const r = await new AxeBuilder({ page })
      .exclude('iframe')                                  // the playground preview: user code
      .disableRules(['label-content-name-mismatch'])      // the capsule's spoken label (see shell.spec.js)
      .analyze();
    const bad = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
    expect(bad).toEqual([]);
  });
}
