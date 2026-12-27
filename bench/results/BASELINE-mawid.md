# Benchmark: mawid

Mawid 0.9.2. 2026-12-23T12:33:23.271Z

Machine: 13th Gen Intel(R) Core(TM) i5-1335U, 12 cores, 15 GB, linux 7.0.0-48-generic; Chromium 160.0.8195.19, headless; CPU throttling 4×; viewport 1568×860; 10 runs per scenario (3 for cycles-100), fresh page each run. Times in ms.

## render-workweek-1x300

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| init | 21.3 | 59.6 | 20.1 | 59.6 |
| load | 109 | 143 | 102 | 143 |
| toFrame | 270 | 379 | 268 | 379 |
| total | 270 | 379 | 268 | 379 |
| dataToFrame | 263 | 367 | 260 | 367 |
| events | 300 | 300 | 300 | 300 |
| capsules | 300 | 300 | 300 | 300 |
| scrollTop | 1576 | 1576 | 1576 | 1576 |

## multi-8x600

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| script | 167 | 185 | 163 | 185 |
| toFrame | 322 | 346 | 318 | 346 |
| columns | 8.0 | 8.0 | 8.0 | 8.0 |
| events | 600 | 600 | 600 | 600 |
| capsules | 600 | 600 | 600 | 600 |

## picker-2000

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| mountToFrame | 125 | 200 | 117 | 200 |
| rows | 60.0 | 60.0 | 60.0 | 60.0 |
| keystroke | 7.4 | 11.0 | 7.1 | 11.0 |
| keystrokeMax | 12.5 | 17.4 | 10.3 | 17.4 |
| keystrokeToFrame | 21.6 | 31.3 | 20.6 | 31.3 |
| keystrokeToFrameMax | 31.8 | 48.1 | 29.3 | 48.1 |
| matchesFor12 | 177 | 177 | 177 | 177 |

## update-one-event

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| updateEvent | 8.3 | 11.9 | 7.1 | 11.9 |
| updateEventToFrame | 21.7 | 32.9 | 18.7 | 32.9 |
| refreshDay | 8.0 | 15.4 | 7.2 | 15.4 |
| refreshDayToFrame | 19.9 | 27.9 | 19.2 | 27.9 |
| reloadWeek | 27.7 | 41.6 | 25.8 | 41.6 |
| reloadWeekToFrame | 34.6 | 45.5 | 29.6 | 45.5 |

## navigate-nextweek

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| navigate | 66.7 | 76.0 | 64.0 | 76.0 |
| toFrame | 167 | 193 | 164 | 193 |
| requestsPerNavigation | 2.0 | 2.0 | 2.0 | 2.0 |
| synchronousRequests | false | | | |
| capsules | 300 | 300 | 300 | 300 |

## navigate-cached

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| navigate | 50.4 | 55.0 | 48.7 | 55.0 |
| toFrame | 149 | 157 | 143 | 157 |
| requests | 0.0 | 0.0 | 0.0 | 0.0 |
| capsules | 300 | 300 | 300 | 300 |

## create-destroy-100

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| ms | 17668 | 17876 | 16946 | 17876 |
| perCycle | 177 | 179 | 169 | 179 |
| domNodesLeft | 0.0 | 0.0 | 0.0 | 0.0 |
| styleElements | 1.0 | 1.0 | 1.0 | 1.0 |
| heapGrowthMB | 1.1 | 1.2 | 1.1 | 1.2 |
| nodeGrowth | 0.0 | 11556 | 0.0 | 11556 |
| listenerGrowth | 0.0 | 0.0 | 0.0 | 0.0 |

## cycles-100

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| ms | 1590 | 1646 | 1563 | 1646 |
| styleElements | 1.0 | 1.0 | 1.0 | 1.0 |
| domNodesFirst | 8150 | 8150 | 8150 | 8150 |
| domNodesAfter100 | 8150 | 8150 | 8150 | 8150 |
| domNodesAfterDestroy | 11.0 | 11.0 | 11.0 | 11.0 |
| destroySupported | true | | | |
| heapGrowthMB | 0.8 | 0.8 | 0.8 | 0.8 |
| nodeGrowth | 0.0 | 0.0 | 0.0 | 0.0 |
| listenerGrowth | 0.0 | 0.0 | 0.0 | 0.0 |

## drag-prepare

| Metric | Median | p95 | Min | Max |
|---|---|---|---|---|
| frames | 49.0 | 54.0 | 48.0 | 54.0 |
| frameP50 | 16.7 | 16.7 | 16.7 | 16.7 |
| frameP95 | 16.8 | 33.4 | 16.8 | 33.4 |
| frameMax | 33.4 | 33.4 | 33.2 | 33.4 |
| longTasks | 0.0 | 0.0 | 0.0 | 0.0 |
| longTaskMax | 0.0 | 0.0 | 0.0 | 0.0 |
| movedMinutes | 75.0 | 75.0 | 75.0 | 75.0 |

