# Localisation

Mawid ships English (`en`) and Arabic (`ar`), both complete. You can switch language at run time, override single strings, or add a language.

## Options

| Option | Values | |
|---|---|---|
| `locale` | `'en'`, `'ar'`, or a code you registered | The strings and the names of days and months. `'ar-JO'` uses `'ar'`; an unknown code falls back to English |
| `dir` | `'auto'` (default), `'ltr'`, `'rtl'` | `'auto'` takes the direction from the language pack |
| `digits` | `'latn'` (0–9), `'arab'` (٠–٩) | Digits in times, dates and counts |
| `hijri` | `false`, `'secondary'`, `'primary'` | Hijri dates under the Gregorian ones, or the other way round. They come from the browser's Umm al-Qura calendar |
| `hijriAdjust` | −3…3 | Shift the Hijri date by days, for local moon sighting |
| `weekStart`, `workDays` | 0 = Sunday … 6 | The first day of the week and the days of the work week |

All of them can change with `cal.set()`, without a reload:

```js
import { create } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { locale: 'ar', digits: 'arab', hijri: 'secondary', date: '2026-12-20', resources: [{ id: 'R1', name: 'الجلدية' }], events: [] });
cal.flush();                                  // draw now instead of in the next frame
console.log(cal.el.getAttribute('dir'));      // 'rtl'
cal.set({ locale: 'en', digits: 'latn', hijri: false });
cal.flush();
console.log(cal.el.getAttribute('dir'));      // 'ltr'
```

In right-to-left, the whole layout mirrors: the time scale, the columns, the menus, and the arrow keys (`api.md`, keyboard map).

## Change some strings

`locales.register(code, strings)` with an existing code changes only the strings you give. The rest stay.

```js
import { create, locales } from '@alaaldeen.hammad/mawid';

locales.register('en', {
  ref: 'MRN',                                          // the label of the reference; not shown without one
  status: { walkin: 'Walk-in patient' },               // one entry of a group; the others stay
  reasons: { full: 'No room left in this slot.' }
});
console.log(locales.pack('en').status.scheduled);     // 'Scheduled': unchanged
```

Register before you create the calendar, or call `cal.render()` afterwards. A pack is shared by every calendar on the page.

## Add a language

```js
import { create, locales } from '@alaaldeen.hammad/mawid';

locales.register('fr', {
  dir: 'ltr',
  days: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  daysLong: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  now: 'Maintenant',
  slots: n => (Number(n) === 1 ? '1 créneau' : `${n} créneaux`),
  shell: { today: "Aujourd'hui" }
});
console.log(locales.codes());                          // ['en', 'ar', 'fr']
const cal = create('#cal', { locale: 'fr', resources: [{ id: 'R1' }], events: [] });
```

- **A new language starts as a copy of English, without the names.** Every string you leave out stays English. Day and month names don't: without `days`, `daysLong` and `months`, the browser writes them in your language (`Intl`). Giving the lists (Sunday first) is optional, and makes the first paint a little faster.
- **Set `dir: 'rtl'`** for a right-to-left language (Hebrew, Persian, Urdu…). The copy of English is `'ltr'`.
- **Strings with values are functions.** They receive values already formatted, with the right digits: `slots: n => …`, `booked: (a, b) => …`. Keep the same arguments in the same order.
- **Groups merge one level deep:** `status`, `reasons`, `echo`, `menu`, `shell` and `picker`. Within them, give only the entries you change. `days`, `daysLong` and `months` are lists, so they are replaced whole.

## Different words for one calendar

A pack is shared by the whole page. To give one calendar its own words, register them under a private code: the language, `-x-`, and a name of your choice (letters and digits, up to 8 in each part).

```js
import { create, locales } from '@alaaldeen.hammad/mawid';

locales.register('ar-x-dental', { ref: 'رقم الموعد' });    // the rest comes from 'ar'
const cal = create('#cal', { locale: 'ar-x-dental', digits: 'arab', hijri: 'secondary', date: '2027-01-04', view: 'day', resources: [{ id: 'R1' }], events: [] });
cal.flush();
console.log(cal.el.getAttribute('dir'));               // 'rtl'
console.log(cal.el.querySelector('.hij').textContent); // '٢٦ رجب'
```

- **It starts as a copy of its language**, so give only the strings that differ. A regional code (`ar-JO`) works the same way. Later changes to `'ar'` don't reach the copy: make them first.
- **Upper or lower case makes no difference:** `ar-JO` and `ar-jo` are one code.
- **Dates and digits follow the language before `-x-`**, Hijri dates included.

## What a pack holds

The English pack, `locales.pack('en')`, is the reference: 133 entries (a list of names counts as one). The source is `src/i18n/index.js`, and the type is `Pack` in the shipped types.

| Group | Count | What |
|---|---|---|
| top-level | 33 | `dir`, capsule and header texts, counts, gesture tips and messages, the slot cursor text, `ref`, `now` |
| `status` | 7 | Appointment statuses: `scheduled`, `checkedin`, `noshow`, `walkin`, `overbook`, `referral`, `draft` |
| `reasons` | 18 | Why an action was refused: `past`, `blocked`, `full`, `overbookLimit`… These appear in toasts and in `refused` events |
| `echo` | 5 | Words spoken while dragging over slots: free, partial, full, closed |
| `menu` | 7 | Context menu items |
| `shell` | 35 | Toolbar, mini calendar, toasts, drawer, failure messages |
| `picker` | 25 | The clinic panel |
| `days`, `daysLong`, `months` | 3 lists (7, 7, 12 names) | Sunday and January first |

To find a key, search the English pack for the text you see on screen. Every key in English is also in Arabic; `tests/unit/i18n.test.js` checks that.

## Host texts

Mawid translates only its own texts. What the host supplies is shown as given: clinic names, appointment titles, `legend` labels, menu items from `contextMenu.items`, `userMessage` from a refused save, and the forms in the drawer. Translate those in the host.
