/**
 * R6, after publishing: a page that loads Mawid from the CDNs draws a calendar.
 * Runs only with MAWID_CDN_VERSION=<version> (the release workflow sets it, after
 * scripts/verify-published.mjs); skipped otherwise.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';

const V = process.env.MAWID_CDN_VERSION;
const PKG = '@alaaldeen.hammad/mawid';

test.describe('from the CDNs', () => {
  test.skip(!V, 'MAWID_CDN_VERSION not set (runs after a release)');

  const page = (head, script) => `<!doctype html><html lang="en"><head><meta charset="utf-8">${head}</head>
    <body><div id="cal" style="height: 600px"></div>${script}</body></html>`;
  const opts = `{ resources: [{ id: 'R1', name: 'Dermatology' }], events: [{ id: 1, resourceId: 'R1', start: '2026-12-21T09:00', end: '2026-12-21T09:15', title: 'Lina Haddad' }], date: '2026-12-21', view: 'day' }`;

  test('jsDelivr, as an ES module', async ({ page: p }) => {
    const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.setContent(page(`<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/${PKG}@${V}/dist/mawid.min.css">`,
      `<script type="module">import { create, version } from 'https://cdn.jsdelivr.net/npm/${PKG}@${V}/dist/mawid.esm.min.js'; window.v = version; create('#cal', ${opts});</script>`));
    await expect(p.locator('.mawid .mw-ev')).toHaveCount(1);
    expect(await p.evaluate(() => window.v)).toBe(V);
    expect(await p.locator('.mawid').evaluate(el => getComputedStyle(el).getPropertyValue('--mw-paper').trim())).not.toBe('');
    expect(errors).toEqual([]);
  });

  test('unpkg, as a classic script (window.Mawid)', async ({ page: p }) => {
    const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.setContent(page(`<link rel="stylesheet" href="https://unpkg.com/${PKG}@${V}/dist/mawid.min.css"><script src="https://unpkg.com/${PKG}@${V}/dist/mawid.umd.min.js"></script>`,
      `<script>Mawid.create('#cal', ${opts});</script>`));
    await expect(p.locator('.mawid .mw-ev')).toHaveCount(1);
    expect(await p.evaluate(() => window.Mawid.version)).toBe(V);
    expect(errors).toEqual([]);
  });
});
