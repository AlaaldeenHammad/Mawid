// @vitest-environment happy-dom
/**
 * Mawid contract: every runnable example in docs/guide runs against the built package (Phase 6).
 *
 * A ```js block is run as the body of an async function, with the package's exports in scope
 * (the `import … from '@alaaldeen.hammad/mawid'` line is taken out), a fresh #cal container, and
 * console.log captured. ```js norun blocks (host code that needs a server) are skipped.
 * Each calendar a block creates is destroyed afterwards. The clock is pinned to the morning of
 * 2026-12-20 (the day the examples use), so an example never depends on the day the tests run.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { guides, runnableBlocks, built } from './helpers.js';

/** @type {any} */ let M;
/** @type {any[]} */ let live = [];
beforeAll(async () => {
  if (!built()) throw new Error('Run npm run build first (npm run contract does).');
  M = await import('../../dist/mawid.esm.js');
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 7, 0) });   // only Date: timers stay real
});
afterAll(() => { vi.useRealTimers(); });
afterEach(() => { live.forEach(c => { if (!c.isDestroyed) c.destroy(); }); live = []; document.body.innerHTML = ''; });

/**
 * run one block; returns what it logged
 * @param {string} code
 * @return {Promise<any[][]>}
 */
async function run(code) {
  document.body.innerHTML = '<div id="cal" style="height:600px"></div>';
  const body = code.replace(/^import .* from '@alaaldeen\.hammad\/mawid(?:\/min)?';\s*$/gm, '');
  /** @type {any[][]} */
  const logs = [];
  const scope = { ...M, create: (/** @type {any[]} */ ...a) => { const c = M.create(...a); live.push(c); return c; }, console: { ...console, log: (/** @type {any[]} */ ...a) => logs.push(a) } };
  const names = Object.keys(scope);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction(...names, body)(...names.map(n => /** @type {any} */ (scope)[n]));
  return logs;
}

const all = guides().flatMap(([file, text]) => runnableBlocks(text).map((code, i) => ({ file, i, code })));

describe('docs/guide examples run', () => {
  it('the guides that teach code have runnable examples', () => {
    const files = new Set(all.map(b => b.file));
    expect([...files].sort()).toEqual(['api.md', 'errors.md', 'events.md', 'getting-started.md', 'installation.md', 'lifecycle.md', 'localisation.md', 'migration.md', 'options.md', 'plugins.md', 'providers.md', 'recipes.md', 'theming.md', 'troubleshooting.md']);
  });
  for (const b of all) {
    it(`${b.file} #${b.i + 1}`, async () => {
      await expect(run(b.code)).resolves.toBeDefined();
    });
  }
});

describe('what the examples say they print', () => {
  const find = (/** @type {string} */ file, /** @type {string} */ marker) => all.find(b => b.file === file && b.code.includes(marker));
  it('options.md: set() returns the changed names; an invalid view is ignored', async () => {
    const logs = await run(/** @type {any} */ (find('options.md', 'const changed')).code);
    expect(logs[0][0]).toEqual(['slotHeight', 'theme', 'view']);
  });
  it('api.md: check, update and columns', async () => {
    const logs = await run(/** @type {any} */ (find('api.md', 'cal.check(')).code);
    expect(logs[0][0]).toBe(false);
    expect(['2026-12-20T08:45', '2026-12-20T09:15']).toContain(logs[1][0]);
    expect(logs[2][0]).toBe('2026-12-20T10:00');
    expect(logs[3][0]).toBe(5);
  });
  it('events.md: the API move is not vetoed by a gesture rule', async () => {
    const logs = await run(/** @type {any} */ (find('events.md', 'beforeEventMove')).code);
    expect(logs[0][0]).toEqual([7]);
  });
  it('providers.md: loaded, the server id, the clerk message', async () => {
    const logs = await run(/** @type {any} */ (find('providers.md', 'const provider')).code);
    expect(logs.map(l => l[0])).toEqual(['loaded', 100, 'The last slot is kept for emergencies.']);
  });
  it('installation.md: the version and the work week of one clinic', async () => {
    const logs = await run(/** @type {any} */ (find('installation.md', 'console.log(version')).code);
    expect(logs).toEqual([[M.version, 5]]);
  });
  it('lifecycle.md: the first load starts in create(); the order of events', async () => {
    const logs = await run(/** @type {any} */ (find('lifecycle.md', 'const seen')).code);
    expect(logs).toEqual([[true], [['load', 'dateChange', 'beforeLoad', 'load', 'destroy']]]);
    const two = await run(/** @type {any} */ (find('lifecycle.md', "create('#b'")).code);
    expect(two).toEqual([['day', 'week']]);
  });
  it('plugins.md: the plugin counts bookings and emits its own event', async () => {
    const logs = await run(/** @type {any} */ (find('plugins.md', 'bookingCounter')).code);
    expect(logs).toEqual([['2 bookings']]);
  });
  it('localisation.md: direction follows the language; overrides keep the rest; a new language registers', async () => {
    expect(await run(/** @type {any} */ (find('localisation.md', "getAttribute('dir')")).code)).toEqual([['rtl'], ['ltr']]);
    expect(await run(/** @type {any} */ (find('localisation.md', "ref: 'MRN'")).code)).toEqual([['Scheduled']]);
    const added = await run(/** @type {any} */ (find('localisation.md', "register('fr'")).code);
    expect(added[0][0]).toEqual(expect.arrayContaining(['en', 'ar', 'fr']));
  });
  it('migration.md: dhtmlx rows load through the provider as they are', async () => {
    expect(await run(/** @type {any} */ (find('migration.md', 'const server')).code)).toEqual([['Patient A', '400123']]);
  });
  it('recipes.md: blocked time, the count, the next free slot', async () => {
    expect(await run(/** @type {any} */ (find('recipes.md', "kind: 'blocked'")).code)).toEqual([['blocked']]);
    expect(await run(/** @type {any} */ (find('recipes.md', 'countsTowardSlot')).code)).toEqual([[true]]);
    expect(await run(/** @type {any} */ (find('recipes.md', 'cal.findFree')).code)).toEqual([['2026-12-20T08:15']]);
  });
  it('recipes.md: the cancellation question vetoes a Delete', async () => {
    const code = /** @type {any} */ (find('recipes.md', 'beforeEventRemove')).code + "\nconsole.log(await cal.ask('beforeEventRemove', cal.events.get(1)));";
    expect(await run(code)).toEqual([[false]]);
  });
  it('errors.md: warning, MawidError, E_DESTROYED', async () => {
    const logs = await run(/** @type {any} */ (find('errors.md', 'MawidError')).code);
    expect(logs).toEqual([[['E_CONFIG_INVALID']], [true, true], ['E_DESTROYED']]);
  });
});
