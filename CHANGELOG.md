# Changelog

All notable changes to Mawid. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.10.2] - 2026-12-30

The copyright notice names Electronic Health Solutions (EHS) and Alaaldeen Hammad. Nothing in the library behaves differently from 0.10.1.

### Changed
- **Copyright notice:** it now names Electronic Health Solutions (EHS) and Alaaldeen Hammad, in `LICENSE`, `NOTICE`, the package and the built files. The licence is still Apache-2.0, with the same terms.

### Site and tooling
- **Mawid has a logo:** a grid of slots next to the name in Arabic and English. It is on the README, the site (light and dark), the showcase, the browser tab, phone home screens and the social preview image.

## [0.10.1] - 2026-12-28

Fixes for references, Hijri dates and language codes. Nothing to change in a host's code, unless it registered a regional or private code and relied on getting English for the strings it left out.

### Fixed
- **An appointment without a reference no longer shows the empty label** ("HRN" in English). The spoken label was already right.
- **Private language codes keep their calendar and digits.** With a code such as `ar-x-clinic`, Hijri dates were written as Gregorian ones in the day headers, the title and the mini calendar, and a language without its own day names lost Arabic-Indic digits. `date.hijri()` had the same fault in its month name, and threw for a locale with its own extension (`ar-JO-u-nu-arab`).
- **Wording registered for a code with capitals is no longer ignored.** `locales.register('ar-JO', …)` had no effect; codes now ignore case, and `locales.codes()` lists them in lower case.
- **A regional or private code starts from its own language, not from English:** `ar-JO` and `ar-x-clinic` take the Arabic strings, names and direction you don't give. Packs that already copy `...locales.pack('ar')` work as before.

### Documentation
- `docs/guide/localisation.md`: how to give one calendar its own words with a private code.

### Site and tooling
- **A new home page** with four live calendars on the built package: resources side by side (a clinic, meeting rooms, a salon, courts), capacity, Arabic with Hijri dates, and themes, where the accent colours the page too. The site has Mawid's own mark, colours and fonts, served from the site.
- A social preview image drawn from the real calendar (`site/social.mjs`). The README, the npm description and the keywords say what Mawid is in the words people search for.
- **The site can be published between releases**: `.github/workflows/site.yml`, started by hand. It always shows the released library (`scripts/site-source.mjs`; `RELEASING.md`, part C).
- **Search engines and link previews:** each page has its own title and description, a canonical address and social tags; the home page has structured data; the site has a sitemap (`site/.vitepress/seo.mjs`).
- Every site build now checks its links, anchors, titles and sitemap (`site/check.mjs`).
- Fixed: the **Showcase** link in the navigation, and each gallery page's link to its demo's code, led to a missing page.

## [0.10.0] - 2026-12-27

The first public release, on npm with provenance (`@alaaldeen.hammad/mawid`). Mawid stays below 1.0 until a production pilot has run (`ROADMAP.md`): a minor version can still break things, and every break is listed here.

### Changed (breaking)
- **Option names are camelCase** (`firstHour`, `slotHeight`, `enableMultiMode`, … 17 in all). The snake_case names stay as permanent aliases in `create()`, `set()`, `get()` and the types; `set()` and the `configChange` event report the camelCase name (`docs/guide/options.md`, Snake-case names).
- **The namespaces hold only their documented members** (API freeze): `date`, `layout`, `modes` (`SINGLE`, `MULTI`) and `capsules`. Internal helpers such as `modes.createController`, `modes.normalizeConfig`, `capsules.sizeClass` and `date.intl` are no longer exported (`docs/guide/api.md`).
- **Mawid's markup carries its inline styles in `data-s`**, applied from script, so a strict Content-Security-Policy no longer breaks the calendar. A custom view that inserts `capsules.render()` output calls the new `capsules.applyStyles(el)`.

