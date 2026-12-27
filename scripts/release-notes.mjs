/**
 * Mawid release notes (R6): prints the CHANGELOG.md section of a version, for the GitHub
 * Release, with how to install it and how to check the files.
 *
 *   node scripts/release-notes.mjs 0.10.0 > notes.md
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync } from 'node:fs';

const version = process.argv[2];
if (!version) { console.error('usage: node scripts/release-notes.mjs <version>'); process.exit(2); }
const log = readFileSync('CHANGELOG.md', 'utf8');
const start = log.search(new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\]`, 'm'));
if (start < 0) { console.error(`CHANGELOG.md has no section for ${version}`); process.exit(1); }
const rest = log.slice(start);
const next = rest.slice(1).search(/^## /m);
const section = (next < 0 ? rest : rest.slice(0, next + 1)).replace(/^## .*\n+/, '').trim();

const pkg = '@alaaldeen.hammad/mawid';
process.stdout.write(`${section}

## Install

\`\`\`bash
npm install ${pkg}@${version}
\`\`\`

From a CDN: \`https://cdn.jsdelivr.net/npm/${pkg}@${version}/dist/mawid.esm.min.js\` (and \`dist/mawid.min.css\`). See \`docs/guide/installation.md\`.

## Check the files

The package on npm was built and published by this repository's release workflow from tag \`v${version}\`, with [provenance](https://docs.npmjs.com/generating-provenance-statements): \`npm audit signatures\` checks it. \`SHA256SUMS.txt\` lists each file's SHA-256 and its SRI hash for \`<script integrity>\`. The build is reproducible: check out the tag, \`npm ci\`, \`npm run build\`, and compare.
`);
