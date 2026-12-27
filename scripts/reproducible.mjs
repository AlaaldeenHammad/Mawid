/**
 * Mawid release check (R6): the build is reproducible. Builds twice and compares every file
 * in dist/ and types/ byte for byte; exits 1 when anything differs.
 *
 *   node scripts/reproducible.mjs                  build twice, compare
 *   node scripts/reproducible.mjs --sums <file>    also write the SHA-256 and SRI (sha384) of
 *                                                  every shipped file, for the release notes
 *
 * The release workflow runs it on the tag, so anyone can check a published version: check out
 * its tag, `npm ci`, `npm run build`, and compare with the package (or with its SHA256SUMS).
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const sumsAt = process.argv.indexOf('--sums');

/** every file under a folder, as repository-relative paths, sorted */
const walk = (/** @type {string} */ dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter(d => d.isFile()).map(d => relative(root, join(d.parentPath, d.name))).sort();

/** path → SHA-256 of every built file */
function build() {
  execFileSync('node', ['scripts/build.mjs'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  return new Map([...walk(join(root, 'dist')), ...walk(join(root, 'types'))].map(f => [f, createHash('sha256').update(readFileSync(join(root, f))).digest('hex')]));
}

const a = build(), b = build();
const diff = [...new Set([...a.keys(), ...b.keys()])].filter(f => a.get(f) !== b.get(f));
if (diff.length) {
  console.error(`✗ Not reproducible: ${diff.length} file(s) differ between two builds:\n  ${diff.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ Reproducible: two builds gave the same ${a.size} files (dist/ and types/).`);

if (sumsAt > 0) {
  const out = process.argv[sumsAt + 1];
  if (!out) { console.error('--sums needs a file name'); process.exit(2); }
  const lines = [...a].filter(([f]) => f.startsWith('dist/') && !f.endsWith('.map')).map(([f, h]) => {
    const sri = 'sha384-' + createHash('sha384').update(readFileSync(join(root, f))).digest('base64');
    return `${h}  ${f}  ${sri}`;
  });
  writeFileSync(out, lines.join('\n') + '\n');
  console.log(`  SHA-256 and SRI of ${lines.length} files written to ${out}`);
}
