# Installation

Mawid is one JavaScript file and one stylesheet. It has no runtime dependencies, so nothing else gets installed with it.

## Which route

| You have | Use |
|---|---|
| A bundler (Vite, webpack, Rollup, esbuild…) | [The package](#the-package) |
| Plain HTML, no build step | [A CDN](#from-a-cdn), or [files from `dist/`](#files-without-a-bundler) |
| No access to npm from the build machine | [A tarball](#offline-a-tarball) |

## The package

```bash
npm install @alaaldeen.hammad/mawid
```

```js norun
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';            // or link dist/mawid.min.css from your HTML
```

| Import | What you get |
|---|---|
| `@alaaldeen.hammad/mawid` | The ES module, with its TypeScript types (`require()` gets the same library as CommonJS) |
| `@alaaldeen.hammad/mawid/min` | The same, minified (bundlers minify anyway; this is for import maps) |
| `@alaaldeen.hammad/mawid/css` | The stylesheet, minified: the calendar, the clinic panel and the default capsule theme (`/mawid.css`: readable) |
| `@alaaldeen.hammad/mawid/themes/<name>` | Another capsule theme, without `.css`: `themes/classic-card`, `themes/transit-line` or `themes/patient-coin`. Load it and set `capsuleTheme` |
| `@alaaldeen.hammad/mawid/dist/<file>` | Any built file by name, e.g. `dist/mawid.umd.min.js` for a copy step |

Only these paths can be imported (`src/` and `types/` files are not exposed; see `stability.md`).

Every version on npm is published by the repository's release workflow with [provenance](https://docs.npmjs.com/generating-provenance-statements): `npm audit signatures` checks that what you installed was built from the public source.

**TypeScript** needs no extra package: `MawidOptions`, `MawidInstance`, `MawidEventMap` and the rest come with it.

```ts
import { create, type MawidOptions } from '@alaaldeen.hammad/mawid';
```

## From a CDN

Every version on npm is also on jsDelivr and unpkg. Pin the version, so a new release can't change your page:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@alaaldeen.hammad/mawid@0.10.1/dist/mawid.min.css">
<div id="cal" style="height: 720px"></div>
<script type="module">
  import { create } from 'https://cdn.jsdelivr.net/npm/@alaaldeen.hammad/mawid@0.10.1/dist/mawid.esm.min.js';
  const cal = create('#cal', { resources: [{ id: 'R1', name: 'Dermatology' }], events: [] });
</script>
```

For a classic script, use `dist/mawid.umd.min.js` (it sets `window.Mawid`). To make sure the file is the one that was released, add `integrity="sha384-…" crossorigin="anonymous"` to the tag: each GitHub Release lists the SRI hash of every file in `SHA256SUMS.txt`. A clinic network that blocks outside sites needs the package or the files instead.

## Files without a bundler

Copy `dist/` (from the package, or from `npm run build` in this repository) next to your page.

**As an ES module:**

```html
<link rel="stylesheet" href="mawid/mawid.min.css">
<div id="cal" style="height: 720px"></div>
<script type="module">
  import { create } from './mawid/mawid.esm.min.js';
  const cal = create('#cal', { resources: [{ id: 'R1', name: 'Dermatology' }], events: [] });
</script>
```

**As a classic script.** The UMD build sets a global `Mawid`:

```html
<link rel="stylesheet" href="mawid/mawid.min.css">
<script src="mawid/mawid.umd.min.js"></script>
<div id="cal" style="height: 720px"></div>
<script>
  const cal = Mawid.create('#cal', { resources: [{ id: 'R1', name: 'Dermatology' }], events: [] });
</script>
```

| File | What it is |
|---|---|
| `mawid.esm.js`, `mawid.esm.min.js` | ES module, readable and minified, with source maps |
| `mawid.umd.js`, `mawid.umd.min.js` | Classic script (`window.Mawid`), readable and minified |
| `mawid.cjs`, `mawid.min.cjs` | The same for Node's `require()` (the package is an ES module package, so CommonJS needs `.cjs`) |
| `mawid.css`, `mawid.min.css` | The stylesheet |
| `themes/<name>.css`, `.min.css` | The other capsule themes |

After gzip, the minified script is about 49 KB and the stylesheet about 9 KB.

## Offline: a tarball

A build machine without access to npm installs Mawid from a file kept in the project. It's the same file npm serves, so the imports are the same.

**1. Get the file:** download `alaaldeen.hammad-mawid-<version>.tgz` from the version's GitHub Release, or run `npm pack @alaaldeen.hammad/mawid@0.10.1` where npm is reachable.

**2. Put it in the project** and commit it there:

```bash
mkdir -p vendor
cp alaaldeen.hammad-mawid-0.10.1.tgz vendor/
npm install ./vendor/alaaldeen.hammad-mawid-0.10.1.tgz
```

`package.json` then holds:

```json
"dependencies": {
  "@alaaldeen.hammad/mawid": "file:vendor/alaaldeen.hammad-mawid-0.10.1.tgz"
}
```

`package-lock.json` records the file's hash, so a changed file with the same name fails the install instead of slipping in.

**To upgrade**, put the new file in `vendor/`, delete the old one, and run `npm install ./vendor/<new file>`. Read `CHANGELOG.md` first: before 1.0, a minor version can break things (`stability.md`).

**To move to npm**, replace the `file:` value with a version range, `"^0.10.1"`, delete `vendor/`, and run `npm install`. No import changes.

## Check that it works

```js
import { create, version } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { resources: [{ id: 'R1', name: 'Dermatology' }], events: [] });
console.log(version, cal.columns().length);   // e.g. '0.10.1' 5: the work week of one clinic
```

If the calendar is blank or looks unstyled, see `troubleshooting.md`.

## Next

`getting-started.md`: a calendar with bookings in a few steps.
