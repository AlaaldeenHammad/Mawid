/**
 * Mawid scheduler: benchmark runner
 *
 * Drives an engine harness page (bench/<engine>.html) in headless Chromium, with the
 * same synthetic data, the same scenarios and CPU throttling, and writes the results.
 *
 *   npm run bench                       the Mawid harness, 10 runs, 4× CPU throttling
 *   BENCH_RUNS=5 BENCH_CPU=1 npm run bench
 *   MAWID_BENCH_URL=http://host/path/bench/ npm run bench   (another server; by default the
 *                                       runner serves the repository itself, scripts/serve.mjs)
 *   npm run bench:smoke                 BENCH_SMOKE=1: the scenarios of bench/budgets.json, 3 runs (1 for the
 *                                       100-cycle ones), checked against their budgets; exits 1 over a budget.
 *                                       Writes test-results/bench-smoke.json, never bench/results/ (CI, R5)
 *
 * Every run uses a fresh page so no state leaks between runs.
 * Output: bench/results/<engine>-<stamp>.json and bench/results/BASELINE-<engine>.md
 *
 * @module mawid/bench/run
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from '../scripts/serve.mjs';

const ENGINE = process.argv[2] || 'mawid';
// without MAWID_BENCH_URL the runner serves the repository on a free local port
const server = process.env.MAWID_BENCH_URL ? null : createStaticServer(fileURLToPath(new URL('..', import.meta.url)));
if (server) await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
const BASE = process.env.MAWID_BENCH_URL || `http://127.0.0.1:${/** @type {any} */ (server?.address()).port}/bench/`;
const SMOKE = process.env.BENCH_SMOKE === '1';
const BUDGETS = SMOKE ? JSON.parse(readFileSync(new URL('./budgets.json', import.meta.url), 'utf8')).scenarios : null;
const RUNS = +process.env.BENCH_RUNS || (SMOKE ? 3 : 10);
const CPU = +process.env.BENCH_CPU || 4;
const VIEWPORT = { width: 1568, height: 860 };
const OUT = new URL('./results/', import.meta.url);

/**
 * **SUMMARISE NUMBERS**
 * @description median, p95 (nearest rank), min and max of each numeric key across runs.
 * @param {Object[]} runs
 * @return {Object}
 * @author Alaaldeen Hammad
 */
function summarise(runs) {
  const out = {};
  for (const k of Object.keys(runs[0] || {})) {
    const v = runs.map(r => r[k]);
    if (v.every(x => typeof x === 'number')) {
      const s = v.slice().sort((a, b) => a - b); const q = p => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
      out[k] = { median: q(.5), p95: q(.95), min: s[0], max: s[s.length - 1] };
    } else out[k] = v[0];
  }
  return out;
}

/** open a fresh, throttled page on the harness and wait for window.bench */
async function openPage(browser) {
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await cdp.send('Performance.enable');
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + ENGINE + '.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.bench && window.bench.ready, null, { timeout: 30000 });
  return { ctx, page, cdp, errors };
}
/** heap, DOM nodes and JS listeners after a forced garbage collection */
async function metrics(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  const g = n => (m.find(x => x.name === n) || {}).value;
  return { heapMB: g('JSHeapUsedSize') / 1048576, nodes: g('Nodes'), listeners: g('JSEventListeners') };
}

const browser = await chromium.launch();
const results = { engine: ENGINE, when: new Date().toISOString(), runs: RUNS, cpuThrottling: CPU, viewport: VIEWPORT,
  machine: { cpu: os.cpus()[0].model, cores: os.cpus().length, memGB: Math.round(os.totalmem() / 1073741824), platform: `${os.platform()} ${os.release()}`, browser: `Chromium ${browser.version()}` },
  scenarios: {} };

const first = await openPage(browser);
results.info = await first.page.evaluate(() => window.bench.info());
// BENCH_ONLY=name1,name2 runs just those scenarios and writes ONLY-<engine>.md (the baseline is kept)
const ONLY = (process.env.BENCH_ONLY || '').split(',').filter(Boolean);
const names = (await first.page.evaluate(() => window.bench.scenarios)).filter(n => (SMOKE ? n in BUDGETS : !ONLY.length || ONLY.includes(n)));
await first.ctx.close();

for (const name of names) {
  const runs = []; let errors = [];
  const heavy = name === 'cycles-100' || name === 'create-destroy-100';
  const n = heavy ? (SMOKE ? 1 : Math.min(3, RUNS)) : RUNS;
  for (let i = 0; i < n; i++) {
    const { ctx, page, cdp, errors: errs } = await openPage(browser);
    try {
      if (name === 'drag-prepare') {
        // move one appointment six slots down with real mouse events, recording frames
        await page.evaluate(() => window.bench.run('drag-prepare'));
        const pts = await page.evaluate(() => window.bench.dragPoints());
        if (!pts) { runs.push({ supported: false, reason: 'no draggable appointment found' }); continue; }
        await page.mouse.move(pts.from.x, pts.from.y);
        await page.evaluate(() => window.bench.recStart());
        await page.mouse.down();
        await page.mouse.move(pts.to.x, pts.to.y, { steps: 40 });
        await page.mouse.up();
        // keep recording two frames after the drop so its commit and repaint are measured too
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const rec = await page.evaluate(() => window.bench.recStop());
        runs.push({ ...rec, ...(await page.evaluate(() => window.bench.dragResult ? window.bench.dragResult() : {})) });
      } else if (heavy) {
        const before = await metrics(cdp);
        const r = await page.evaluate(n => window.bench.run(n), name);
        const after = await metrics(cdp);
        runs.push({ ...r, heapGrowthMB: after.heapMB - before.heapMB, nodeGrowth: after.nodes - before.nodes, listenerGrowth: after.listeners - before.listeners });
      } else {
        runs.push(await page.evaluate(n => window.bench.run(n), name));
      }
    } finally { errors = errors.concat(errs); await ctx.close(); }
  }
  results.scenarios[name] = { summary: summarise(runs), errors: [...new Set(errors)] };
  process.stdout.write(`${name}: done (${runs.length} runs)\n`);
}
await browser.close();
server?.close();

if (SMOKE) {
  // every budget is checked on the median; a page error fails its scenario too
  const rows = [], failed = [];
  for (const [name, rules] of Object.entries(BUDGETS)) {
    const r = results.scenarios[name];
    if (!r) { failed.push(`${name}: not run`); continue; }
    if (r.errors.length) failed.push(`${name}: page errors: ${r.errors.join('; ')}`);
    const med = k => { const v = r.summary[k]; return v && typeof v === 'object' ? v.median : v; };
    for (const [k, rule] of Object.entries(rules)) {
      const v = med(k);
      const want = 'max' in rule ? `≤ ${rule.max}` : 'min' in rule ? `≥ ${rule.min}` : 'equals' in rule ? `= ${rule.equals}` : `= ${rule.sameAs} (${med(rule.sameAs)})`;
      const ok = typeof v === 'number' && ('max' in rule ? v <= rule.max : 'min' in rule ? v >= rule.min : 'equals' in rule ? v === rule.equals : v === med(rule.sameAs));
      rows.push(`| ${name} | ${k} | ${typeof v === 'number' ? +v.toFixed(1) : v} | ${want} | ${ok ? 'ok' : '**over**'} |`);
      if (!ok) failed.push(`${name}.${k} = ${v}, budget ${want}`);
    }
  }
  const out = new URL('../test-results/', import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL('bench-smoke.json', out), JSON.stringify({ ...results, failed }, null, 2));
  console.log(`# Benchmark smoke run\n\n${results.machine.cpu}, ${results.machine.cores} cores; ${results.machine.browser}; CPU ${CPU}×; ${RUNS} runs (1 for 100 cycles); medians.\n\n| Scenario | Metric | Median | Budget | |\n|---|---|---|---|---|\n${rows.join('\n')}\n`);
  if (failed.length) { console.error(`Over budget:\n  ${failed.join('\n  ')}`); process.exit(1); }
  console.log('All within budget.');
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const stamp = results.when.replace(/[:.]/g, '-');
writeFileSync(new URL(`${ONLY.length ? 'only-' : ''}${ENGINE}-${stamp}.json`, OUT), JSON.stringify(results, null, 2));

