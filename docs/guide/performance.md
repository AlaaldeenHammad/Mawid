# Performance

Mawid draws only what changed, fetches each resource-day once, and keeps the days it has seen. This page gives the numbers, how they are measured, and what a host can do.

## The numbers

Measured on the reference machine: a laptop with an Intel Core i5-1335U, in headless Chromium, with the CPU slowed **4×** to stand in for an older clinic PC. Each figure is the median of 10 runs on a fresh page (3 for the 100-cycle ones). They are rerun on a real clinic PC during the pilot before 1.0.

| Scenario | What is measured | Median | 
|---|---|---|
| **First render**: work week, 1 clinic, 300 appointments | `create()` until the first frame with the data drawn | 270 ms (21 ms to create, 109 ms to take in the data) |
| **Several clinics**: 8 clinics side by side, 600 appointments | Switch to multi mode until drawn | 322 ms |
| **One change**: update one appointment | Until the frame shows it; only its column is redrawn | 22 ms |
| **Refresh one day** from the provider | Until drawn | 20 ms |
| **Next week**, not seen yet | Until drawn; 2 requests (appointments and hours), in parallel | 167 ms |
| **Back to a week already seen** | Until drawn; **0 requests** | 149 ms (50 ms of script) |
| **Clinic search**, 2,000 clinics in 40 groups | One keystroke (filter and redraw the list) | 7.4 ms; 22 ms to the frame |
| **Drag** an appointment six slots | Frame time during the drag; long tasks | 16.8 ms per frame (60 per second); no long task, including the drop |
| **100 create/destroy cycles** | DOM nodes and listeners left behind | 0 and 0 (177 ms per cycle) |
| **100 reloads** of the same week | DOM nodes after the 100th | The same as after the first |

Without the 4× slowdown, script times are about a quarter of these; frame times can't go below one frame (16.7 ms). The full tables are in `bench/results/BASELINE-mawid.md`.

## How it is checked

- **On every change, in CI:** `npm run bench:smoke` runs the same scenarios 3 times on a shared CI machine and checks `bench/budgets.json`. Counts must be exact: 300 appointments drawn, 0 requests for a week already seen, nothing left behind after destroy. Times may be up to about 2.5 to 3 times the medians above, so only a large regression fails there; shared machines vary too much for more.
- **Before a release:** `npm run bench` on the reference machine, compared with the last baseline (`bench/results/BASELINE-mawid.md` in git history).

## What a host can do

| | Why |
|---|---|
| Load per resource and day range: answer `events({ resourceIds, from, to })` with just that range | Mawid asks only for what's on screen and caches it; a provider that returns everything makes every load slow |
| Return hours (`timespans`) from the same request when you can | Two requests per load are made in parallel, but one is cheaper for your server |
| Keep `cacheSize` (resource-days kept, default 200) above what clerks go back and forth over | A week already seen comes back with no request |
| Refresh what changed: `cal.refresh({ resourceId, from, to })` | `cal.reload()` forgets the whole cache |
| Change many appointments at once inside `cal.batch(() => …)` | One redraw instead of one per change |
| Keep templates and `hoverCard` light: text and simple markup | They run for every appointment drawn |

Mawid draws appointments far outside the visible hours as empty shells, still focusable and read out, and fills them when they scroll near. With 8 clinics side by side this takes about a third off the first frame.

## Measure your own page

With `dev: true`, Mawid adds `mawid:load` (a load, from the first request to the last answer) and `mawid:paint` (one redraw) to the browser's performance timeline. They show in DevTools, Performance, and in code:

```js norun
const paints = performance.getEntriesByName('mawid:paint').map(m => m.duration);
```
