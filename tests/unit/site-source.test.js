/**
 * scripts/site-source.mjs: a site published between releases shows only the released library.
 * Runs on a small throwaway repository.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { siteSource } from '../../scripts/site-source.mjs';

let root = '';
const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8' });
const read = f => readFileSync(join(root, f), 'utf8');
function commit(files) {
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  git('add', '-A'); git('commit', '-qm', 'x');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mawid-site-'));
  git('init', '-q');
  commit({ 'package.json': '{ "version": "0.10.0" }', 'src/a.js': 'old', 'docs/guide/options.md': 'old guide', 'docs/index.md': 'old home', 'site/x': 'old site' });
  git('tag', 'v0.9.0'); git('tag', 'v0.10.0');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('siteSource', () => {
  it('leaves everything alone when the library is as released', () => {
    commit({ 'docs/guide/options.md': 'typo fixed', 'docs/index.md': 'new home' });
    expect(siteSource(root, true)).toEqual({ tag: 'v0.10.0', version: '0.10.0', ahead: false });   // not v0.9.0: versions, not text
    expect(read('docs/guide/options.md')).toBe('typo fixed');
  });

  it('takes the library and its guides from the tag when the library is ahead', () => {
    commit({ 'package.json': '{ "version": "0.11.0" }', 'src/a.js': 'new', 'src/b.js': 'added', 'docs/guide/options.md': 'new option', 'docs/guide/extra.md': 'added', 'docs/index.md': 'new home', 'site/x': 'new site' });
    git('tag', 'v0.11.0-rc.1');                                                                    // a pre-release is not the release
    expect(siteSource(root)).toMatchObject({ tag: 'v0.10.0', ahead: true });
    expect(read('src/a.js')).toBe('new');                                                          // without apply, only a report
    siteSource(root, true);
    expect([read('src/a.js'), read('docs/guide/options.md'), JSON.parse(read('package.json')).version]).toEqual(['old', 'old guide', '0.10.0']);
    expect([existsSync(join(root, 'src/b.js')), existsSync(join(root, 'docs/guide/extra.md'))]).toEqual([false, false]);
    expect([read('docs/index.md'), read('site/x')]).toEqual(['new home', 'new site']);
  });

  it('never replaces uncommitted work, and needs a release tag', () => {
    commit({ 'src/a.js': 'new' });
    writeFileSync(join(root, 'src/a.js'), 'unsaved');
    expect(() => siteSource(root, true)).toThrow(/commit or stash/);
    expect(read('src/a.js')).toBe('unsaved');
    git('tag', '-d', 'v0.10.0', 'v0.9.0');
    expect(() => siteSource(root)).toThrow(/No release tag/);
  });
});
