# Mawid documentation

## Reading order

1. [`guide/installation.md`](guide/installation.md): get the package.
2. [`guide/getting-started.md`](guide/getting-started.md): a calendar that books, step by step.
3. [`guide/recipes.md`](guide/recipes.md): short answers to "how do I…".
4. [`guide/providers.md`](guide/providers.md): connect your server.
5. Then the reference as you need it.

## Guides

| Guide | What it holds |
|---|---|
| [`guide/installation.md`](guide/installation.md) | npm, a CDN, plain `<script>`, offline, TypeScript |
| [`guide/getting-started.md`](guide/getting-started.md) | From nothing to booking |
| [`guide/recipes.md`](guide/recipes.md) | Blocked time, read-only, confirmations, custom fields, menus, undo, and more |
| [`guide/providers.md`](guide/providers.md) | Loading, caching, saving, failures |
| [`guide/options.md`](guide/options.md) | Every option, its default, and whether `set()` can change it |
| [`guide/api.md`](guide/api.md) | The exports, the instance, and the keyboard map |
| [`guide/events.md`](guide/events.md) | Every event and its arguments |
| [`guide/lifecycle.md`](guide/lifecycle.md) | From `create()` to `destroy()`; several calendars; React and Vue |
| [`guide/plugins.md`](guide/plugins.md) | Writing a plugin; the example plugin |
| [`guide/theming.md`](guide/theming.md) | Light and dark, brand colours, capsule themes |
| [`guide/localisation.md`](guide/localisation.md) | Languages, right to left, digits, Hijri dates |
| [`guide/accessibility.md`](guide/accessibility.md) | Keyboard, screen readers, what the host must do, known limits |
| [`guide/accessibility-testing.md`](guide/accessibility-testing.md) | The manual screen-reader script, run before each release |
| [`guide/performance.md`](guide/performance.md) | The numbers on the reference machine, how CI checks them, what a host can do |
| [`guide/security.md`](guide/security.md) | Escaping, Content-Security-Policy, links, storage |
| [`guide/browser-support.md`](guide/browser-support.md) | Minimum versions, what is tested, touch |
| [`guide/migration.md`](guide/migration.md) | From dhtmlxScheduler: API map, a worked port, pitfalls, checklist |
| [`guide/troubleshooting.md`](guide/troubleshooting.md) | Symptom, cause, fix |
| [`guide/errors.md`](guide/errors.md) | Error and warning codes |
| [`guide/stability.md`](guide/stability.md) | What semver covers, what is internal, deprecation |

## The site

The same guides, plus live pages, build into a site with VitePress (`npm run site:build`; the tools live in `site/`):

| Page | What it holds |
|---|---|
| [`index.md`](index.md) | The home page, with a live calendar |
| [`gallery/index.md`](gallery/index.md) | Every feature live, with its code; three demos beyond clinics (meeting rooms, a salon, sports courts) |
| [`playground.md`](playground.md) | Edit code, run it in a sandbox, share it as a link |

## For contributors

| File | What it holds |
|---|---|
| [`../CONTRIBUTING.md`](../CONTRIBUTING.md) | The repository's layout, commands and rules for changes |
| [`principles.md`](principles.md) | The rules behind the design: familiar workflows, a generic core with host-supplied domain rules, the quality bar |
| [`../ROADMAP.md`](../ROADMAP.md) | The plan from 0.9 to 1.0 and what comes after |
| [`../CHANGELOG.md`](../CHANGELOG.md) | What changed in each version |
