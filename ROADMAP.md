# Mawid roadmap

**Status (2026-12-29):** R0a to R5 are done. R6 (release): **0.10.1 is on npm** with provenance, with its GitHub Release and the site; 0.10.0 (2026-12-27) was the first public version. Both were published with a token: trusted publishing is still to be set up, just before the next release (`RELEASING.md`, A3). Open before 1.0: the production pilot, the screen-reader pass with NVDA and VoiceOver (`docs/guide/accessibility-testing.md`), the benchmark on a clinic PC, and moving VitePress to 2.0 when it is stable.

Mawid is at **0.10.x**: an installable, documented library with the engine, the time-grid views, interaction, the shell UI, data reliability, the site and the framework examples built and tested. The remaining work is proving it in production before 1.0.

## Decisions

| Topic | Decision |
|---|---|
| Licence | Open source, Apache-2.0 |
| Package | `@alaaldeen.hammad/mawid` on the public npm registry |
| 1.0.0 | After a production pilot in the first host application; public `0.x` betas before that |
| Public API | Small and easy to read: `create`, `createEngine`, `MawidError`, `CODES`, `locales`, `date`, `version` and the types. Internals move to an explicitly unstable entry |
| Option names | camelCase is the documented form; the current snake_case names stay as aliases |
| Views in 1.0 | Day, work week, week, multi-resource day. Month and agenda come in 1.1 |
| Docs and demo site | VitePress (2.0 alpha, pinned, until 2.0 is stable); CodeMirror 6 for the playground. Both dev-only, in `site/` with their own lockfile |
| CI | GitHub Actions |
| Frameworks | Examples for React, Vue and Angular; no wrapper packages |

## Phases

Each phase ends with a review before the next one starts.

| Phase | Goal | Main work | Depends on |
|---|---|---|---|
| **R0a. Separation** | A library with no ties to any one host application | Host-specific documents, comparisons and mockups moved out; neutral wording; term scan; docs examples independent of the date | — |
| **R0b. Licence** | Apache-2.0 | `LICENSE`, `NOTICE`, file headers, package name `@alaaldeen.hammad/mawid` | R0a |
| **R1. Pipeline** | Every check runs anywhere | Self-contained e2e (no local web server needed), GitHub Actions, WebKit, screenshot baselines from CI, dependency updates, SBOM | R0 |
| **R2. API freeze** | A surface we can promise | Public exports and types trimmed, camelCase options with aliases, semver and deprecation policy, bundle headroom, security and CSP review | R0 |
| **R3. Docs for newcomers** | Zero to a booking in 15 minutes | Product README, installation, lifecycle, plugins (with an example plugin), localisation, accessibility, security, browser support, recipes, troubleshooting, migration guide v2 | R2 |
| **R4. Site and playground** | See and try every feature without installing | VitePress site, feature gallery with code next to each example, playground with shareable links, showcase on the built package, non-healthcare demos | R1, R3 |
| **R5. Integrations and quality** | Fits real stacks | React, Vue and Angular examples built in CI, screen-reader pass, performance on a reference machine with a CI smoke test, debug mode | R1, R2 |
| **R6. Release** | First public version | Publish from a tag with provenance: `0.x` beta, then `1.0.0` after the pilot | All |

## After 1.0

- **1.1:** month and agenda views, editing availability (timespans), a printable day sheet, live updates from the host (`provider.subscribe`).
- **1.2:** dragging items from an outside list onto the grid, a timeline view (resources as rows), a capacity heatmap in the mini calendar.
- **2.0:** recurring events, a time-zone-aware mode, undo with host compensation, a command palette.

## Release-ready means

1. `npm install @alaaldeen.hammad/mawid` works, and so do the ESM, UMD and CDN routes, each checked in CI. No runtime dependencies.
2. CI is green on every change: types, unit (coverage ≥ 90/85/90/90), contract, build, size, e2e in Chromium, Firefox and WebKit, accessibility.
3. Performance targets are met on a reference machine; WCAG 2.2 AA statement published; security review done.
4. Every public option, method, event and error code is documented, and every docs example runs in the tests.
5. The demo site, gallery and playground run on the published build.
6. A semver policy is published, and the release is reproducible from its tag.
7. A production pilot has run for two weeks with no critical issues.