### Changed
- **The showcase runs on the built package** (`dist/`), as a host loads it; it was on `src/`.
- **The README is for users:** what Mawid is, install, an example, features, browser support and the guides. The contributor content moved to `CONTRIBUTING.md`.
- The build names its browser targets (Chrome and Edge 111, Firefox 114, Safari 16.4), the versions the CSS needs, so a Vite upgrade can't move them. The output is unchanged.
- **Licence: Apache-2.0** (was proprietary). `LICENSE` holds the Apache License 2.0, `NOTICE` the copyright (2026 Alaaldeen Hammad); every file header and the build banner say `@license Apache-2.0`.
- **Package name: `@alaaldeen.hammad/mawid`** (was `@alaaldeenhammad/mawid`). Update imports: `import { create } from '@alaaldeen.hammad/mawid'`. Still `private` until the first public release.
- **Standalone library.** Documents, benchmarks and tests written for one host application left the repository: the build-phase notes, the comparison with dhtmlxScheduler's assets and counts, and the frozen design mockups. Comments, examples and tests use neutral wording. The demo brand presets are now Navy, Slate and Ocean. `docs/principles.md` is generic; `ROADMAP.md` is new.
- The keyboard map is now in `docs/guide/api.md`.
- `npm run bench` runs the Mawid harness by default; `npm run size` no longer compares legacy assets.

