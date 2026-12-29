---
name: mawid-dev
description: Working on Mawid, the standalone scheduler library in this repository (an open-source replacement for dhtmlxScheduler-style schedulers). Commands, where things are, the phase workflow, test and benchmark patterns, and the performance, accessibility and data-layer traps found so far. Use for any change, test, benchmark, review or doc update in this repository.
---

# Mawid development

Mawid is a zero-dependency ES-module scheduler (this repository; on npm as `@alaaldeen.hammad/mawid`). Read `docs/principles.md` first. Two rules: keep familiar workflows familiar, and keep the core generic, with domain rules supplied by the host. No host application's code, data or internal documents belong here.

## Where things are

- **Code:** `src/`:
  - `core/`: headless engine, no DOM;
  - `views/timegrid.js`: the grid, drawn into `.mw-view`;
  - `interaction/`: pointer, drag, stretch, keyboard;
  - `ui/`: menu and cards, then the shell (`shell.js` wires the toolbar, minical, toast, drawer and clinic panel);
  - `render/`, `i18n/`, `styles/`.
- **Status and roadmap:** `ROADMAP.md` (decisions, phases R0–R6, release criteria). What shipped is in `CHANGELOG.md`.
- **Phase notes:** `docs/notes/<phase>.md` for each new phase: what was built, choices, open points. The notes of the first build phases (0–6) are archived outside this repository. Benchmark results are in `bench/results/`.
- **Public API:** the types in `src/types.js` (JSDoc → `types/`), the host guides in `docs/guide/`, and the contract tests in `tests/contract/` that keep code, types and guides equal.
- **Showcase:** `mockups/index.html`, the guided demo on the built library (`dist/`), also published on the docs site (R4). Host code only: no scheduling logic. **When a phase adds a user-visible feature or option, add its control (settings panel, mapped in `options()`) or a guided-tour step there.** `tests/e2e/showcase.spec.js` then checks it with no change: every option known to the library, every control changes something, every tour step runs, axe clean in English and Arabic. Tour text must describe only what the library does today.
- **Demo:** `examples/index.html`, loaded from `dist/` only. `custom-provider.html` (also `dist/`) is a host-written provider on a fake network you control (`window.net`: latency, jitter, `script` delays, loads ok/some/all/hang, saves, online) and exposes `window.demoHost` for tests. `plain-html.html` and `multi-instance.html` load from `src/`.

## Commands (run in the repository root)

```bash
npm run check            # tsc (JSDoc, files opt in with // @ts-check) + vitest with coverage gate (90/85/90/90)
npx vitest run tests/dom/shell.test.js     # one suite
npm run build            # dist/ (git-ignored); needed by the demo and tests/e2e/shell.spec.js
npm run e2e -- --project=chromium --project=firefox --workers=2   # WebKit runs in CI only here (no sudo for its libraries); Firefox is steadier with fewer workers
npm run size             # gzip budgets on the shipped dist/ files: JS ≤ 60 KB, CSS ≤ 15 KB; exits 1 over
npm run contract         # build + tests/contract (surface, docs, examples, pack) + TS consumer
npm run release -- --skip-e2e   # all gates; prints tag/push commands, never runs them
npm run bench            # all scenarios, 10 runs, 4× CPU; rewrites bench/results/BASELINE-mawid.md
BENCH_ONLY=picker-2000 npm run bench   # chosen scenarios only, baseline kept
npm run bench:smoke      # CI's performance check against bench/budgets.json (3 runs; writes test-results/ only)
npm run scan             # term scan; the term list is outside the repository (MAWID_SCAN_TERMS_FILE)
```

Browser tests and the bench start their own static server (`scripts/serve.mjs`, port 4173; `npm run serve` runs it alone). `MAWID_BASE_URL` / `MAWID_BENCH_URL` point them elsewhere. Screenshot tests run only in CI or with `MAWID_SCREENSHOTS=1`: their baselines come from CI's Playwright container (`.github/workflows/snapshots.yml`).

**CI** (`.github/workflows/ci.yml`): check on Node 22 and 24, e2e per browser (Chromium, Firefox, WebKit) in the Playwright container with 2 workers and 1 retry, audit + SBOM, and the term scan when the `MAWID_SCAN_TERMS` secret is set. The container tag must equal the locked `@playwright/test` version; update both together.

## Phase workflow (the approval rules in CLAUDE.md apply)

1. Start a phase only on the owner's explicit go-ahead. Questions and comments are not approval. Never start the next phase until the current one is reviewed.
2. Before building, read the phase row in `ROADMAP.md`, the previous phase's notes and its open points.
3. Build. Then run, in order: `npm run check`, `npm run contract`, build, size, `npm run scan`, e2e in both browsers (repeat the full run 3–4 times to catch flakes), and the full bench compared with the previous phase.
4. Record the phase:
   - `docs/notes/<phase>.md`: what was built, choices, open points, and "for review" items;
   - the phase's status in `ROADMAP.md`;
   - `bench/results/` when performance changed;
   - `CHANGELOG.md` and `README.md`.
