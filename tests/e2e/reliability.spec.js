// @ts-check
/**
 * Mawid e2e: data and reliability (Phase 5), on examples/custom-provider.html (dist/ only).
 *
 *   - answers out of order: a slow, older answer never overwrites a newer one;
 *   - navigation cancels the requests of the days that left the screen;
 *   - failed loads: sticky message with Retry, hatched columns, nothing bookable there;
 *     offline → online retries by itself; a load that never answers hits the time limit;
 *   - a refused save is put back and the clerk sees the server's message;
 *   - axe stays clean in the failure state;
 *   - 100 create/destroy cycles with the full shell, destroyed mid-load and mid-save,
 *     leave no listeners, nodes or heap behind (Chromium: CDP counters after a forced GC).
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** open the page; collect script errors and any request into src/ */
async function open(page) {
  const errors = [], src = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (/\/mawid\/src\//.test(r.url())) src.push(r.url()); });
  await page.addInitScript(() => localStorage.clear());
  await page.goto('examples/custom-provider.html');
  await page.waitForFunction(() => window.cal && !window.cal.isLoading && document.querySelector('.mawid .mw-ev'));
  return { errors, src };
}
const next = page => page.locator('.mw-toolbar [data-act="next"]').click();
const prev = page => page.locator('.mw-toolbar [data-act="prev"]').click();
const settled = page => page.waitForFunction(() => !window.cal.isLoading);

test('the page runs from dist/ only, without errors', async ({ page }) => {
  const { errors, src } = await open(page);
  await expect(page.locator('#log li').first()).toContainText('load:');
  expect(src).toEqual([]);
  expect(errors).toEqual([]);
});

test('a slow, older answer does not overwrite a newer one', async ({ page }) => {
  await open(page);
  const id = await page.evaluate(async () => {
    const { db } = window.demoHost;
    const rid = window.cal.resources.active, day = window.cal.date;
    window.net.script = [900, 900];                                     // refresh 1: slow (reads before the booking)
    const p1 = window.cal.refresh();
    db.set('NEW', { id: 'NEW', resourceId: rid, start: `${day}T07:00`, end: `${day}T07:15`, title: 'Booked by another clerk', status: 'scheduled' });
    window.net.script = [40, 40];                                       // refresh 2: quick (sees the booking)
    const p2 = window.cal.refresh();
    await p2;
    const afterQuick = !!window.cal.events.get('NEW');
    await p1; await new Promise(r => setTimeout(r, 100));
    return { afterQuick, afterSlow: !!window.cal.events.get('NEW') };
  });
  expect(id).toEqual({ afterQuick: true, afterSlow: true });
  await expect(page.locator('.mw-ev[data-id="NEW"]')).toHaveCount(1);              // drawn (its text fills in near the viewport)
});

test('navigation cancels requests for days that left the screen; no error is reported', async ({ page }) => {
  await open(page);
  // answers that take 10 s: still in flight at the second click, even when WebKit under load takes 2 s a click
  await page.evaluate(() => { window.net.script = [10000, 10000]; window.net.cancelled = 0; });
  await next(page);
  await prev(page);                                                     // back to the cached week at once
  await settled(page);
  const r = await page.evaluate(() => ({ cancelled: window.net.cancelled, failures: window.cal.failures().length }));
  expect(r.cancelled).toBe(2);                                          // events + timespans of next week
  expect(r.failures).toBe(0);
  await expect(page.locator('#log li.bad')).toHaveCount(0);
  await expect(page.locator('.mw-toast')).toHaveCount(0);
});

test('failed loads: Retry message, hatched columns, nothing bookable; Retry recovers', async ({ page }) => {
  await open(page);
  await page.selectOption('#loads', 'all');
  await next(page);
  const toast = page.locator('.mw-toast.bad');
  await expect(toast).toContainText('couldn’t be loaded', { timeout: 8000 });
  await expect(toast).toHaveCount(1);                                    // one message, not one per request
  const failedCols = await page.locator('.mw-col.failed').count();
  expect(failedCols).toBeGreaterThan(0);
  await expect(page.locator('#log li.warn', { hasText: 'W_LOAD_RETRY' })).toHaveCount(1);   // tried once more first
  const verdict = await page.evaluate(() => { const c = window.cal.columns()[0]; return window.cal.check(c.resourceId, `${c.day}T09:00`, `${c.day}T09:15`).reason; });
  expect(verdict).toBe('loadFailed');
  await page.selectOption('#loads', 'ok');
  await toast.locator('.mw-toast-act').click();                          // Retry
  await settled(page);
  await expect(page.locator('.mw-col.failed')).toHaveCount(0);
  await expect(page.locator('.mw-toast')).toHaveCount(0);
  await expect(page.locator('.mawid .mw-ev').first()).toBeVisible();
});

test('offline, then online: the failed days load again by themselves', async ({ page }) => {
  await open(page);
  await page.selectOption('#online', '0');
  await next(page);
  await expect(page.locator('.mw-toast.bad')).toHaveCount(1, { timeout: 8000 });
  await page.selectOption('#online', '1');                               // fires 'online'
  await settled(page);
  await expect(page.locator('.mw-col.failed')).toHaveCount(0);
  await expect(page.locator('.mw-toast')).toHaveCount(0);
});

test('a load that never answers is cancelled at the time limit', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.cal.set({ loading: { timeout: 400, retry: 0 } }));
  await page.selectOption('#loads', 'hang');
  await next(page);
  await expect(page.locator('#log li.bad', { hasText: 'E_LOAD_TIMEOUT' })).toHaveCount(1, { timeout: 4000 });
  await expect(page.locator('.mw-toast.bad')).toHaveCount(1);
  expect(await page.evaluate(() => window.cal.isLoading)).toBe(false);
});

