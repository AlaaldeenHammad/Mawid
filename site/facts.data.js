// @ts-check
/**
 * Mawid site: the numbers on the home page, taken from the build the site ships, so they can't go stale.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const kb = (/** @type {string} */ f) => Math.round(gzipSync(readFileSync(new URL(`../dist/${f}`, import.meta.url)), { level: 9 }).length / 1024);
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export default { load: () => ({ js: kb('mawid.esm.min.js'), css: kb('mawid.min.css'), version }) };
