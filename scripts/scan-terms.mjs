// @ts-check
/**
 * Mawid scheduler: term scan. Fails when a file of the repository contains a banned term
 * (names of private systems, organisations or hosts that must not appear in the library).
 *
 * The list of terms is kept outside the repository, so the library never lists the names it
 * guards against. Give it with `--terms <file>` or `MAWID_SCAN_TERMS_FILE`; without one the scan
 * is skipped (exit 0) and says so.
 *
 * Terms file, one entry per line, `#` starts a comment:
 *   <regex>      a banned term (JavaScript regex, matched case-insensitively)
 *   !<regex>     an allowed line: a line matching it is not reported (for temporary exceptions)
 *
 * Scans every tracked file and every new file that git does not ignore; binary files are skipped.
 * Usage: node scripts/scan-terms.mjs [--terms <file>]   (npm run scan)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const at = process.argv.indexOf('--terms');
const termsFile = at > 0 ? process.argv[at + 1] : process.env.MAWID_SCAN_TERMS_FILE;
if (!termsFile) {
  console.log('Term scan skipped: no terms file (give --terms <file> or set MAWID_SCAN_TERMS_FILE).');
  process.exit(0);
}
if (!existsSync(termsFile)) { console.error(`Term scan: no such file: ${termsFile}`); process.exit(2); }

/** @type {RegExp[]} */ const banned = [];
/** @type {RegExp[]} */ const allowed = [];
for (const raw of readFileSync(termsFile, 'utf8').split('\n')) {
  const line = raw.replace(/(^|\s)#.*$/, '').trim();
  if (!line) continue;
  if (line.startsWith('!')) allowed.push(new RegExp(line.slice(1), 'i'));
  else banned.push(new RegExp(line, 'i'));
}
if (!banned.length) { console.error('Term scan: the terms file lists no terms.'); process.exit(2); }

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' })
  .split('\0').filter(f => f && existsSync(f));

let hits = 0, scanned = 0;
for (const file of files) {
  const buf = readFileSync(file);
  if (buf.includes(0)) continue;                                  // binary (images)
  scanned++;
  const lines = buf.toString('utf8').split('\n');
  lines.forEach((text, i) => {
    if (allowed.some(a => a.test(text))) return;
    for (const re of banned) {
      const m = text.match(re);
      if (m) { hits++; console.log(`${file}:${i + 1}: "${m[0]}"  ${text.trim().slice(0, 140)}`); break; }
    }
  });
}
if (hits) { console.error(`\n✗ Term scan: ${hits} line(s) with a banned term in ${scanned} files.`); process.exit(1); }
console.log(`✓ Term scan: ${scanned} files, no banned terms (${banned.length} terms, ${allowed.length} allowed-line rules).`);
