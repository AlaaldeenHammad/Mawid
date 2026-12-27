# Browser support

| Browser | Minimum version | Released |
|---|---|---|
| Chrome, Edge (and other Chromium browsers) | 111 | March 2023 |
| Firefox | 114 | June 2023 |
| Safari (macOS) | 16.4 | March 2023 |
| Safari (iOS, iPadOS) | 16.4 | March 2023 |

Internet Explorer and the old Edge (before Chromium) aren't supported.

## Why these versions

They are the oldest versions that have everything Mawid uses without fallbacks:

| Feature | Used for |
|---|---|
| CSS `color-mix()` | Status and brand colours derived from one accent |
| CSS container queries | Capsules that adapt to the width of their column |
| The `inert` property | Keeping focus and clicks out of the drawer while it closes |
| Modern JavaScript | The library is compiled for these versions and no older |

The build compiles for exactly this list (`scripts/build.mjs`, `target`), so the minimum can't change without a CHANGELOG entry. Raising it counts as a breaking change (`stability.md`).

## What is tested

Every CI run runs the browser tests in the current **Chromium**, **Firefox** and **WebKit** (Safari's engine), through Playwright. They cover gestures, the keyboard, the shell, accessibility (axe), a strict Content-Security-Policy, and screenshots. Older versions on the minimum list are supported, but not tested on each change.

## Touch and pointers

Mouse, pen and touch go through one pointer router:

| Touch | Does |
|---|---|
| Tap | What a click does |
| Long press | Opens the menu (the right click on touch) |
| Long press, then drag | Moves an appointment, or stretches over free slots to book them |

Scrolling with a finger doesn't start a drag. The press delay is `ui.longPress`, 450 ms by default (`options.md`).

## Outside the browser

- **Server-side rendering:** importing the package on a server is safe. Call `create()` only in the browser (`lifecycle.md`).
- **`createEngine()`**, the headless core, needs no DOM: it runs in Node 20+ and in workers, for tests or server-side checks of the same rules.