### Added
- **Published on npm (R6)**, from a tag by `.github/workflows/release.yml`, with provenance, after every check and the owner's approval. Each GitHub Release carries the package file, `SHA256SUMS.txt` with SRI hashes, and an SBOM; afterwards CI installs the version from npm and loads it from jsDelivr and unpkg (`scripts/verify-published.mjs`, `tests/e2e/cdn.spec.js`). The build is reproducible: `scripts/reproducible.mjs` builds twice and compares. The site goes to GitHub Pages.
- `installation.md`: a CDN section (pinned versions, SRI); the tarball route is now for offline builds. `RELEASING.md`, `SECURITY.md`, issue forms and a pull request template.
- **CI on GitHub Actions** (`.github/workflows/ci.yml`): types, unit and DOM tests with coverage, contract tests, build, size and package contents on Node 22 and 24; browser tests in Chromium, Firefox and **WebKit** in Playwright's container; `npm audit` and a CycloneDX SBOM; the term scan when the `MAWID_SCAN_TERMS` secret is set. Actions are pinned by commit hash. Dependabot updates the dev tools and actions weekly.
- **Self-contained browser tests:** `scripts/serve.mjs` (no dependencies) serves the repository; Playwright and the bench start it by themselves, so no web server is needed. `npm run serve` runs it alone.
- Screenshot baselines are made in CI's container (`.github/workflows/snapshots.yml`, run by hand); locally the screenshot tests run only with `MAWID_SCREENSHOTS=1`.
- `npm run scan`: fails when a file contains a banned term. The term list is kept outside the repository (`MAWID_SCAN_TERMS_FILE`); without it the scan is skipped.
- `docs/guide/stability.md`: what semver covers, what is internal, and the deprecation policy; error code `E_DEPRECATED` (reserved).
- `docs/guide/security.md`: escaping, the Content-Security-Policy, links, network and storage.
- `tests/e2e/csp.spec.js`: the built package under a strict CSP in three browsers, failing on any violation.
- **Docs for newcomers (R3):** new guides `installation.md` (npm, plain `<script>`, a tarball before npm, TypeScript), `lifecycle.md` (from `create()` to `destroy()`, several calendars, React and Vue), `plugins.md`, `localisation.md`, `accessibility.md`, `browser-support.md`, `recipes.md` (11 recipes) and `troubleshooting.md`. `migration.md` gains templates and the lightbox, a worked before-and-after port, pitfalls and a checklist. `docs/README.md` gives a reading order.
- `examples/plugins/remember-view.js`: an example plugin that restores the view, mode and clinics after a reload, with its tests.
- `CONTRIBUTING.md`: the repository's layout, commands and rules for changes (moved out of the README).
- **The documentation site (R4):** VitePress (`site/`, its own lockfile; `npm run site:dev`, `npm run site:build`) over the same `docs/`. A home page with a live calendar; a **gallery** of 15 demos, each page running one file of `docs/gallery/demos/` on the built package and showing that file as its code, including three beyond clinics (meeting rooms, a hair salon, sports courts) with their own wording; a **playground** (CodeMirror) whose preview runs in a scripts-only sandbox, with links that carry the code; the showcase. CI builds the site and keeps it as an artifact.
- `lifecycle.md`: Angular, next to React and Vue.
- Tests: `tests/e2e/site.spec.js` (every demo runs without errors on `dist/`, guide links, the playground's run, share and sandbox, the showcase, axe), and the link test covers the site's pages and checks each demo has its page.
- Tests: every guide is linked from `docs/README.md`, and every relative link and `#anchor` in the docs resolves on GitHub and on VitePress (`tests/contract/links.test.js`); every shipped language pack has every English entry (`tests/unit/i18n.test.js`); the new guides' examples run and print what they say.

- **Debug mode (R5):** `dev: true` now also checks the setup one second after `create()` (the CSS isn't loaded, the calendar has no height) and adds `mawid:load` and `mawid:paint` measures to the browser's performance timeline. `dev: 'trace'` also logs every event in order and names the handler that vetoed a before-event. See `troubleshooting.md`, Debugging.
- **Error code `E_SETUP`** (warning): the host's setup looks wrong and Mawid carries on. Raised without `dev` for a second calendar created in an element that still holds one, and for appointments the provider returned for resources it wasn't asked for, which were dropped silently before (`stray`, `query`).
- **React, Vue and Angular apps** (`examples/frameworks/`): React 19, Vue 3.5 and Angular 22, each built with its own tools. CI packs the library, installs the packed file into each, builds them, and tests them in three browsers (`tests/e2e/frameworks.spec.js`): draw, theme, booking through the app, unmount and mount again, no errors or warnings. The snippets in `lifecycle.md` come from them; the Angular one now uses signal inputs.
- **Accessibility (R5):** Windows high-contrast styles (`forced-colors`): appointments framed, the slot cursor and focus outlined in Highlight, chosen options highlighted, blocked, full and failed time patterned. Today's column is named "…, Today". `docs/guide/accessibility-testing.md`: the manual screen-reader script for each release.
- `tests/e2e/a11y.spec.js`: accessibility-tree snapshots of the calendar, its menus and the slot cursor; announcements; focus after a delete; high contrast (Chromium, Firefox); 320 and 640 pixels wide (400% and 200% zoom); axe in each state.
- **Performance (R5):** `docs/guide/performance.md` (the scenarios, the numbers on the reference machine, what a host can do); `npm run bench:smoke` checks `bench/budgets.json` (exact counts, and times at about 2.5 to 3× the reference), and CI runs it on every change.

### Fixed
- **`require('@alaaldeen.hammad/mawid')` returned an empty object.** The package is an ES module package, so Node read the UMD file as an ES module. `require()` now gets `dist/mawid.cjs` (`/min`: `dist/mawid.min.cjs`), the same UMD under a CommonJS name; `main` points to it.
- **Focus after a delete:** deleting an appointment with Delete, or from its menu, left keyboard focus on the page body. It now moves to the slot cursor where the appointment was.
- **Keyboard in Firefox:** Enter right after moving the slot cursor opened the slot's menu and closed it again (the grid's smooth scroll was still running). The cursor now scrolls into view at once, and a scroll that closes the menu returns focus to what opened it.
- **A refused save announces the server's reason** (`error.userMessage`), as the toast shows it. Screen readers heard only "The change couldn't be saved".
- **Screen readers:** a menu item no longer reads its shortcut as part of its name ("Delete appointment", not "… Del"); the "/" hint by the clinic search and the time-now tag inside a day aren't read out. Shortcuts are `aria-keyshortcuts`.
- **320-pixel screens:** the mode switch was 7 pixels wider than the calendar.
- **Benchmark:** the drag scenario dragged a referral, which is locked, so it timed a refusal; it now drags a movable appointment to a free slot and checks that it moved.
- **Docs:** `defaultSelection` is called with the working clinic's id, not the resource list (`options.md`, `MawidOptions`).
- **`locales.register()` with a new language no longer copies the English day and month names.** A French pack without names showed "Sunday, 20 December"; now the browser writes them in that language (`Intl`), as the pack documentation always said. Packs that give their own names, and overrides of `en` and `ar`, are unchanged.
- **Docs:** custom fields on an event are kept on the event as they are, not on `data` (`migration.md`, `MawidEvent`). Epoch numbers are read as a UTC clock and zoned strings are refused; `getting-started.md` said both were simply accepted. The link to the snake-case names in `options.md` didn't work on GitHub.
- **The ESM bundle is fully minified:** Vite kept the whitespace of ES library builds, so `mawid.esm.min.js` was 53.7 KB gzip; it is now 48.8 KB, with the licence banner kept.
- **Resource links:** only `http(s)` and relative URLs become the clinic panel's "open in a new tab" link; `javascript:` and other schemes are dropped.
- **Drags, autoscroll and redraws no longer stop when the browser stops running animation frames.** Headless WebKit stops them during a pointer drag (found in CI): the ghost appeared but never followed the pointer, the grid didn't scroll near its edge, and the redraw after a drop waited. Work that waits for the next frame now also runs after 32 ms if no frame has come (`requestFrame` in `src/render/dom.js`, used by the render scheduler and the pointer router). Where frames run on time nothing changes.
- **A drop right after the last pointer move lands where the pointer is.** Releasing before the next frame saved the position of the frame before (seen as a move that didn't happen, in WebKit).
- **The slot card no longer covers the slot under the pointer.** When a column is as wide as the window (one clinic, day view), there is no room beside it: the card went to the window edge, over the slot, and took the next press (a stretch did not start). It now opens below the slot, or above it near the bottom.
- **A menu or card no longer closes the moment it opens.** WebKit can deliver the scroll event for an earlier jump (`setView`, `scrollToTime`) after a pop-up has opened; a scroll now closes pop-ups only if the grid really moved since they opened.
- The accessibility tests read final colours: they wait for transitions to end, then run axe with transitions off (WebKit can hold a transition at its first colour when it pauses its frames under load).
- Showcase tour: the booking step waits until the slot is really in view before opening its menu (it counted frames, which a busy browser can pause).
- The `api.md` example (and its contract test) depended on today's date: since 2026-12-21, `findFree` refused the example's slots as past and returned `null`. The example now sets `now`, and the docs-example tests pin the clock.

## [0.9.2] - 2026-12-16

### Fixed
- One invalid record from the provider (an appointment or timespan whose end isn't after its start, or without an id) no longer fails the whole load. It is skipped, the rest of the range is shown, and one `warning` per load reports it: code `E_EVENT_INVALID`, with `skipped` (`[{ error, input }]`) and `query`. Found on real clinic data, where some appointments come with start = end. Records the host adds itself (`cal.events.add`) still throw.
- Clinic panel: a clinic's short name on the highlighted current-clinic row had 4:1 contrast; it now uses `ink-2` (4.5:1 or more).

### Added
- `mockups/index.html` is now the management showcase, built on the live library (`src/`): settings for every demo option, a 12-step guided tour, a bilingual synthetic hospital (`mockups/showcase-data.js`, 12 or 62 clinics) and a network switch to show failure handling; `tests/e2e/showcase.spec.js` keeps it in step. The frozen mockup moved to `mockups/design-reference.html`.

## [0.9.1] - 2026-12-16

### Added
- Option `appointment_creation_mode`: `'drawer'` (default, as before) or `'modal'`. `createRequest`'s `ctx.open(form)` shows the host's booking form there and removes the draft when it closes. One frame for both: same handle, actions, events, focus handling and keys; the modal is centred (a bottom sheet under 600 px) and animates in and out.
- `drawer.open()` options `presentation` (`'drawer'`, `'modal'`), `purpose` (`'create'` follows `appointment_creation_mode`) and `confirmDiscard`; handle members `setDirty`, `isDirty`, `presentation`.
- Unsaved changes: typing in a form marks it changed; closing it then by the close button, Esc, the scrim or `close('cancel')` asks "Discard changes?" (Keep editing / Discard) inside the frame. English and Arabic strings.
- Option `capacity_mode`: `'enforce'` (default) or `'hint'`, where capacity is counted and shown but never refused (a full slot reads as an overbook). For hosts whose server decides capacity.
- `capacity.overbookPerDay: Infinity` means no daily overbook limit; the day chip and slot card then show the count alone ("OB 2").

### Fixed
- The "now" pill (`now_style: 'line'`) took the time scale's grey text on its amber background (1.69:1); it has its own dark text again.
- The drawer now animates out when it closes (it used to vanish at once).

## [0.9.0] - 2026-12-15

First packaged version (Phase 6). Private; not published.

### Added
- Builds: `dist/mawid.esm.js` / `.min.js` (ES module), `dist/mawid.umd.js` / `.min.js` (`window.Mawid`), source maps, `mawid.css` / `.min.css`, `themes/*.css` / `.min.css`.
- Public types: `src/types.js` (JSDoc) → `types/*.d.ts`; `create()` returns `MawidInstance`, `createEngine()` returns `MawidEngine`; `MawidOptions`, `Provider`, `MawidEventMap` and the rest are exported.
- `package.json`: `exports` map (`.`, `./min`, `./css`, `./themes/*`), `types`, `sideEffects`, `files`.
- Guides in `docs/guide/`: getting started, options, API, events, providers, theming, migration from dhtmlxScheduler, errors. Every `js` example runs in the tests.
- Contract tests (`npm run contract`): exports (ESM = UMD), instance members = types, options and events = types, docs cover everything with matching defaults, a strict TypeScript consumer, and the package file list.
- `npm run release`: every gate in order; prints the tag and push commands, never runs them.
- `CODES.E_HANDLER` (already raised when a host function throws; now listed).

### Changed
- `version` is `0.9.0`; the size gate measures the shipped `dist/` files and fails over budget.
- The examples load `dist/mawid.esm.min.js`.


### Added
- Phase 5 data and reliability (2026-12-15):
  - Load state per resource-day (`none`, `loading`, `loaded`, `failed`): `dayState()`, `failures()`, `retry()`; `load` and `loadError` carry `keys`.
  - Option `loading` `{ timeout, retry, retryDelay }` (defaults 30 s, 1, 1 s): a load that doesn't answer is cancelled with `E_LOAD_TIMEOUT`; failed loads are tried again (`warning` `W_LOAD_RETRY`); a failed request cancels its sibling. Saves are never retried.
  - Nothing is booked on days still loading or failed (`check()` reasons `notLoaded`, `loadFailed`; `findFree()` returns `null`); an appointment with a pending save can't be changed again (reason `pending`).
  - Failure UI: one sticky message with Retry that closes itself on recovery, hatched failed columns with a "Not loaded" header chip ("No clinic hours" only on loaded data), automatic retry on the browser's `online` event; `loadError.preventDefault()`.
  - Refused saves show the host's `error.userMessage` ("Slot is full. The change was put back."); `error.message` is never shown.
  - `examples/custom-provider.html` (`dist/` only): a host-written provider on a fake network with latency, jitter, failures, hangs, refusals and offline, and a log of what Mawid reports.
  - Tests: data-layer failure suite, shell failure suite, pending lock; Playwright reliability suite (out-of-order answers, cancelled navigation, Retry, offline/online, time limit, refused save, axe, 100 create/destroy cycles with the full shell measured with CDP).

- Phase 4 shell (2026-12-14):
  - Layout `.mawid > [.mw-panel] .mw-main > [.mw-toolbar .mw-strip] .mw-view`; every part optional and switchable with `set()`.
  - Toolbar (option `toolbar`): previous/today/next, a date title that opens the mini calendar, the single/multi-clinic switch, view buttons.
  - Strip: the clinic, slot length, host `legend`, find-free; in multi mode, the clinics on screen as removable chips and "Add clinic".
  - Clinic headers in multi mode: "open alone" and "remove".
  - Mini calendar with Hijri day numbers and full keyboard; `openDatePicker()`.
  - Toasts: `toast(text, { tone, timeout, action, announce })`, shown for every refusal and failed save (option `toasts`; `commitError` gets `preventDefault()`).
  - Drawer host: `drawer.open({ title, content, actions, width, onClose })`, events `drawerOpen` and `drawerClose`.
  - Clinic panel (option `picker`, API `picker`): the resource picker as an ES module, fed from `resources`; `picker.info(resource, date)` adds per-day closed, badge, meta or link information. Long lists are drawn 60 rows at a time.
  - `engine.now()`; `shell` and `picker` strings in the English and Arabic packs; the `/` shortcut.
  - `npm run build` writes `dist/mawid.min.js` (+ map), `dist/mawid.min.css` and `dist/themes/*.min.css`.
  - `examples/index.html`, the demo on `dist/` only (booking drawer, toasts with Undo, four brands, light and dark, English and Arabic).
  - Tests: shell and clinic panel DOM suites; Playwright shell suite (demo from `dist/` only, axe in every state, keyboard map, booking flow, multi-clinic, toolbar measured against the mockup, screenshots).
  - Benchmark: S5 (clinic search, 2,000 clinics).
- Phase 3 interaction (2026-12-14):
  - One pointer router for mouse, pen and touch (long press on touch, edge auto-scroll, Esc and `pointercancel` cancel).
  - Gestures: drag to move within a column, to another day or to another clinic (slot length rounded up), with a ghost, target outline and time pill; bottom-edge resize (off by default); stretch to select whole slots, with per-slot verdicts and the multi-clinic echo.
  - Every gesture is checked against the rules before the drop and saved optimistically, with revert and a spoken reason on refusal.
  - Context menu (defaults plus host `contextMenu.items`), hover, slot and pinned cards with `quick_actions`, and `menu_on_click` (click opens the menu, the classic habit).
  - Keyboard: slot cursor, appointment keys, global keys.
  - Before-events `beforeEventMove` (with `target.patch`), `beforeEventResize`, `beforeEventCreate`, `beforeEventRemove`.
  - Events `eventClick`, `slotClick`, `eventDblClick`, `slotDblClick`, `contextMenu`, `createRequest`, `editRequest`, `menuClick`, `quickAction`, `refused`, `gestureStart`, `gestureEnd`, `pendingChange`.
  - API `openMenu`, `closePopups`, `cancelGesture`, `getActionData`, `scrollToTime`, `focus`, `nextFree`, `emit`, `ask`, `listens`.
  - Option `quick_actions`; Phase 3 strings in the English and Arabic packs.
  - Tests: happy-dom interaction suite and a Playwright gesture suite.
  - Benchmark: drag points for Mawid (S4); `BENCH_ONLY` to run chosen scenarios without replacing the baseline.
- Phase 2 time grid (2026-12-14): `create(container, options)`; day, work week, week and multi-clinic day views; time scale, day and clinic headers (with a Hijri line), availability and blocked time as one element per block (colours as CSS variables, no `<style>` injection), seat pips and full-slot hatching, header meter and overbook chip, capsules in four themes with overlap lanes and +N stacks, past veil or now line, Arabic RTL with Arabic-Indic digits, light and dark themes, brand tokens. Frame-batched rendering that redraws only touched columns and keeps unchanged capsule elements; far-off capsules drawn as focusable shells and filled when scrolled near. Language packs (`locales`), the escaping `h` template, options `theme`, `tokens`, `now_style`, `templates.capsule`, engine event `loadingChange`. Examples (`examples/`), the Mawid benchmark harness, an in-memory bundle size check, DOM tests, and a parity test that compares what the library draws with what the approved mockup draws for the same data.
- Phase 1 headless core (2026-12-14): `createEngine(options)` with options, event bus with vetoing before-events, store with a resource-day index, wall-clock dates (dhtmlx format tokens, Hijri, Arabic digits), overlap packing and stacks, capacity and range checks matching the app's counting rules, data layer (provider, resource-day cache with LRU, batching, de-duplication, abort, sequence tokens, optimistic commits with revert), modes as an ES module, `MawidError` codes. 108 unit tests (98.9% statement coverage) and a parity test against the app's own counting functions on dhtmlx 5.3.9.
- `fixtures/fake-provider.js`, a scripted provider for race and refusal tests.

### Changed
- A capsule's spoken label includes its reference after the name (`name, HRN 123456, 08:00–08:15, …`).
- `tokens` replaces the previous set: a token left out goes back to the stylesheet value.
- `createTimeGrid(root, engine, mount)` draws into a mount element; `createInteraction()` returns `{ api, I, destroy }`. The grid's keys skip the shell's own widgets.
- The coverage gate now includes `src/ui/resource-picker.js`; the mockups load a frozen copy (`mockups/vendor/resource-picker.umd.js`, `.css`).
- `events.add()` without an id gives the event a temporary id (`mw-tmp-N`), replaced by the server id on save.
- The view writes root attributes (`dir`, `lang`, `data-*`, tokens) only when they change. Rewriting them on every paint made the browser restyle the whole grid (about 26 ms on a busy week).
- The benchmark runner keeps recording two frames after a drop, so the drop's own repaint is measured (both engines).
- The coverage gate now includes `src/ui` (only the design-phase `resource-picker.js` is excluded).
- `src/render/capsules.js` is now an ES module with generic fields (`ref`, `accessLabel`) and `renderParts()`; the mockups load a frozen classic-script copy (`mockups/vendor/capsules.umd.js`). `mockups/index.html` exposes read-only data access (`window.mawidParity`) for the parity test.
- `src/core/modes.js` is now an ES module; columns use day keys and `resourceId`. The mockups load a frozen classic-script copy (`mockups/vendor/modes.umd.js`) until Phase 4.
- Phase 0 foundations (2026-12-14): private package metadata, licence and notices, dev tooling (Vite, Vitest, happy-dom, Playwright, axe-core, TypeScript for type checking), deterministic synthetic data generator with tests, legacy benchmark harness and runner, size report, browser smoke and accessibility baseline test.
- Design-phase modules kept for Phase 1: `src/core/modes.js` (`enable_multi_mode`, `max_columns`), `src/ui/resource-picker.js` (clinic panel), `src/render/capsules.js` and capsule themes.

### Fixed
- `load` and `loadError` were emitted while their days still read `loading` (Phase 5).
