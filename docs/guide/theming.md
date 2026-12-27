# Theming

Mawid's look comes from CSS custom properties on `.mawid`. A host changes the brand with the `tokens` option or its own stylesheet; it never needs to override Mawid's selectors.

## Light and dark

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { theme: 'dark', resources: [{ id: 'R1' }], events: [] });
cal.set({ theme: 'light' });
```

`theme` sets `data-theme` on `.mawid`; the dark values are in `mawid.css` under `.mawid[data-theme="dark"]`.

## Brand colours: `tokens`

Each key becomes a custom property on the calendar: `{ accent: '#00538E' }` sets `--mw-accent`. A later `set({ tokens })` **replaces** the whole set; a token left out goes back to the stylesheet value, so switching brands never leaves old colours behind.

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { resources: [{ id: 'R1' }], events: [], tokens: { accent: '#00538E', 'accent-ink': '#FFFFFF', 'ink-3': '#5F6779' } });
cal.set({ tokens: { accent: '#7A1F2B' } });           // 'accent-ink' and 'ink-3' return to the defaults
```

| Token | Use |
|---|---|
| `accent`, `accent-ink`, `accent-soft` | Brand colour, text on it, tints (selection, today, focus) |
| `paper`, `surface`, `surface-2` | Page background, panels, raised areas |
| `ink`, `ink-2`, `ink-3` | Text: main, secondary, faint |
| `line`, `line-strong` | Grid lines and borders |
| `ok`, `bad`, `ob`, `now` | Success, error, overbook, current-time colours |
| `referral`, `walkin` | Status accents |
| `font`, `font-display` | Body and display fonts |
| `r-shell`, `r-card`, `r-ctl`, `r-pop` | Corner radii |
| `shadow-rest`, `shadow-hover`, `shadow-lift`, `shadow-pop` | Elevation |
| `dur`, `ease` | Motion (reduced automatically with `prefers-reduced-motion`) |
| `gutter`, `scale-w` | Layout: column gutter, time-scale width |

**Contrast is the host's responsibility for its own colours.** Text tokens (`ink-3` especially) need 4.5:1 against `paper` in both themes; Mawid's defaults pass axe in light and dark.

## Capsule themes

Appointments ("capsules") have four designs, all from the same markup and rules:

| `capsuleTheme` | Idea | CSS |
|---|---|---|
| `ticket-stub` (default) | A ticket with a time stub | in `mawid.css` |
| `classic-card` | A plain card | `themes/classic-card.css` |
| `transit-line` | A line with stops | `themes/transit-line.css` |
| `patient-coin` | A round patient badge | `themes/patient-coin.css` |

Load the theme's CSS, then `cal.set({ capsuleTheme: 'transit-line' })`.

## Templates

`templates.capsule(event, { timespan, resource })` returns fields for the capsule (`text`, `ref`, `exam`, `status`, `color`, `accessLabel`, …), so a host maps its own data without touching markup. `templates.hoverCard(event, h, ctx)` replaces the hover card's content (return `''` for none). Use `h`/`esc` (exported) so data is escaped.

## Right to left and digits

`locale: 'ar'` sets `dir="rtl"` and the Arabic strings; `digits: 'arab'` shows Arabic-Indic digits; `hijri: 'secondary'` adds the Hijri date. Layout uses logical properties, so start and end swap without extra CSS.

## Class names

Mawid's classes start with `mw-` (and `mwp-` in the clinic panel). They are not a stable API before 1.0; style through tokens where you can.
