# Gallery

Every feature, live, with its code next to it. Each demo is one file in `docs/gallery/demos/`: the page runs that file on the built package and shows it as the code, so the two always match. **Open in the playground** under a demo lets you change it.

In a demo, `container` is the element it draws into and `sample` gives synthetic data and a fake server. Everything else is Mawid's public API.

## Calendar

| | |
|---|---|
| [Views](views.md) | Day, work week, week |
| [Several clinics](multi.md) | Clinics side by side, the clinic panel |
| [Capacity and overbooks](capacity.md) | Places per slot, daily overbook limit, blocked time |
| [Booking and moving](booking.md) | Stretch to book, drag, resize, Undo |
| [Keyboard](keyboard.md) | The slot cursor and the keys |
| [Menus and cards](menus.md) | Quick actions, host menu items, hover cards |

## Data

| | |
|---|---|
| [A slow network](provider.md) | Loading per day, cache, cancelling |
| [Failures and refusals](failures.md) | Failed days, Retry, refused saves |
| [Without a screen](headless.md) | The rules in `createEngine()` |

## Look and language

| | |
|---|---|
| [Brand and styles](brand.md) | One accent colour, four appointment styles |
| [Arabic and Hijri dates](arabic.md) | Right to left, Arabic digits, Hijri |
| [A plugin](plugin.md) | Remember the view |

## Beyond clinics

Mawid knows resources, slots and capacity, not medicine. With its own words and data, the same calendar books other things:

| | |
|---|---|
| [Meeting rooms](rooms.md) | Rooms side by side, Monday to Friday |
| [A hair salon](salon.md) | Stylists, services, lunch breaks |
| [Sports courts](courts.md) | Hourly slots, a shared court, maintenance |
