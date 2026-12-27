// @ts-check
/**
 * Mawid site: what search engines and link previews read. One description per page, the home
 * page's title, canonical addresses, social tags, structured data and the sitemap's contents.
 *
 * The descriptions live here and not in the pages: GitHub shows a page's front matter as a table.
 * A page without a description stops the build. ../check.mjs checks the result.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

/** the public address, with its trailing slash. Canonical addresses use it whatever path a build is served under */
export const SITE = 'https://alaaldeenhammad.github.io/Mawid/';
export const REPO = 'https://github.com/AlaaldeenHammad/Mawid';
export const NPM = 'https://www.npmjs.com/package/@alaaldeen.hammad/mawid';

export const HOME_TITLE = 'Mawid: JavaScript appointment scheduler and booking calendar';
/** pages that stay on the site but out of search results */
export const HIDDEN = new Set(['principles.md']);

/** @type {Record<string, string>} page (relative to docs/) → its description, 50 to 160 characters */
export const DESCRIPTIONS = {
  'index.md': 'Open-source JavaScript scheduler for appointments and bookings: resources side by side, capacity per slot, drag and drop, Arabic and RTL. No dependencies.',
  'playground.md': 'Edit Mawid calendar code in the browser, run it in a sandbox, and share it as a link. Nothing to install.',
  'principles.md': 'The rules behind Mawid: familiar scheduling workflows, a generic core, and domain rules supplied by the application.',

  'guide/installation.md': 'Install the Mawid JavaScript scheduler from npm or a CDN, with a plain script tag, or offline. TypeScript types are included.',
  'guide/getting-started.md': 'Build an appointment calendar in plain JavaScript, step by step: resources, opening hours, appointments, and booking by click or drag.',
  'guide/recipes.md': 'Short, tested answers for a JavaScript booking calendar: blocked time, read-only mode, confirmations, custom fields, menus and undo.',
  'guide/providers.md': 'Connect a Mawid calendar to your server: load appointments by resource and day, cache them, save changes, and handle failures.',
  'guide/lifecycle.md': 'Create, update and destroy a Mawid calendar, run several on one page, and use it inside React, Vue and Angular components.',
  'guide/plugins.md': 'Add features to a Mawid calendar without changing the library: how a plugin is written, installed and removed, with an example.',
  'guide/options.md': 'Every Mawid option with its default, what it accepts, and whether it can change while the calendar is running.',
  'guide/api.md': 'The Mawid API: the exports, every method of a calendar instance, the headless engine, and the full keyboard map.',
  'guide/events.md': 'Every event a Mawid calendar sends, with its arguments, and the events a listener can veto.',
  'guide/errors.md': 'Mawid error and warning codes: what each one means, when it is reported, and what to do about it.',
  'guide/theming.md': 'Theme a JavaScript scheduler with one accent colour or CSS custom properties: light, dark and four appointment styles.',
  'guide/localisation.md': 'Languages for the scheduler: English and Arabic included, right-to-left layout, Arabic-Indic digits, Hijri dates, and adding your own.',
  'guide/accessibility.md': 'What the Mawid scheduler does for keyboard and screen-reader users, what your application must do, and the known limits.',
  'guide/accessibility-testing.md': 'A manual test script for the Mawid scheduler with NVDA, VoiceOver, TalkBack and Orca: the steps and what to record.',
  'guide/performance.md': 'Measured numbers for the Mawid scheduler: first render, several resources, dragging and paging, how they are taken, and what a host can do.',
  'guide/security.md': 'How Mawid keeps a page safe: escaped text, no eval, a strict Content-Security-Policy, and what your application must still check.',
  'guide/browser-support.md': 'Browsers Mawid supports: Chrome and Edge 111, Firefox 114, Safari 16.4 and later. Why these versions, what is tested, and touch.',
  'guide/stability.md': 'What a Mawid version number promises, which parts are public API, and how options and methods are deprecated.',
  'guide/migration.md': 'Move from dhtmlxScheduler to Mawid, an open-source scheduler: an API map, a worked port, the pitfalls and a checklist.',
  'guide/troubleshooting.md': 'Common problems with a Mawid calendar, by symptom: the cause, the fix, and how to turn on debugging.',

  'gallery/index.md': 'Live examples of a JavaScript scheduler, each with its code: capacity, drag and drop, keyboard, Arabic, meeting rooms, a salon and courts.',
  'gallery/views.md': 'Live example: day, work week and week time grids in a JavaScript scheduler, with the work week set to your own days.',
  'gallery/multi.md': 'Live example: several resources side by side for one day, with a searchable panel that adds and removes columns.',
  'gallery/capacity.md': 'Live example: a booking calendar with places per slot, a daily overbook limit, blocked time and cancelled visits that do not count.',
  'gallery/booking.md': 'Live example: book by stretching over free slots, drag and drop to move an appointment, resize it, and undo.',
  'gallery/keyboard.md': 'Live example: a scheduler you can use from the keyboard, with a slot cursor and keys to book, step through and delete appointments.',
  'gallery/menus.md': 'Live example: quick actions, right-click and long-press menus with your own items, and your own hover cards.',
  'gallery/provider.md': 'Live example: a calendar on a slow network that loads day by day, caches what it has seen and cancels what you left.',
  'gallery/failures.md': 'Live example: what users see when a load fails or the server refuses a change, with Retry and the server’s own message.',
  'gallery/headless.md': 'Live example: check capacity and find the next free slot with no calendar on screen, in Node, a worker or your tests.',
  'gallery/brand.md': 'Live example: theme a whole calendar from one accent colour, in light and dark, with four appointment styles.',
  'gallery/arabic.md': 'Live example: an Arabic, right-to-left JavaScript scheduler with Arabic-Indic digits and Hijri dates under the Gregorian ones.',
  'gallery/plugin.md': 'Live example: a small plugin that remembers the calendar’s view and mode after the page is reloaded.',
  'gallery/rooms.md': 'Live example: a meeting room booking calendar in JavaScript, with rooms side by side and 30-minute slots, Monday to Friday.',
  'gallery/salon.md': 'Live example: a hair salon booking calendar with stylists side by side, services, colours and lunch breaks.',
  'gallery/courts.md': 'Live example: a sports court booking calendar with hourly slots, a court shared by two groups, and maintenance time.'
};

