/**
 * Mawid contract tests: shared helpers (paths, the generated types, the guides).
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// npm scripts run from the repository root (import.meta.url is not a file URL under happy-dom)
export const ROOT = process.cwd();
export const read = (/** @type {string} */ p) => readFileSync(join(ROOT, p), 'utf8');
export const pkg = JSON.parse(read('package.json'));
export const built = () => existsSync(join(ROOT, 'dist/mawid.esm.js')) && existsSync(join(ROOT, 'types/types.d.ts'));

/**
 * property names of an object type in types/types.d.ts (`export type Name = { a: …; b?: … }`)
 * @param {string} name
 * @return {string[]}
 */
export function typeKeys(name) {
  const src = read('types/types.d.ts');
  const start = src.indexOf(`export type ${name} = {`);
  if (start < 0) throw new Error(`type ${name} not found`);
  // walk to the matching brace, collecting top-level property names
  let depth = 0, i = src.indexOf('{', start), line = '';
  const keys = [];
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') { depth++; if (depth === 1) { line = ''; continue; } }
    if (ch === '}') { depth--; if (depth === 0) break; }
    if (depth === 1) {
      if (ch === '\n') {
        const m = line.match(/^\s*(?:readonly\s+)?(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))\??\s*:/);
        if (m) keys.push(m[1] || m[2] || m[3]);
        line = '';
      } else line += ch;
    }
  }
  return keys;
}

/** every guide: [file, text] */
export const guides = () => readdirSync(join(ROOT, 'docs/guide')).filter(f => f.endsWith('.md')).map(f => [f, read('docs/guide/' + f)]);

/**
 * the runnable code blocks of a guide (```js; ```js norun is skipped)
 * @param {string} text
 * @return {string[]}
 */
export function runnableBlocks(text) {
  return [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(m => m[1]);
}
