// @ts-check
/**
 * Mawid site: draws the social preview image, static/social.png (1200 × 630), from the real library:
 * the home page's first calendar, on a fixed date. Run it by hand when the calendar's look or the
 * headline changes, look at the result, and commit it.
 *
 *   npm run build && npm run --prefix site social     (needs Playwright's Chromium)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createStaticServer } from '../scripts/serve.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const brand = readFileSync(new URL('./.vitepress/theme/BrandWord.vue', import.meta.url), 'utf8');
const word = (/class="brand-word"[\s\S]*? d="([^"]+)"/.exec(brand) || [])[1];
const server = createStaticServer(root).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
  await page.goto(`http://127.0.0.1:${port}/package.json`);
  await page.setContent(`<!doctype html><link rel="stylesheet" href="/site/.vitepress/theme/fonts.css"><link rel="stylesheet" href="/dist/mawid.min.css">
    <style>body{margin:0;width:1200px;height:630px;overflow:hidden;background:#fff;color:#1F3038;font-family:"Funnel Display"}
    header{display:flex;align-items:center;gap:14px;padding:44px 60px 0;font-size:34px;font-weight:600;color:#1F3038}
    h1{margin:22px 60px 30px;font-size:60px;line-height:1.04;font-weight:500;letter-spacing:-.03em}
    #cal{margin:0 60px;height:400px;border:1px solid #DCE4E7;border-radius:14px;overflow:hidden}</style>
    <header><svg width="64" height="30" viewBox="0 0 34 16" color="#0D7480"><circle cx="8" cy="8" r="7" fill="currentColor"/><circle cx="26" cy="8" r="5.75" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>Mawid
    <svg height="32" viewBox="0 -540 2040 800" style="margin-left:4px"><path fill="#4C5D65" d="${word}"/></svg></header>
    <h1>JavaScript scheduler for<br>appointments and bookings</h1><div id="cal"></div>`);
  await page.evaluate(async () => {
    const load = (/** @type {string} */ p) => import(p);
    const [M, S] = await Promise.all([load('/dist/mawid.esm.min.js'), load('/site/.vitepress/theme/landing/scenes.js')]);
    S.desk(M, document.getElementById('cal'), S.DESKS[0], { theme: 'light' }, false);
    await document.fonts.ready;
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: fileURLToPath(new URL('./static/social.png', import.meta.url)) });
  console.log('site/static/social.png is drawn');
} finally { await browser.close(); server.close(); }