5. Report concisely and stop. No commits unless asked; never push.

## Code conventions

- Every file: the header given in `CLAUDE.md` (`@author`, `@copyright`, `@license`). Use JSDoc on exported functions (`**TITLE**`, `@param`, `@return`, `@author`).
- Times are UTC-encoded wall milliseconds or `'YYYY-MM-DDTHH:mm'` strings. A resource-day key is `rid|YYYY-MM-DD`; a column key is `day~rid`.
- User-visible strings go in `src/i18n/index.js` (en and ar). The `shell` and `picker` groups are merged one level deep.
- Before-events go through `bus.ask`; any `false` vetoes. `engine.on()` returns an off function.
- **A public API change** (option, member, event, error code) touches four places: the code, `src/types.js`, the guide in `docs/guide/`, and the CHANGELOG. `npm run contract` fails until all four agree. Option defaults in `options.md` must equal `SCHEMA` (`docs.test.js` compares them).
- **Guide examples run:** every ```` ```js ```` block in `docs/guide/` runs against `dist/` (`docs-examples.test.js`) with the exports in scope and a `#cal` container. Use ```` ```js norun ```` for host code that needs a server.
- Synthetic data only: `fixtures/synthetic.js` and `fixtures/fake-provider.js`. The provider shape is `{ events(q), timespans?(q), save?(change), remove?(change) }`.

## Traps already found (do not repeat)

- **Performance:**
  - Don't set inherited properties (`cursor`, custom properties) on large subtrees. Write root attributes only when they change; even the same value restyles the whole grid.
  - Toggle classes in place rather than repainting a column.
  - Draw long lists in pages: `innerHTML` costs about 9 ms per 150 picker rows at 4× CPU.
- **`data-*` values are strings.** Map them back to the host's ids, which may be numbers.
- **CSS:**
  - A `display` rule overrides the `hidden` attribute. Add `[hidden] { display: none }` for elements toggled with `hidden`.
  - Put `font: inherit` before `line-height`, because the shorthand resets it.
- **Accessibility:**
  - Use `role=dialog` on a `div`, not on `aside`, and don't nest `header` or `footer` inside it (axe reports landmark findings).
  - Small grey text needs 4.5:1, and so do brand `ink-3` tokens.
  - Accent text on accent tints must be mixed toward ink. Toasts with white text need darkened tones in dark themes.
  - axe's `label-content-name-mismatch` can't pass on capsules. It is excluded for `.mw-ev` only (decided: the capsule label exception stays).
