/**
 * Mawid site configuration (VitePress). The pages are ../../docs: the same guides as on GitHub,
 * plus the gallery, the playground and the home page. The site loads the built package (dist/),
 * copied in by ../prepare.mjs.
 *
 *   MAWID_SITE_BASE   the path the site is served under (default '/'; the browser tests use /site/dist/)
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { defineConfig } from 'vitepress';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SITE, REPO, NPM, DESCRIPTIONS, pageMeta, pageHead, sitemapItems } from './seo.mjs';

const here = (/** @type {string} */ p) => fileURLToPath(new URL(p, import.meta.url));
const base = process.env.MAWID_SITE_BASE || '/';
const version = JSON.parse(readFileSync(here('../../package.json'), 'utf8')).version;
const guides = new Set(readdirSync(here('../../docs/guide')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)));

const guide = (/** @type {string} */ text, /** @type {string} */ name) => ({ text, link: `/guide/${name}` });

export default defineConfig({
  title: 'Mawid',
  titleTemplate: ':title | Mawid JavaScript scheduler',
  description: DESCRIPTIONS['index.md'],
  lang: 'en',
  base,
  srcDir: here('../../docs'),
  srcExclude: ['README.md'],
  outDir: here('../dist'),
  cacheDir: here('../.cache'),
  lastUpdated: false,
  transformPageData: pageMeta,
  transformHead: ctx => pageHead(ctx, version),
  sitemap: { hostname: SITE, transformItems: sitemapItems },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}icon.svg` }],
    ['link', { rel: 'apple-touch-icon', href: `${base}apple-touch-icon.png` }],
    ['link', { rel: 'stylesheet', href: `${base}mawid/mawid.min.css` }],
    ...['classic-card', 'transit-line', 'patient-coin'].map(t => ['link', { rel: 'stylesheet', href: `${base}mawid/themes/${t}.min.css` }])
  ],
  markdown: {
    config(md) {
      // guides name each other as `options.md`: on the site, those become links
      const plain = md.renderer.rules.code_inline;
      md.renderer.rules.code_inline = (tokens, i, opts, env, self) => {
        const m = /^([a-z-]+)\.md$/.exec(tokens[i].content);
        const html = plain ? plain(tokens, i, opts, env, self) : `<code>${md.utils.escapeHtml(tokens[i].content)}</code>`;
        return m && guides.has(m[1]) ? `<a href="${base}guide/${m[1]}.html">${html}</a>` : html;
      };
      // the gallery pages link to their demo's file, which is on GitHub and not on the site
      const open = md.renderer.rules.link_open || ((tokens, i, opts, _env, self) => self.renderToken(tokens, i, opts));
      md.renderer.rules.link_open = (tokens, i, opts, env, self) => {
        const m = /^(?:\.\/)?demos\/([\w-]+\.js)$/.exec(tokens[i].attrGet('href') || '');
        if (m) tokens[i].attrSet('href', `${REPO}/blob/main/docs/gallery/demos/${m[1]}`);
        return open(tokens, i, opts, env, self);
      };
    }
  },
  themeConfig: {
    logo: { light: '/logo-light.svg', dark: '/logo-dark.svg', alt: 'Mawid' },
    siteTitle: false,
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Gallery', link: '/gallery/' },
      { text: 'Playground', link: '/playground' },
      { text: 'Showcase', link: '/showcase/mockups/index.html', target: '_self' },
      { text: `v${version}`, link: '/guide/stability' }
    ],
    sidebar: {
      '/guide/': [
        { text: 'Start', items: [guide('Installation', 'installation'), guide('Getting started', 'getting-started'), guide('Recipes', 'recipes')] },
        { text: 'Connect', items: [guide('Providers', 'providers'), guide('Lifecycle', 'lifecycle'), guide('Plugins', 'plugins')] },
        { text: 'Reference', items: [guide('Options', 'options'), guide('API', 'api'), guide('Events', 'events'), guide('Errors', 'errors')] },
        { text: 'Look and language', items: [guide('Theming', 'theming'), guide('Localisation', 'localisation')] },
        { text: 'Quality', items: [guide('Accessibility', 'accessibility'), guide('Screen-reader testing', 'accessibility-testing'), guide('Performance', 'performance'), guide('Security', 'security'), guide('Browser support', 'browser-support'), guide('Stability', 'stability')] },
        { text: 'Help', items: [guide('Migration from dhtmlxScheduler', 'migration'), guide('Troubleshooting', 'troubleshooting')] }
      ],
      '/gallery/': [
        { text: 'Gallery', items: [{ text: 'Overview', link: '/gallery/' }] },
        { text: 'Calendar', items: [['Views', 'views'], ['Several clinics', 'multi'], ['Capacity and overbooks', 'capacity'], ['Booking and moving', 'booking'], ['Keyboard', 'keyboard'], ['Menus and cards', 'menus']].map(([text, p]) => ({ text, link: `/gallery/${p}` })) },
        { text: 'Data', items: [['A slow network', 'provider'], ['Failures and refusals', 'failures'], ['Without a screen', 'headless']].map(([text, p]) => ({ text, link: `/gallery/${p}` })) },
        { text: 'Look and language', items: [['Brand and styles', 'brand'], ['Arabic and Hijri', 'arabic'], ['A plugin', 'plugin']].map(([text, p]) => ({ text, link: `/gallery/${p}` })) },
        { text: 'Beyond clinics', items: [['Meeting rooms', 'rooms'], ['A hair salon', 'salon'], ['Sports courts', 'courts']].map(([text, p]) => ({ text, link: `/gallery/${p}` })) }
      ]
    },
    socialLinks: [{ icon: 'github', link: REPO, ariaLabel: 'GitHub' }, { icon: 'npm', link: NPM, ariaLabel: 'npm' }],
    search: { provider: 'local' },
    outline: { level: [2, 3] },
    footer: { message: 'Apache-2.0', copyright: 'Copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad' }
  },
  vite: {
    publicDir: here('../public'),
    // the pages live in ../docs, outside this package: their imports must find this package's copies
    resolve: { alias: [{ find: /^vue(\/.*)?$/, replacement: here('../node_modules/vue') + '$1' }] },
    server: { fs: { allow: [here('../..')] } }
  }
});
