# Errors and warnings

Mawid throws `MawidError` (`err.code`, `err.message`, `err.details`) only for programming mistakes: a bad container, an invalid event, a call on a destroyed instance. Everything that can happen at run time (a bad option value, a failed load, a refused save) is reported, never thrown at the page:

- **Warnings** go to the `warning` event (`{ code, message, cause }`). With `dev: true` they are also written to `console.warn` (`troubleshooting.md`, Debugging).
- **Failed loads** go to `loadError`, and **refused saves** to `commitError` (`events.md`). The promise from `events.add/update/remove` also rejects with the provider's own error.

The codes are stable: `CODES` (exported) lists them. A code is never renamed or reused for something else.

## Codes

| Code | Kind | When | What to do |
|---|---|---|---|
| `E_CONFIG_UNKNOWN` | warning | An option name Mawid doesn't know | Check the spelling (`options.md`) |
| `E_CONFIG_INVALID` | warning (thrown by `create()` for a bad container, rejected by `setView()` for an unknown view) | An option value outside its range or type; the old value stays | Use a valid value |
| `E_CONFIG_INIT_ONLY` | warning | `set()` of an option read only at `create()` (`resources`, `provider`, …) | Use the method the message names, e.g. `cal.resources.set()` |
| `E_DESTROYED` | thrown | A method called after `destroy()` | Create a new instance |
| `E_PROVIDER_SHAPE` | thrown by `create()` | The provider has no `events()` function, or another member isn't a function | Fix the provider object |
| `E_PROVIDER_RESPONSE` | `loadError` | `events()` or `timespans()` resolved to something other than an array; not retried | Return arrays |
| `E_LOAD_TIMEOUT` | `loadError` | No answer within `loading.timeout`; the request was aborted | Check the server, or raise the limit |
| `E_EVENT_INVALID` | thrown by `create()`, rejected by `events.add()`; a **warning** for provider data (0.9.2) | An event or timespan without an id, with an unreadable date, or not ending after it starts. From the provider, the record is skipped and the rest of the load is shown; the warning has `skipped` (`[{ error, input }]`) and `query` | Fix the data (on the server for provider records) |
| `E_EVENT_DUPLICATE` | rejected by `events.add()` | `events.add()` with an id that already exists | Use `update()`, or a new id |
| `E_EVENT_NOT_FOUND` | rejected | `events.update()` / `remove()` of an id that isn't loaded | |
| `E_DATE_INVALID` | thrown | A date Mawid can't read (`date.parse`) | Use a wall string, a `Date` or epoch ms |
| `E_HANDLER` | warning | A host function threw: an event listener, `can`, a template or a menu builder. Mawid went on (`can` counts as "no") | Fix the handler (`cause` holds the error) |
| `E_DEPRECATED` | reserved | Not raised yet: the first use of something deprecated will warn once with this code, naming its replacement (`stability.md`) | Move to the replacement before the next major release |
| `E_VETOED` | reserved | Not raised in 0.9: a veto resolves `false` (`setDate()`, `setView()`) instead of throwing | |
| `E_SETUP` | warning | The host's setup looks wrong, and Mawid carries on. Always: a second calendar created in an element that still holds one (no `destroy()`), or appointments from the provider for resources it wasn't asked for, which aren't shown (`stray`, `query`). With `dev: true`, one second after `create()`: the CSS isn't loaded, or the calendar has no height | Follow the message (`troubleshooting.md`, Debugging) |
| `W_LOAD_RETRY` | warning | A load failed and is being tried again (`loading.retry`) | Nothing; `loadError` follows if every try fails |

## Example

```js
import { create, MawidError, CODES } from '@alaaldeen.hammad/mawid';

const cal = create('#cal', { resources: [{ id: 'R1' }], events: [] });
const warnings = [];
cal.on('warning', w => warnings.push(w.code));
cal.set({ slotHeight: 5000 });                          // out of range
console.log(warnings);                                   // ['E_CONFIG_INVALID']

try { create('#no-such-element'); }
catch (e) { console.log(e instanceof MawidError, e.code === CODES.E_CONFIG_INVALID); }   // true true

cal.destroy();
try { cal.setView('day'); } catch (e) { console.log(e.code); }                            // 'E_DESTROYED'
```
