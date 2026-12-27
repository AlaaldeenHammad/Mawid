# Security

What Mawid does to keep a page safe, and the few things a host has to do itself.

## Text is escaped

Every piece of data Mawid shows is escaped before it becomes markup: names, references, labels, clinic names, messages. A patient called `<b>Ali</b>` shows as that text, not in bold. Colours from data pass a filter that accepts only colour values.

## What the host must escape

A few hooks return markup that Mawid inserts as it is, because the host wrote it:

| Hook | What to do |
|---|---|
| `templates.hoverCard(event, h, ctx)` | Build the markup with the `h` tag it receives (it escapes every value), or escape data with `esc()` |
| `drawer.open({ content })` | `content` is an element you built, or a function `(body, h)` that fills the drawer's body. Use `textContent`, elements or `h`; escape data you put in `innerHTML` |

Fields from `templates.capsule()` are escaped like any other data.

## Content-Security-Policy

Mawid works under a strict policy with no `'unsafe-inline'`, for example:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'
```

- Load `mawid.css` (or `mawid.min.css`) as a file. Mawid adds no `<style>` elements.
- Mawid's markup has no inline `style` attributes. Positions and colours are set from script, which the policy allows.
- Mawid uses no `eval`, no `new Function` and no inline event handlers.
- If your `hoverCard` template writes `style="…"`, that attribute is blocked under such a policy. Use a class instead.

`tests/e2e/csp.spec.js` loads the built package under this policy in Chromium, Firefox and WebKit, and fails on any violation.

## Links

A resource's `href` becomes the clinic panel's "open in a new tab" link only if it is `http:`, `https:` or relative. `javascript:`, `data:` and other schemes are dropped. The link opens with `rel="noopener"`.

## Network and storage

- **Network:** Mawid makes no requests of its own. All data comes from your provider's functions, which you write.
- **Storage:** the clinic panel keeps its open state, favourite and recent clinic ids, and folded groups in `localStorage`, under `mawid.resourcePicker`. Pass `picker: { storageKey: null }` to keep nothing.

## Reporting a vulnerability

Report it privately to the maintainer, not in a public issue.