// markdown summary
const fmt = v => typeof v === 'number' ? (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)) : String(v);
let md = `# Benchmark: ${ENGINE}\n\n${results.info.engine} ${results.info.version}. ${results.when}\n\n`
  + `Machine: ${results.machine.cpu}, ${results.machine.cores} cores, ${results.machine.memGB} GB, ${results.machine.platform}; ${results.machine.browser}, headless; `
  + `CPU throttling ${CPU}×; viewport ${VIEWPORT.width}×${VIEWPORT.height}; ${RUNS} runs per scenario (3 for cycles-100), fresh page each run. Times in ms.\n\n`;
for (const [name, r] of Object.entries(results.scenarios)) {
  md += `## ${name}\n\n| Metric | Median | p95 | Min | Max |\n|---|---|---|---|---|\n`;
  for (const [k, v] of Object.entries(r.summary)) md += v && typeof v === 'object' ? `| ${k} | ${fmt(v.median)} | ${fmt(v.p95)} | ${fmt(v.min)} | ${fmt(v.max)} |\n` : `| ${k} | ${fmt(v)} | | | |\n`;
  if (r.errors.length) md += `\nPage errors: ${r.errors.join('; ')}\n`;
  md += '\n';
}
writeFileSync(new URL(`${ONLY.length ? 'ONLY' : 'BASELINE'}-${ENGINE}.md`, OUT), md);
console.log(md);