- **Tests:**
  - happy-dom has no layout. Stub `getBoundingClientRect` by class, as `tests/dom/interaction.test.js` does.
  - After a save the capsule element is replaced, so retry `boundingBox()` (`center()` in `gestures.spec.js`).
  - Wait for `!cal.isLoading` before picking empty slots in e2e (the demo's fake network is 120 ms).
  - The gesture suite mounts with `toolbar: false`, so its geometry stays as validated.
  - Use `page.clock.setFixedTime()` for screenshots.
  - `setFixedTime()` also freezes `Date.now()`, so the menu's 250 ms double-click guard never ends: pick menu items with the keyboard (focus + Enter), not a click.
- **Data layer (Phase 5):**
  - Emit `load`/`loadError` only after the keys leave `inflight`; listeners (the view, hosts) read `dayState()`.
  - A day that is not `loaded` is not bookable (`engine.check` → `notLoaded`/`loadFailed`). Tests that book must wait for the load (`await cal.ready()` or `settle()`), or have no provider.
  - Retry loads only, never saves. A failed attempt aborts its sibling request.
  - The fake provider queues two calls per load (events, timespans). Use `withTimespans: false` for index-based failure tests; `fp.calls` counts calls, `fp.queue` only unsettled ones.
  - Invalid option values warn (`E_CONFIG_INVALID`) and keep the old value; they do not throw.
- **Accessibility (R5):**
  - `tests/e2e/a11y.spec.js` pins what screen readers get (`toMatchAriaSnapshot`, partial: list only what matters), announcements (`.mawid .mw-sr`, the calendar's live region; `.mwp-live` is the picker's) and focus.
  - Shortcut hints drawn on screen get `aria-hidden` and the control `aria-keyshortcuts`, or they become part of the accessible name.
  - In `forced-colors`, `forced-color-adjust: none` on a highlighted control needs its children's colours reset too (`* { color: inherit }`).
  - Firefox's emulated forced-colours palette fails axe contrast on Highlight/HighlightText (2.9:1): skip `color-contrast` in that state only.
  - Keyboard scrolling uses `behavior: 'instant'`: the grid's CSS smooth scroll, still running, closed the menu Enter had just opened (Firefox).
  - Removals are optimistic: decide focus moves before awaiting the save, the element is already gone after it.
- **Framework apps** (`examples/frameworks/`): each has its own lockfile and installs this repo (`file:../../..`); CI installs the packed `.tgz` over it (`npm install --no-save`). Build them locally before `tests/e2e/frameworks.spec.js` (skipped otherwise; `MAWID_FRAMEWORKS=1` fails instead). The bench harness must drag a movable appointment to a slot `cal.check()` allows, or it times a refusal.
- **Leak checks:** CDP `Memory.getDOMCounters` and `Runtime.getHeapUsage` after `HeapProfiler.collectGarbage` (`tests/e2e/reliability.spec.js`). Heap growth that rises more slowly than the cycle count is V8 `(code)`; confirm with a heap-snapshot diff by constructor before calling it a leak. Remove host data the cycles created (demo server records) before measuring.
- **Vitest output:** `console.log` from tests is not shown in this setup; surface debug values with `throw new Error(JSON.stringify(...))` in a throwaway test.
- **Comparisons with other schedulers or host apps** live with the host app, not here. Never copy a host application's code into this repository.
- **Tooling:** the shell safety check rejects some heredoc Python one-liners. Write the script to the scratchpad and run it, or use Edit.
- **Contract tests:** under happy-dom `import.meta.url` is not a `file:` URL, and absolute dynamic imports resolve wrongly. Use `process.cwd()` for the root and relative imports (`'../../dist/mawid.esm.js'`).
- **Types:** `tsc` rejects non-ASCII characters (`−`, `…`) in JSDoc type text (TS1127). `create()` returns its object through a cast, so only `surface.test.js` proves the runtime matches `MawidInstance`.
- **Docs claims:** check each one in the code before writing it. Three drafts were wrong in Phase 6: the default counting rule, console warnings (`dev` only), and which codes reject rather than throw.
- **Benchmarks:** a create/destroy node count of +11,556 is GC timing (freed within 1.5 s), not a leak. Check by counting again after a wait.
- **Release and CI (0.10.0 and 0.10.1):**
  - A green publish job doesn't show how it logged in to npm. `npm view <package>@<version> _npmUser` and the job's `NODE_AUTH_TOKEN` line do: 0.10.1 used a token, not trusted publishing.
  - npm reads a bare `release/x.tgz` as a GitHub repository. Give it `./release/x.tgz` or a full path. Local checks that use full paths don't show this: test a workflow step with the exact arguments the workflow uses.
  - A tag runs the workflow file of its own commit. Merge a workflow fix before moving the tag; a rerun uses the old file. `gh run rerun <id> --failed` is right only when the cause was a token or a setting.
  - Every job with an `environment` that runs from a tag needs a tag rule in that environment, `github-pages` included.
  - CI's Playwright container tag and `@playwright/test` go up in the same pull request (`ci.yml`, `snapshots.yml`, `release.yml`).
  - Smoke times depend on the runner's processor: the same code took 263 to 405 ms for `navigate-nextweek`. Compare the processor line of several runs before calling a small overrun a regression.
- **Site tests:** VitePress writes `document.title` while it starts. Wait for something drawn after that (the playground's `.cm-content`) before changing page state.
- **Site styles are global:** VitePress uses plain class names (`.check` is its dark-mode switch). Scope every home page rule under `.land`, and give hidden radio inputs a `position: relative` label, or they widen the page.
- **Intl ignores everything after `-x-`:** add a calendar or digits to a locale only with `intlTag()` (`src/core/date.js`), never by appending `-u-…`.
- **The home page must also work on the last release:** `scripts/site-source.mjs` can build it on that library. A workaround in `landing/scenes.js` stays until the release that has the fix; the 0.10.0 ones are gone since 0.10.1.
- **Rare races:** a stress run that passes proves little when the failure is 1 in 160. Force the race in a throwaway test (delay the scripts with `page.route`), and check that it fails without the fix and passes with it.
- **Two browser runs at once:** start `scripts/serve.mjs` yourself and give each run its own `--output`; otherwise the first run to finish stops the shared server, and each run clears the other's results. Don't rebuild `dist/` while browser tests use it.

## Owner decisions to check before related work

- The decisions for the road to 1.0 (licence, package name, API naming, docs tooling, frameworks) are in `ROADMAP.md`.
- The capsule label exception stays (axe `label-content-name-mismatch` on `.mw-ev`); the picker search target (S5) is judged on the median.
- Data layer: no booking on unloaded days, loads-only retry, 30 s / 1 retry defaults, one change at a time, `userMessage`.
- Package: `E_HANDLER` in `CODES`, `E_VETOED` and `hooks` reserved, no `render` event, ESM `.min` whitespace left, class names not stable before 1.0.
- The owner creates repositories and pushes; never push.
- Performance is re-measured on a reference machine before 1.0.
