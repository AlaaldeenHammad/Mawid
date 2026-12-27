/**
 * Mawid release gate (Phase 6, R6). Run it on the commit you are about to tag. It runs every
 * check in order and stops at the first failure:
 *   the version agrees (package.json, src/core/engine.js, a dated CHANGELOG.md section) →
 *   check → contract → size → reproducible build → the packed file installs and loads →
 *   e2e (Chromium, Firefox and WebKit; skip with --skip-e2e).
 * It never tags, commits, pushes or publishes: at the end it prints the commands for the owner.
 * Pushing the tag starts .github/workflows/release.yml, which checks again and publishes after
 * the owner's approval (RELEASING.md).
 *
 *   node scripts/release.mjs [--skip-e2e]
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const skipE2e = process.argv.includes('--skip-e2e');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** run one gate; exit with its code when it fails */
function gate(/** @type {string} */ name, /** @type {string[]} */ cmd, /** @type {Record<string, string>} */ env = {}) {
  console.log(`\n▶ ${name}: ${cmd.join(' ')}`);
  const t = Date.now();
  const r = spawnSync(cmd[0], cmd.slice(1), { stdio: 'inherit', shell: false, env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error(`\n✗ ${name} failed (exit ${r.status}). Release stopped.`); process.exit(r.status || 1); }
  console.log(`✓ ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
const stop = (/** @type {string} */ why) => { console.error(`\n✗ ${why}. Release stopped.`); process.exit(1); };

// the version agrees everywhere the release workflow looks
if (!readFileSync('src/core/engine.js', 'utf8').includes(`export const VERSION = '${version}';`)) stop(`src/core/engine.js VERSION is not ${version}`);
if (!new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm').test(readFileSync('CHANGELOG.md', 'utf8'))) stop(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section`);
console.log(`✓ version ${version}: package.json, engine.js and CHANGELOG.md agree`);

gate('check', ['npm', 'run', 'check']);
gate('contract', ['npm', 'run', 'contract']);
gate('size', ['npm', 'run', 'size']);
gate('reproducible build', ['node', 'scripts/reproducible.mjs']);
const packDir = mkdtempSync(join(tmpdir(), 'mawid-pack-'));
gate('pack', ['npm', 'pack', '--pack-destination', packDir]);
gate('the packed file installs and loads', ['node', 'scripts/verify-published.mjs'], { MAWID_VERIFY_FROM: join(packDir, readdirSync(packDir)[0]) });
if (skipE2e) console.log('\n• e2e skipped (--skip-e2e): the release workflow runs it anyway');
else gate('e2e', ['npx', 'playwright', 'test', '--project=chromium', '--project=firefox', '--project=webkit', '--workers=2']);

console.log(`\nAll gates passed for ${version}. Nothing was tagged, pushed or published. When you are ready (RELEASING.md):\n` +
  `  git add -A && git commit -m "release: ${version}"\n` +
  `  git push origin main\n` +
  `  git tag -a v${version} -m "Mawid ${version}"\n` +
  `  git push origin v${version}        # starts the release workflow; it publishes after your approval`);
