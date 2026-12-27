# Accessibility

Mawid is built to be used with a keyboard, a screen reader, or a mouse and a finger. This page lists what Mawid does, what the host must do, and the known limits.

## What Mawid does

**Keyboard.** Every action except dragging has a key. The full map is in `api.md` (Keyboard map).
- The grid has a **slot cursor**: its first tab stop. The arrows move it slot by slot, mirrored in Arabic. Enter opens the slot's menu, which offers to book there.
- On an appointment, Enter opens its menu, Delete removes it, and Up/Down go to the previous or next appointment.
- Menus, the mini calendar, the drawer and the clinic panel each keep their own keys. Focus returns to where it was when they close.
- `/` jumps to the clinic search. T, D, W, F and M switch day, view and mode.

**Screen readers.**
- The calendar is a labelled region (option `label`). Each day is a named group; today's name ends in "Today".
- Each appointment is read out as its name, reference, time and status. The slot cursor reads its day, time and free places ("Monday, 14 December 09:20–09:30. 3 of 3 places free").
- Results are announced in a polite live region: "Moved to 10:00", "Now 09:00–09:30", "Next free slot: …", refusals with their reason, and saves that failed and were put back, with the server's own reason when it gave one (`userMessage`).
- After a delete, focus goes to the slot cursor where the appointment was, so a keyboard user keeps their place.
- Keyboard hints drawn on screen ("Del", "/") aren't read out; the controls carry `aria-keyshortcuts` instead.
- `cal.toast(text, { announce })` lets the host announce its own results the same way.
- Menus use `role="menu"`. The drawer and the booking modal are modal dialogs, and Tab stays inside them. The mode switch is a radio group. Toggles carry `aria-pressed` or `aria-expanded`.

**Motion.** With *reduce motion* set in the operating system, scrolling is instant and transitions and the loading animation stop.

**Windows high contrast** (`forced-colors`). The system replaces every colour, so Mawid marks states with what's left: appointments get a frame (dashed while saving), the slot cursor and focus an outline in the system's Highlight, the chosen view and mode the Highlight colours, and blocked, full and failed time a pattern.

**Zoom and small screens.** At 200% and 400% zoom (640 and 320 CSS pixels wide) the page doesn't scroll sideways, every control stays on screen, and menus and the drawer fit. The grid itself scrolls in both directions, as a two-dimensional table may.

**Colour and contrast.** The light and dark themes meet WCAG AA contrast. An appointment's status is also written on it as a word, not only shown as a colour.

**Right to left.** The layout, the order of columns and the arrow keys all mirror (`localisation.md`).

**Tested.** Every CI run, in Chromium, Firefox and WebKit:
- [axe](https://github.com/dequelabs/axe-core) fails on any serious or critical finding. The states checked are: single and multi mode, the mini calendar, the drawer, toasts, light and dark, English and Arabic, four brand colours (`tests/e2e/shell.spec.js`), high contrast, and 320 and 640 pixels wide (`tests/e2e/a11y.spec.js`). One finding is accepted on purpose, `label-content-name-mismatch` on appointments: the spoken label can't repeat every visible digit in the same order.
- What a screen reader is given is pinned: the names and roles of the calendar's parts (accessibility-tree snapshots), what each result announces, and where focus goes (`tests/e2e/a11y.spec.js`).
- A person checks the rest with real screen readers before each release: `accessibility-testing.md`.

## What the host must do

| | Why |
|---|---|
| Give the calendar a name: `create(el, { label: 'Appointments, Dermatology' })` | A page with several regions needs each one named |
| Label every field in your forms (`<label>`) and put the first field first | Mawid's drawer moves focus into the form, but it can't label your fields |
| Keep brand colours readable. Check `tokens` (`theming.md`) against the background in both themes | Mawid can't check your colours for you |
| Announce what your own code does: `cal.toast('Booked for 10:00')` | A booking saved in your form is your result, not Mawid's |
| Build `hoverCard` content from text and simple markup | It's read out as a tooltip; interactive elements inside it can't be reached |

## Known limits

- **Moving and resizing need a pointer.** There is no keyboard drag. A keyboard user changes an appointment's time through the host's edit form (`editRequest`, from the appointment's menu). A host that handles `editRequest` covers this.
- **Appointment status colours** are gone in high-contrast mode. The status is still written on each appointment and read out, so nothing depends on the colour.
- **Firefox's emulated high-contrast palette** pairs Highlight with white at 2.9:1. In real high-contrast mode both colours come from the user's own theme.

Report an accessibility problem as an issue. Say which browser and screen reader you used.
