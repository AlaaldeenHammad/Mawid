# Options

Pass options to `create(container, options)` (or `createEngine(options)` for the headless core). Change them later with `cal.set({ … })`; read them with `cal.get(name)`.

- **Invalid values never throw.** They emit `warning` with `E_CONFIG_INVALID` (unknown names: `E_CONFIG_UNKNOWN`) and the old value stays.
- **Create-only options** (marked *create*) are read once. `set()` warns `E_CONFIG_INIT_ONLY` and names the method to use instead.
- **Effect** says what a change does: *render* redraws in place, *range* changes the days on screen (and loads them), *mode* changes the columns, *none* takes effect on the next use.
- **Defaults** in the table are checked against the code by `tests/contract/docs.test.js`.
- **Names are camelCase.** The snake_case spellings of earlier versions still work everywhere, for good (see [snake_case names](#snake-case-names)).

## Locale and calendar

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `locale` | `'en'` | render | `'en'`, `'ar'`, or a pack added with `locales.register()` |
| `dir` | `'auto'` | render | `'auto'` (from the locale), `'ltr'`, `'rtl'` |
| `digits` | `'latn'` | render | `'latn'` (0–9) or `'arab'` (٠–٩) |
| `hijri` | `false` | render | `false`, `'secondary'` (under the Gregorian date) or `'primary'` |
| `hijriAdjust` | `0` | render | Days to shift the Hijri date, −3…3 (local moon sighting) |

## View and range

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `view` | `'workweek'` | range | `'day'`, `'workweek'`, `'week'` |
| `date` | `null` | range | The day shown; `null` = today (from `now`) |
| `weekStart` | `0` | range | First day of the week, 0 = Sunday … 6 |
| `workDays` | `[0,1,2,3,4]` | range | Days of the work week (Sunday–Thursday by default) |
| `firstHour` | `0` | render | First hour drawn, 0–23 |
| `lastHour` | `24` | render | Last hour drawn, 1–24 (after `firstHour`) |
| `timeStep` | `15` | render | Default slot length in minutes; a resource's `slotMinutes` overrides it |
| `slotHeight` | `44` | render | Pixels per slot |

## Modes

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `enableMultiMode` | `false` | mode | Allows the multi-clinic mode (clinics side by side, one day) |
| `maxColumns` | `8` | mode | Clinics side by side in multi mode, 2–50 |

## Look

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `theme` | `'light'` | render | `'light'` or `'dark'` |
| `capsuleTheme` | `'ticket-stub'` | render | `'ticket-stub'`, `'classic-card'`, `'transit-line'`, `'patient-coin'` (load the theme's CSS) |
| `tokens` | `null` | render | Brand colours, `{ accent: '#0B6E4F' }` → `--mw-accent`. A later `set()` replaces the whole set (`theming.md`) |
| `nowStyle` | `'veil'` | render | Past time: `'veil'`, `'line'` or `'none'` |
| `legend` | `null` | none | `[{ label, color }]` shown in the strip |
| `toolbar` | `true` | none | The toolbar and the clinic strip above the grid |
| `picker` | `false` | none | The clinic panel: `true` or `{ open, storageKey, favourites, recentMax, overlayBelow, info(resource, date) }` |
| `toasts` | `true` | none | Default messages for refusals and failed saves or loads |
| `appointmentCreationMode` | `'drawer'` | none | Where `ctx.open()` of `createRequest` shows the host's booking form: `'drawer'` (side panel) or `'modal'` (centred dialog; a bottom sheet under 600 px). The same form, actions, events and keys in both (0.9.1) |
| `ui` | `null` | render | Fine tuning: `{ hoverCard, slotCard, hoverDelay, slotCardDelay, longPress, toastMs }` (`false` turns a card off; times in ms: 400, 650, 450, 4000) |
| `label` | — | *create* | Accessible name of the calendar region (`create()` only) |

## Interaction and rules

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `drag` | `{ move: true, resize: false, create: true }` | none | Which gestures are on |
| `menuOnClick` | `true` | none | A click opens the menu (as the legacy app); `false`: a click pins a card with `quickActions` |
| `readonly` | `false` | render | Nothing can be created, moved or removed |
| `can` | `null` | render | `(action, ctx) => boolean`: a UI hint, the server decides. Actions: `'create'`, `'move'`, `'resize'`, `'remove'`, `'edit'`, `'bookPast'` (`bookPast` is refused unless `can` returns `true`) |
| `countsTowardSlot` | `null` | render | `(event) => boolean`: does this appointment take a place? Default: every appointment counts (a host leaves out cancelled or no-show ones here) |
| `isOverbook` | `null` | render | `(event) => boolean`: is this appointment an overbook? Default: `status === 'overbook'` |
| `capacityMode` | `'enforce'` | render | `'hint'`: places are counted and shown, but a full slot or an overbook is never refused (it reads as an overbook, `verdict.overbook`); for hosts whose server decides capacity. Past and blocked time still refuse (0.9.1) |
| `rangeRule` | `'total'` | render | How a multi-slot booking is judged: `'total'` (the free places across the range, as the legacy app) or `'perSlot'` |
| `contextMenu` | `null` | none | `{ items(ctx, defaults) => MenuItem[] }`: change or add menu items |
| `quickActions` | `null` | none | `(event) => [{ id, label, icon?, danger?, disabled? }]`: buttons on the pinned card; a click emits `quickAction` |
| `templates` | `null` | render | `{ capsule(event, { timespan, resource }) => fields, hoverCard(event, h, ctx) => html }` |
| `hooks` | `null` | none | Reserved for plugins; not read in 0.9 |

## Data

| Option | Default | Effect | Values and meaning |
|---|---|---|---|
| `resources` | `null` | *create* | `[{ id, name, color, slotMinutes, capacity: { perSlot, overbookPerDay, allowOverbook }, groups, readOnly }]` or `{ groups, items }`. `overbookPerDay: Infinity`: no daily limit (the day chip shows the count only). Later: `cal.resources.set()` |
| `provider` | `null` | *create* | `{ events, timespans?, save?, remove? }` (`providers.md`) |
| `events` | `null` | *create* | Static appointments when there is no provider. Later: `cal.events.add()` |
| `timespans` | `null` | *create* | Static clinic hours. Later: `cal.timespans.set()` |
| `active` | `null` | *create* | The working clinic; default the first resource. Later: `cal.resources.setActive()` |
| `defaultSelection` | `null` | *create* | `(active) => ids`: the clinics shown when multi mode first opens, given the working clinic's id. Default: that clinic and others from its groups, up to 4 |
| `cacheSize` | `200` | none | Resource-days kept in memory (days on screen are never dropped) |
| `loading` | `{ timeout: 30000, retry: 1, retryDelay: 1000 }` | none | Time limit per load attempt (0 = none), retries after a failed load (0–5) and the first wait. Saves are never retried |
| `now` | `null` | render | `() => date`: the clinic's clock (tests, a clinic in another time zone) |
| `dev` | `false` | *create* | While developing: `true` writes warnings to the console, checks the setup (CSS, height) and adds performance measures; `'trace'` also logs every event and names the handler that vetoed (`troubleshooting.md`, Debugging) |

## Example

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', {
  resources: [{ id: 'R1', name: 'Radiology', slotMinutes: 20, capacity: { perSlot: 2, overbookPerDay: 3, allowOverbook: true } }],
  events: [], date: '2026-12-20', view: 'day', firstHour: 7, lastHour: 17,
  can: (action, ctx) => action !== 'remove'          // a hint: the server still decides
});
const changed = cal.set({ slotHeight: 36, theme: 'dark', view: 'workweek' });
console.log(changed);                                  // ['slotHeight', 'theme', 'view']
cal.set({ view: 'month' });                            // warning E_CONFIG_INVALID, the view stays
```

## Snake-case names

These spellings are accepted by `create()`, `set()` and `get()` and mean the same option. Mawid itself always reports the camelCase name: in the names `set()` returns and in the `configChange` event. If one options object has both spellings, the camelCase one wins.

| snake_case | camelCase |
|---|---|
| `appointment_creation_mode` | `appointmentCreationMode` |
| `cache_size` | `cacheSize` |
| `capacity_mode` | `capacityMode` |
| `capsule_theme` | `capsuleTheme` |
| `enable_multi_mode` | `enableMultiMode` |
| `first_hour` | `firstHour` |
| `hijri_adjust` | `hijriAdjust` |
| `last_hour` | `lastHour` |
| `max_columns` | `maxColumns` |
| `menu_on_click` | `menuOnClick` |
| `now_style` | `nowStyle` |
| `quick_actions` | `quickActions` |
| `range_rule` | `rangeRule` |
| `slot_height` | `slotHeight` |
| `time_step` | `timeStep` |
| `week_start` | `weekStart` |
| `work_days` | `workDays` |
