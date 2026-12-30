<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/AlaaldeenHammad/Mawid/main/site/static/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/AlaaldeenHammad/Mawid/main/site/static/logo-light.svg" alt="Mawid (موعد)" width="286" height="100">
  </picture>
</h1>

**An open-source JavaScript scheduler for appointments and bookings.** Show clinics, meeting rooms, stylists or courts side by side, with slots that know how many bookings they take. Drag to move, stretch to book, and a key for every other action. Arabic and right to left, with Hijri dates. No runtime dependencies, and no framework needed.

[![Mawid: four clinics side by side in one calendar](site/static/social.png)](https://alaaldeenhammad.github.io/Mawid/)

[Live examples](https://alaaldeenhammad.github.io/Mawid/) · [Playground](https://alaaldeenhammad.github.io/Mawid/playground.html) · [Getting started](https://alaaldeenhammad.github.io/Mawid/guide/getting-started.html) · [npm](https://www.npmjs.com/package/@alaaldeen.hammad/mawid)

```js
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

const cal = create('#cal', {
  resources: [{ id: 'R1', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 2 } }],
  provider: {
    events: ({ resourceIds, from, to, signal }) => fetch(`/api/appointments?clinics=${resourceIds}&from=${from}&to=${to}`, { signal }).then(r => r.json()),
    save: change => fetch('/api/appointments', { method: 'POST', body: JSON.stringify(change) }).then(r => r.json())
  }
});
cal.on('createRequest', ctx => openBookingForm(ctx));   // a click or a stretch over free slots asks your form
```

**Status:** `0.10`, a public beta. 1.0 comes after the first production pilot (`ROADMAP.md`). Until then a minor version can break things, and every break is listed in `CHANGELOG.md`.

## Features

- **Views:** day, work week and week time grids. Multi-clinic mode shows up to 50 clinics side by side for one day. Month and agenda views are planned for 1.1.
- **Capacity-aware:** places per slot, overbooks with a daily limit, blocked time, clinic hours. One verdict (`cal.check()`) drives clicks, drags, resizes and keys, so the screen never offers what the rules refuse.
- **Optimistic saving:** changes show at once and are saved through your provider. A refused save is put back, with your server's message.
- **Built for slow networks:** loads per clinic-day, a cache, cancelling when days leave the screen, a time limit, retry, and failure states shown per column.
- **Keyboard and screen readers:** a slot cursor, menus, spoken labels and announcements. Checked with axe in three browsers (`docs/guide/accessibility.md`).
- **Arabic and right to left:** a complete Arabic pack, mirrored layout and keys, Arabic-Indic digits, Hijri dates. Add your own language.
- **Themes:** light and dark, brand colours from one accent, four appointment styles.
- **Safe by default:** escaped output and no `eval`. Works under a strict Content-Security-Policy.
- **Small:** about 49 KB of JavaScript and 9 KB of CSS after gzip. Types included.

## Install

```bash
npm install @alaaldeen.hammad/mawid
```

Without a bundler, load it from a CDN (jsDelivr, unpkg) or copy the files from `dist/`. Offline, install the release's `.tgz`. All three are in [`docs/guide/installation.md`](docs/guide/installation.md). Every release is published from its tag with [provenance](https://docs.npmjs.com/generating-provenance-statements).

**Browsers:** Chrome and Edge 111+, Firefox 114+, Safari 16.4+, on desktop and touch devices (`docs/guide/browser-support.md`).

## Documentation

New here? Read [Getting started](docs/guide/getting-started.md), then [Recipes](docs/guide/recipes.md).

| Guide | |
|---|---|
| [Installation](docs/guide/installation.md) | npm, a CDN, plain `<script>`, offline, TypeScript |
| [Getting started](docs/guide/getting-started.md) | From nothing to booking, step by step |
| [Recipes](docs/guide/recipes.md) | Short answers to "how do I…" |
| [Providers](docs/guide/providers.md) | Loading and saving through your server |
| [Options](docs/guide/options.md), [API](docs/guide/api.md), [Events](docs/guide/events.md) | The reference |
| [Lifecycle](docs/guide/lifecycle.md) | From `create()` to `destroy()`; React, Vue and Angular, with working apps in `examples/frameworks/` |
| [Plugins](docs/guide/plugins.md) | Adding features, with an example plugin |
| [Theming](docs/guide/theming.md), [Localisation](docs/guide/localisation.md) | Look and language |
| [Accessibility](docs/guide/accessibility.md), [Security](docs/guide/security.md), [Browser support](docs/guide/browser-support.md), [Performance](docs/guide/performance.md) | What Mawid guarantees, and what the host does |
| [Migration from dhtmlxScheduler](docs/guide/migration.md) | API map, a worked port, pitfalls, checklist |
| [Troubleshooting](docs/guide/troubleshooting.md), [Errors](docs/guide/errors.md) | Symptom, cause, fix |
| [Stability](docs/guide/stability.md) | What semver covers, and deprecation |

The code examples in these guides run in the test suite, so they match the code.

**The site:** the guides, a gallery of every feature with its code, and a playground with shareable links: `npm run site:install`, then `npm run site:dev`.

**Live examples** (after `npm run build`, served with `npm run serve`): `examples/index.html` (the full demo), `examples/custom-provider.html` (a provider on a fake network), `examples/multi-instance.html`, `examples/plain-html.html`, and the example plugin `examples/plugins/remember-view.js`.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md): the layout of the repository, the commands, and the rules for changes.

## Licence

[Apache-2.0](LICENSE). Copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad.
