// @ts-check
/**
 * Mawid site: makes sure a site published between releases shows only the released library.
 * Used by .github/workflows/site.yml, on a throwaway checkout.
 *
 * It compares the library's code with the last release tag (v1.2.3; pre-releases don't count):
 *   - no change since the tag: nothing to do, the site is built from the checkout as it is;
 *   - changed: the library, its guides, gallery, examples and showcase go back to the tag, and
 *     package.json takes the tag's version. The home page, the playground page and site/ stay.
 *
 *   node scripts/site-source.mjs           says what it would do, changes nothing
 *   node scripts/site-source.mjs --apply   does it: REPLACES those files in the working tree
 *
 * --apply refuses to run when the working tree has changes, so it can't lose work.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** a change here means the library is ahead of the release */
const LIBRARY = ['src', 'scripts/build.mjs'];
/** what then comes from the tag */
const RELEASED = [...LIBRARY, 'docs/guide', 'docs/gallery', 'examples', 'mockups', 'fixtures'];

/**
 * **PICK THE SITE'S SOURCE**
 * @param {string} root      the repository
 * @param {boolean} [apply]  replace the files; otherwise only report
 * @return {{ tag: string, version: string, ahead: boolean }}
 * @author Alaaldeen Hammad
 */
export function siteSource(root, apply = false) {
  const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const tag = git('tag', '--list', 'v*', '--merged', 'HEAD', '--sort=-version:refname').split('\n').find(t => /^v\d+\.\d+\.\d+$/.test(t));
  if (!tag) throw new Error('No release tag (v1.2.3) in this history: fetch the tags first (git fetch --tags).');
  const version = tag.slice(1);
  const ahead = git('diff', '--name-only', tag, 'HEAD', '--', ...LIBRARY) !== '';
  if (ahead && apply) {
    if (git('status', '--porcelain')) throw new Error('The working tree has changes: commit or stash them first.');
    // a path the tag doesn't have can't be restored from it; --no-overlay also removes files added since
    const paths = RELEASED.filter(p => git('ls-tree', '--name-only', tag, '--', p));
    git('restore', `--source=${tag}`, '--worktree', '--no-overlay', '--', ...paths);
    const file = join(root, 'package.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/("version":\s*")[^"]+"/, `$1${version}"`));
  }
  return { tag, version, ahead };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const apply = process.argv.includes('--apply');
  try {
    const { tag, ahead } = siteSource(fileURLToPath(new URL('..', import.meta.url)), apply);
    console.log(!ahead ? `The library has not changed since ${tag}: the site is built from this commit.`
      : `The library has changed since ${tag}: its code, guides, gallery and examples ${apply ? 'now come' : 'would come'} from ${tag}; the home page and site/ from this commit.`);
  } catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }
}
