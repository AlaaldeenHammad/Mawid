# Plugins

A plugin adds a feature to a calendar without changing Mawid: a saved view, an audit log, extra shortcuts, a house rule. It's a plain object with an `install` function.

```js norun
cal.use(plugin, options);
```

## Writing one

```js
import { create } from '@alaaldeen.hammad/mawid';

// a plugin that counts the bookings made in this session and tells the host every 3rd one
const bookingCounter = {
  install(cal, { every = 3 } = {}) {
    let count = 0;
    const off = cal.on('eventCreate', event => {
      count++;
      if (count % every === 0) cal.emit('counter:milestone', count, event);
    });
    return () => off();          // the clean-up: cal.destroy() runs it
  }
};

const cal = create('#cal', { date: '2026-12-20', view: 'day', resources: [{ id: 'R1' }], events: [] });
cal.use(bookingCounter, { every: 2 });
cal.on('counter:milestone', n => console.log(`${n} bookings`));

for (const h of ['09', '10']) await cal.events.add({ resourceId: 'R1', start: `2026-12-20T${h}:00`, end: `2026-12-20T${h}:15` });
// logs: '2 bookings'
```

| Part | What it does |
|---|---|
| `install(cal, options)` | Called once, at once, by `cal.use()`. `cal` is the instance; `options` is the second argument of `use()`, as given |
| The return value | A function, optional. `cal.destroy()` runs it after the `destroy` event, before requests are cancelled. Remove anything you added outside the calendar here: timers, `window` listeners, elements |
| `cal.use()` | Returns the instance, so calls can be chained. Throws `E_CONFIG_INVALID` when the object has no `install` function |

Install plugins right after `create()`. The first load has already started by then (`lifecycle.md`).

## What a plugin can use

Everything public, and nothing else:

- **Events:** `cal.on()` for any event in `events.md`. `on()` returns its own remover; collect them and call them in the clean-up.
- **Vetoes:** a `before…` listener that returns `false` stops the change, exactly as a host listener does. A plugin's rule and the host's rules all have to agree.
- **The API:** `cal.set()`, `cal.events`, `cal.check()`, `cal.toast()`, `cal.drawer`… (`api.md`).
- **Its own events:** `cal.emit(name, …args)` sends an event to the calendar's listeners; `cal.ask(name, …args)` runs one as a before-event and resolves `false` on a veto. Prefix the names with the plugin's name (`counter:milestone`) so they can't clash with Mawid's events.
- **Its own UI:** add elements next to `cal.el`, not inside it. The markup inside `cal.el` is internal and can change in any release (`stability.md`).

Don't rely on anything that isn't documented: internal functions, the `.mw-*` class names, or the order of unrelated listeners.

## The example: remember the view

`examples/plugins/remember-view.js` brings a calendar back as the user left it after a reload: the view, the mode, the working clinic and the clinics side by side. It shows every part of a plugin in about 75 lines, with comments: options, reading saved state and checking it is still valid, listening, and cleaning up.

```js norun
import { create } from '@alaaldeen.hammad/mawid';
import { rememberView } from './plugins/remember-view.js';

const cal = create('#cal', { resources, provider, enableMultiMode: true });
cal.use(rememberView, { key: 'myapp.calendar' });          // { keepDate: true } restores the day as well
```

| Option | Default | |
|---|---|---|
| `key` | `'mawid.view'` | The storage key. Give each calendar on a page its own |
| `keepDate` | `false` | Restore the date too. By default the calendar opens on today |
| `storage` | `localStorage` | Any object with `getItem` and `setItem` (`sessionStorage`, an in-memory store in tests) |

What it does with bad input:
- A clinic that no longer exists is skipped.
- An unknown view is skipped.
- Multi mode is restored only if `enableMultiMode` is on.
- Unreadable saved data is ignored.
- Blocked storage turns the plugin off quietly.

`tests/dom/plugin-remember-view.test.js` checks each of these.

## Sharing a plugin

A plugin is just a module. Publish it as `mawid-plugin-<name>` and list `@alaaldeen.hammad/mawid` as a peer dependency, so the host's copy of Mawid is used. Document which Mawid versions it was tested with: it depends only on the public API, so it keeps working across minor versions (`stability.md`).
