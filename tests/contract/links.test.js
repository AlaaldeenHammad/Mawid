/**
 * Mawid contract: the documentation's links (R3).
 *
 *   - every guide in docs/guide is linked from docs/README.md;
 *   - every relative link in README.md, CONTRIBUTING.md and docs/ (the site's pages included) points to a file that exists,
 *     and its #anchor to a heading of that file, under both GitHub's and VitePress's heading ids
 *     (the docs are read on GitHub and on the VitePress site);
 *   - every gallery demo has its page, a sidebar entry and a line in the gallery overview (R4);
 *   - every guide named in a guide as `name.md` exists.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { ROOT, read } from './helpers.js';

/** GitHub's heading id */
const github = (/** @type {string} */ h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
/** VitePress's heading id (@mdit-vue/shared slugify) */
const vitepress = (/** @type {string} */ h) => h.trim().normalize('NFKD').replace(/[\u0300-\u036F]/g, '')
  .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, '_$1').toLowerCase();

/** heading ids of a markdown file, both flavours; code blocks are skipped, inline code marks dropped */
function anchors(/** @type {string} */ file) {
  const text = read(file).replace(/```[\s\S]*?```/g, '');
  const ids = new Set();
  for (const m of text.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const h = m[1].replace(/`/g, '');
    ids.add('gh:' + github(h));
    ids.add('vp:' + vitepress(h));
  }
  return ids;
}

const guides = readdirSync(join(ROOT, 'docs/guide')).filter(f => f.endsWith('.md')).sort();
const gallery = readdirSync(join(ROOT, 'docs/gallery')).filter(f => f.endsWith('.md')).map(f => 'docs/gallery/' + f);
const files = ['README.md', 'CONTRIBUTING.md', 'docs/README.md', 'docs/principles.md', 'docs/index.md', 'docs/playground.md', ...guides.map(g => 'docs/guide/' + g), ...gallery];

describe('documentation links', () => {
  it('docs/README.md links every guide', () => {
    const index = read('docs/README.md');
    expect(guides.filter(g => !index.includes(`(guide/${g})`))).toEqual([]);
  });

  it('every relative link and anchor resolves', () => {
    const broken = [];
    for (const f of files) {
      const text = read(f).replace(/```[\s\S]*?```/g, '');
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const href = m[1];
        if (/^[a-z]+:/i.test(href)) continue;                       // http:, mailto:
        const [path, hash] = href.split('#');
        const target = path ? normalize(join(dirname(f), path)) : f;
        if (!existsSync(join(ROOT, target))) { broken.push(`${f}: ${href} (no file)`); continue; }
        if (hash !== undefined) {
          if (statSync(join(ROOT, target)).isDirectory()) { broken.push(`${f}: ${href} (anchor on a folder)`); continue; }
          const ids = anchors(target);
          if (!ids.has('gh:' + hash) || !ids.has('vp:' + hash)) broken.push(`${f}: ${href} (anchor ${ids.has('gh:' + hash) ? 'not on VitePress' : 'missing'})`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('every gallery demo has its page, and every page its demo', () => {
    const demos = readdirSync(join(ROOT, 'docs/gallery/demos')).filter(f => f.endsWith('.js') && !f.startsWith('_') && f !== 'home.js').map(f => f.slice(0, -3)).sort();
    const pages = gallery.map(f => f.split('/').pop().slice(0, -3)).filter(n => n !== 'index').sort();
    expect(pages).toEqual(demos);
    const config = read('site/.vitepress/config.mjs');
    expect(demos.filter(d => !config.includes(`'${d}']`))).toEqual([]);              // in the sidebar
    expect(demos.filter(d => !read('docs/gallery/index.md').includes(`(${d}.md)`))).toEqual([]);   // in the overview
  });

  it('every guide a guide names exists', () => {
    const root = new Set(['CHANGELOG.md', 'ROADMAP.md', 'README.md', 'CONTRIBUTING.md']);
    const missing = [];
    for (const g of guides) {
      for (const m of read('docs/guide/' + g).matchAll(/`([a-z-]+\.md)`/g)) {
        if (!guides.includes(m[1]) && !root.has(m[1])) missing.push(`${g}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