/**
 * **A PAGE'S PUBLIC ADDRESS**
 * @param {string} page  'guide/options.md'
 * @return {string}
 * @author Alaaldeen Hammad
 */
export const addressOf = page => SITE + page.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html');

/**
 * **TITLE AND DESCRIPTION OF A PAGE** (VitePress's transformPageData)
 * @param {{ relativePath: string }} pageData
 * @return {Record<string, any>}
 * @author Alaaldeen Hammad
 */
export function pageMeta({ relativePath: page }) {
  if (page === '404.md') return {};
  const description = DESCRIPTIONS[page];
  if (!description) throw new Error(`${page} has no description: add one to site/.vitepress/seo.mjs`);
  return page === 'index.md' ? { title: HOME_TITLE, titleTemplate: false, description } : { description };
}

/**
 * **HEAD TAGS OF A PAGE** (VitePress's transformHead)
 * @param {{ page: string, title: string, description: string }} ctx
 * @param {string} version  the library's version
 * @return {any[]}
 * @author Alaaldeen Hammad
 */
export function pageHead({ page, title, description }, version) {
  if (page === '404.md' || HIDDEN.has(page)) return [['meta', { name: 'robots', content: 'noindex' }]];
  const url = addressOf(page);
  const og = { type: page === 'index.md' ? 'website' : 'article', site_name: 'Mawid', locale: 'en', title, description, url };
  /** @type {any[]} */
  const head = [
    ['link', { rel: 'canonical', href: url }],
    ...Object.entries(og).map(([k, content]) => ['meta', { property: `og:${k}`, content }]),
    ['meta', { property: 'og:image', content: SITE + 'social.png' }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { property: 'og:image:alt', content: 'Mawid: a calendar with four clinics side by side, under the words JavaScript scheduler for appointments and bookings' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }]
  ];
  if (page === 'index.md') head.push(['script', { type: 'application/ld+json' }, JSON.stringify(structuredData(version))]);
  return head;
}

/** what the home page describes, in schema.org terms: facts only, no ratings (@param {string} version) */
const structuredData = version => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': SITE + '#site', url: SITE, name: 'Mawid', alternateName: 'موعد', inLanguage: 'en' },
    {
      '@type': 'SoftwareSourceCode', '@id': SITE + '#library', name: 'Mawid', alternateName: 'موعد', url: SITE, description: DESCRIPTIONS['index.md'],
      codeRepository: REPO, sameAs: [REPO, NPM], programmingLanguage: 'JavaScript', runtimePlatform: 'Web browser', version,
      license: 'https://www.apache.org/licenses/LICENSE-2.0', author: { '@type': 'Person', name: 'Alaaldeen Hammad', url: 'https://github.com/AlaaldeenHammad' }
    }
  ]
});

/**
 * **THE SITEMAP'S PAGES** (transformItems): everything but the hidden pages
 * @template {{ url: string }} T
 * @param {T[]} items
 * @return {T[]}
 * @author Alaaldeen Hammad
 */
export const sitemapItems = items => items.filter(i => ![...HIDDEN].some(p => i.url === p.replace(/\.md$/, '.html')));
