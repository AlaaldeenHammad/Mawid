# Troubleshooting

Start with **`dev: true`** while developing (next section). Then find the symptom below.

## Debugging

`dev` turns on help that costs nothing when it's off:

| `dev` | What you get |
|---|---|
| `true` | Every warning in the console, with its code. Setup checks one second after `create()`: the CSS isn't loaded, or the calendar has no height (`E_SETUP`). Measures `mawid:load` (a load, from the first request to the last answer) and `mawid:paint` (one redraw) in the browser's performance panel |
| `'trace'` | All of that, and every event in order in the console (`console.debug`, shown under *Verbose*): `beforeEventMove?` for a before-event, `eventMove` for a notification. When a before-event is vetoed, the handler that said no: "vetoed by handler 2 of 3 (onlyMornings)" |

```js
const cal = create('#cal', { dev: true });
cal.on('warning', w => console.warn(w.code, w.message));   // the same warnings, in production too
```

Two `E_SETUP` warnings come even without `dev`, because they mean something is lost:
- **"This element already holds a calendar"**: a second `create()` on an element whose first calendar wasn't destroyed. Usually a framework that mounts twice (React's StrictMode) without `destroy()` in its cleanup (`lifecycle.md`).
- **"The provider returned 3 appointments for resources it was not asked for"**: those appointments aren't shown. The warning names the first `resourceId` it got and the ids it asked for. Usually the server sends the field under another name, or none.

To time your own page around Mawid's work, read the measures: `performance.getEntriesByName('mawid:paint')`.

## The calendar doesn't show

| Symptom | Cause | Fix |
|---|---|---|
| Nothing at all, or a thin strip | The container has no height. The grid scrolls inside it, so it can't size itself | Give the container a height: `height: 720px`, or `100%` inside a parent with a height, or a flex child with `min-height: 0` |
| `create()` throws `E_CONFIG_INVALID` "container must be an element…" | The selector matched nothing, usually because the script ran before the element existed | Create the calendar after the element exists (`DOMContentLoaded`, `onMounted`, `useEffect`) |
| It shows, but unstyled: plain text, no grid | The stylesheet isn't loaded | Load `mawid.min.css`, or import `@alaaldeen.hammad/mawid/css` (`installation.md`) |
| Appointments look plain after setting `capsuleTheme` | That theme's stylesheet isn't loaded | Load `themes/<name>` as well |
| Appointments have height 0 under a Content-Security-Policy | A version from before CSP support (`CHANGELOG.md`, Unreleased) | Upgrade. Current versions work under a strict policy (`security.md`) |

## Appointments are missing or in the wrong place

| Symptom | Cause | Fix |
|---|---|---|
| Some appointments are missing, with warning `E_EVENT_INVALID` | Those records have no id, a date Mawid can't read, or don't end after they start. The rest of the load is shown | Fix the data. The warning's `skipped` lists each record and why |
| Times with `Z` or `+03:00` are rejected | Mawid works in **wall time**, the clinic's clock without a time zone: `'2026-12-20T09:00'` | Send wall strings from the server, or convert before handing over (next row) |
| Everything is off by a few hours | Epoch numbers are read as a UTC clock: an instant of 09:00 in UTC+3 shows at 06:00 | Send wall strings. Or pass `new Date(epoch)`: Mawid reads a `Date`'s local fields, which is right when the browser is in the clinic's time zone |
| Appointments outside some hours don't show | They fall outside `firstHour`–`lastHour` | Widen the hours |
| Nothing shows for a clinic, with warning `E_SETUP` "…not asked for" | The events' `resourceId` doesn't match the resource's `id`, or is missing | Use the same ids for both (the warning shows both) |
| The page shows the wrong "today" | The browser's clock is in another time zone than the clinic | Give `now: () => …` with the clinic's time |

## Booking and changing

| Symptom | Cause | Fix |
|---|---|---|
| Clicking a free slot never offers a booking | No listener for `createRequest`. Without one, Mawid hides "New appointment" | Listen to `createRequest` and open your form (`getting-started.md`, step 3) |
| No "Edit" in an appointment's menu | No listener for `editRequest` | Listen to `editRequest` |
| Every booking is an overbook, or refused as "outside clinic hours" | No timespans: without clinic hours, nothing is inside them | Give `timespans`, or `provider.timespans()` |
| A slot is refused as full though it looks free | Something counts toward it that you didn't expect (cancelled, no-show) | Set `countsTowardSlot` (`recipes.md`) |
| "Still loading" or "couldn't be loaded" refusals | Nothing is booked on a day that hasn't loaded | Wait, or `cal.retry()`. Check `loadError` |
| Can't drag an appointment | `drag.move` is off, the calendar or clinic is read-only, the appointment has `readonly` or `movable: false`, a `can` rule says no, or its save is still pending | Check those in that order. `refused` events say which |
| No resize handle | Resizing is off by default | `drag: { resize: true }` |
| A change jumps back with a message | The provider's `save()` refused it, and Mawid put it back | That's by design. Set `error.userMessage` for a clear message (`providers.md`) |
| A change jumps back with "couldn't be saved" | `save()` threw or rejected without a `userMessage`, often a network or code error | Look at `commitError`'s `error` |

## Options and data

| Symptom | Cause | Fix |
|---|---|---|
| An option does nothing, with warning `E_CONFIG_UNKNOWN` | The name is misspelt | Check `options.md`. The snake_case spellings work too |
| An option does nothing, with warning `E_CONFIG_INVALID` | The value is out of range, so the old value was kept | Use a valid value |
| `set({ resources })` warns `E_CONFIG_INIT_ONLY` | Some options are read only by `create()` | Use the method the message names: `cal.resources.set()`, `cal.events.add()`, `cal.timespans.set()` |
| Every method throws `E_DESTROYED` | The calendar was destroyed, often by a framework re-mount | Create a new one; keep `destroy()` in the unmount step (`lifecycle.md`) |
| Two calendars in one place, with warning `E_SETUP` "already holds a calendar" | `create()` ran twice on one element without `destroy()` in between | Put `destroy()` in the unmount step (`lifecycle.md`) |
| A listener runs twice | It was added twice, often in a framework effect without a cleanup | Keep the remover that `cal.on()` returns and call it in the cleanup |

## Language and display

| Symptom | Cause | Fix |
|---|---|---|
| Some texts of a language you added are in English | A new language starts as a copy of English: every string you didn't give stays English | Add the missing strings; search the English pack for the text you see (`localisation.md`) |
| The layout isn't mirrored for a right-to-left language you added | The copy of English is left to right | Give `dir: 'rtl'` in the pack |
| Two calendars on one page share the clinic panel's favourites | They use the same `localStorage` key | Give each its own `picker: { storageKey }` |

## Still stuck

Open an issue with:
- the Mawid `version`;
- the browser;
- the warning codes from the console (with `dev: true`);
- the smallest setup that shows the problem. A page from `examples/` is a good start.
