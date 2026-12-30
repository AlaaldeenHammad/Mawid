# Contributing to Mawid

Read `docs/principles.md` first: keep familiar workflows familiar, and keep the core generic, with domain rules supplied by the host. `ROADMAP.md` holds the plan and the decisions made so far.

## Rules for changes

- **No runtime dependencies.** Dev tools only.
- **Narrow changes.** One concern per change, with no unrelated refactoring.
- **Plain JavaScript with JSDoc** and `// @ts-check`. The types are generated from the JSDoc.
- **A header on every file:** `@author`, `@copyright 2026 Alaaldeen Hammad`, `@license Apache-2.0`. In `src/`, which ships in the package, the copyright line is `@copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad`.
- **Synthetic data only** (`fixtures/`). Never real patient data, tokens or passwords, in code, tests, docs or logs.
- **The public API is frozen** (`docs/guide/stability.md`). A change to it needs a CHANGELOG entry, and a break waits for the right release.
- **Docs are part of the change.** A new option, event or error code goes into its guide; the contract tests fail until it does.

## Commands

Development uses Node 22 or 24 (CI tests both). The browser tests and the benchmark serve the repository themselves (`scripts/serve.mjs`, port 4173), so no web server is needed. `MAWID_BASE_URL` / `MAWID_BENCH_URL` point them at another server.

```bash
npm install                    # dev tools only (Vite, Vitest, happy-dom, Playwright, axe-core, TypeScript)
npx playwright install         # test browsers (chromium, firefox, webkit)
npm test                       # unit tests
npm run coverage               # unit + DOM tests with the coverage gate (src ≥ 90%)
npm run check                  # type check + coverage
npm run build                  # dist/ and types/
npm run contract               # build + public surface, docs examples, package contents, TS consumer
npm run e2e                    # browser tests (all installed browsers; WebKit needs system libraries)
MAWID_SCREENSHOTS=1 npm run e2e   # also the screenshots (baselines come from CI, so local fonts may differ)
npm run size                   # shipped bundle sizes against the budget (60 KB JS, 15 KB CSS gzip)
npm run scan                   # term scan (needs MAWID_SCAN_TERMS_FILE; skipped without it)
npm run bench                  # benchmark: 10 runs per scenario, 4× CPU throttling
BENCH_RUNS=3 BENCH_CPU=1 npm run bench
npm run bench:smoke            # CI's check: bench/budgets.json, 3 runs; exits 1 over a budget, writes nothing to bench/results
npm run serve                  # the static server alone: http://localhost:4173/examples/index.html
npm run site:install           # the site's tools (VitePress, CodeMirror), in site/ with their own lockfile
npm run site:dev               # build, then the site with live reload: http://localhost:5173/
npm run site:build             # build, then the static site in site/dist/, then its checks (site/check.mjs: links, titles, sitemap)
MAWID_SITE_BASE=/site/dist/ npm run --prefix site build   # the site for the browser tests (tests/e2e/site.spec.js)
npm run release                # every gate before a tag (RELEASING.md); prints the tag commands, never runs them
```

Before sending a change: `npm run check`, `npm run contract`, `npm run size`, `npm run scan` and `npm run e2e`. CI runs all of them on GitHub Actions (`.github/workflows/ci.yml`).

## Where things are

| Path | What |
|---|---|
| `src/index.js` | Package entry: `create`, `createEngine`, `MawidError`, `h`/`esc`, and the `date`, `layout`, `modes`, `capsules`, `locales` namespaces |
| `src/create.js` | `create(container, options)`: the engine with the time-grid view, interaction and shell mounted |
| `src/core/` | Headless core, no DOM: `engine` (instance API), `config`, `events` (bus), `store` (resource-day index), `date` (wall clock), `layout` (packing, capacity), `data` (provider, cache, optimistic saves), `modes`, `errors` |
| `src/views/timegrid.js` | The time grid: day, work week, week and multi-clinic day |
| `src/interaction/` | One pointer router (drag, resize, stretch), the keyboard, menus |
| `src/ui/` | Menu, cards, popups; the shell: toolbar, mini calendar, toasts, drawer, clinic panel |
| `src/render/` | `dom.js` (escaping `h` template, CSP-safe styles, frame scheduler), `capsules.js`, `icons.js` |
| `src/i18n/` | Language packs (English, Arabic) |
| `src/styles/` | `mawid.css`, `resource-picker.css`, `capsules/` (one file per capsule theme) |
| `src/types.js` | The public types (JSDoc), compiled to `types/` |
| `docs/guide/` | The guides for host developers. Every `js` block runs in `tests/contract/docs-examples.test.js` |
| `examples/` | Demo pages on `dist/` and on `src/`, and `plugins/remember-view.js`; synthetic data |
| `examples/frameworks/` | React, Vue and Angular apps, each with its own lockfile; they install this repository (`README.md` there). CI builds them from the packed package and runs `tests/e2e/frameworks.spec.js` |
| `mockups/index.html` | The management showcase, on the built package (`dist/`), with a guided tour; also on the site |
| `fixtures/` | Deterministic synthetic data (`synthetic.js`) and a scripted provider (`fake-provider.js`) |
| `tests/unit`, `tests/dom` | Vitest: unit tests, and DOM tests on happy-dom |
| `tests/contract` | The public surface, the guides, the package contents and a TypeScript consumer |
| `tests/e2e` | Playwright in Chromium, Firefox and WebKit, with axe |
| `docs/gallery/` | The gallery: one page per feature, and `demos/*.js`, the code each page runs and shows |
| `site/` | The documentation site (VitePress): its config, the home page (`.vitepress/theme/landing/`; its calendars are in `scenes.js`), the demo runner and the playground. `static/` holds the logo (light and dark), the icons and the preview image (`npm run --prefix site social` draws it again). Its own `package.json`; it reads `docs/` and loads `dist/` |
| `bench/` | The benchmark harness, its results, and `budgets.json` for the CI smoke run (`docs/guide/performance.md`) |
| `scripts/` | `build.mjs`, `size.mjs`, `serve.mjs`, `scan-terms.mjs`; for releases `release.mjs`, `reproducible.mjs`, `verify-published.mjs`, `release-notes.mjs`; for the site `site-source.mjs` |
| `.github/workflows/site.yml` | Publishes the site between releases, started by hand (`RELEASING.md`, part C) |
| `.github/workflows/release.yml` | Runs on a `v*` tag: the checks, then publishing after the owner's approval (`RELEASING.md`) |

## How the pieces fit

- **The core owns data and rules.** It knows nothing about the DOM: `createEngine()` runs in Node, which is how most rules are tested.
- **The view follows the core.** It redraws only the columns a change touched, in the next animation frame. Capsules that didn't change keep their elements.
- **Interaction asks the core.** Every gesture and key gets the same verdict, `check()`, before anything happens. Every change is saved optimistically and put back if the provider refuses it.
- **The shell is optional chrome** around the grid: toolbar, mini calendar, clinic panel, toasts, drawer.

## Tests to add with a change

| Change | Test |
|---|---|
| A rule or a data path | A unit test (`tests/unit`) against `createEngine()` |
| Something drawn or clicked | A DOM test (`tests/dom`) |
| A gesture, focus or layout in a real browser | An e2e test (`tests/e2e`) |
| A public name | The contract tests catch a missing guide entry; add an example if it teaches something |
| A documentation page | A description in `site/.vitepress/seo.mjs`; the site build stops without one |
| A user-visible feature | A gallery demo (`docs/gallery/demos/<name>.js` and its page); `tests/e2e/site.spec.js` runs every demo |