test('a refused save is put back and the clerk sees the server message', async ({ page }) => {
  await open(page);
  await page.selectOption('#saves', 'refuse');
  const kept = await page.evaluate(async () => {
    const c = window.cal.columns()[0];
    const at = window.cal.findFree(c.resourceId, `${c.day}T09:00`, 15) || `${c.day}T07:00`;
    const end = at.slice(0, 11) + String(+at.slice(11, 13)).padStart(2, '0') + ':' + String(+at.slice(14, 16) + 15).padStart(2, '0');
    await window.cal.events.add({ id: 'TRY', resourceId: c.resourceId, start: at, end, title: 'Will be refused' }).catch(() => {});
    return !!window.cal.events.get('TRY');
  });
  expect(kept).toBe(false);
  await expect(page.locator('.mw-toast.bad .mw-toast-text')).toHaveText('Slot is full. The change was put back.');
  await expect(page.locator('#log li.bad', { hasText: 'commitError' })).toHaveCount(1);
});

test('axe: no serious finding in the failure state (message, hatched columns)', async ({ page }) => {
  await open(page);
  await page.selectOption('#loads', 'all');
  await next(page);
  await expect(page.locator('.mw-toast.bad')).toHaveCount(1, { timeout: 8000 });
  await page.waitForTimeout(250);
  const all = await new AxeBuilder({ page }).include('.mawid').disableRules(['label-content-name-mismatch']).analyze();
  const bad = all.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
  expect(bad).toEqual([]);
});

const CYCLES = Number(process.env.LEAK_CYCLES || 100);   // LEAK_CYCLES=300 to check that the heap does not grow with the count
test('100 create/destroy cycles (full shell, mid-load and mid-save) leave nothing behind', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP heap and DOM counters are Chromium only');
  test.setTimeout(120000);
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  /** counters after a forced garbage collection */
  const measure = async () => {
    await page.waitForTimeout(300);
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const heap = await cdp.send('Runtime.getHeapUsage');
    return { nodes: dom.nodes, listeners: dom.jsEventListeners, documents: dom.documents, heap: heap.usedSize };
  };
  /** n cycles; every third is destroyed while loading, every third right after a change is sent */
  const cycles = n => page.evaluate(async count => {
    const { create, provider, resources } = window.demoHost;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1200px;height:700px';
      document.body.appendChild(el);
      const c = create(el, { provider, resources: { items: resources }, view: 'workweek', enable_multi_mode: true, picker: true, loading: { timeout: 4000, retry: 1, retryDelay: 50 } });
      c.flush();
      if (i % 3 === 1) await c.ready();                                   // loaded, then destroyed
      if (i % 3 === 2) {                                                  // a save is in flight when it goes
        await c.ready();
        const col = c.columns()[0];
        c.events.add({ resourceId: col.resourceId, start: `${col.day}T06:00`, end: `${col.day}T06:15`, title: 'x' }).catch(() => {});
      }
      c.destroy();                                                        // i % 3 === 0: still loading
      el.remove();
    }
    await new Promise(r => setTimeout(r, 400));                          // in-flight fake requests settle
    // the mid-save bookings did reach the demo server: remove that host data so only Mawid is measured
    const { db } = window.demoHost;
    for (const [k, v] of db) if (v.title === 'x') db.delete(k);
  }, n);
  await page.evaluate(() => { window.net.latency = 60; });
  await cycles(5);                                                        // warm up: code paths compiled, caches filled
  const before = await measure();
  await cycles(CYCLES);
  const after = await measure();
  const d = { nodes: after.nodes - before.nodes, listeners: after.listeners - before.listeners, documents: after.documents - before.documents, heapKB: Math.round((after.heap - before.heap) / 1024) };
  console.log(`leak check (${CYCLES} cycles):`, JSON.stringify(d));
  expect(d.listeners).toBeLessThanOrEqual(0);
  expect(d.documents).toBeLessThanOrEqual(0);
  expect(d.nodes).toBeLessThanOrEqual(50);
  expect(d.heapKB).toBeLessThanOrEqual(1024);
});
