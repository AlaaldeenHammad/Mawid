# Stability: versions, the public API and deprecation

Mawid follows [Semantic Versioning](https://semver.org/). This page says what the version number promises, what counts as public, and how something is retired.

## What a version number promises

| Release | From 1.0 | Before 1.0 (0.x) |
|---|---|---|
| **Patch** (1.2.**3**) | Bug fixes only. Code that works keeps working | The same |
| **Minor** (1.**3**.0) | New features, new options with defaults that keep the old behaviour, deprecations. Nothing public is removed or changed incompatibly | May also break the public API. Every break is listed in `CHANGELOG.md` under **Changed (breaking)** |
| **Major** (**2**.0.0) | May remove what an earlier minor deprecated, or change the public API | — |

A bug fix can change behaviour that was never documented, for example a wrong capacity count. That is a patch, and the CHANGELOG says what changed.

## What is public

Semver covers these, exactly as the guides document them:

- **Exports:** the names in `api.md` (Package exports), and in the namespaces (`date`, `layout`, `modes`, `capsules`, `locales`) only the members listed there. `tests/contract/surface.test.js` pins this list.
- **The instance:** the members, arguments and return values in `api.md`.
- **Options:** their names (the snake_case aliases included), defaults, values and meaning (`options.md`).
- **Events:** their names and payloads (`events.md`).
- **Error codes:** `CODES` and their meaning (`errors.md`). A code is never renamed or reused.
- **Types:** the TypeScript types the package ships for the above.
- **Theming:** the CSS custom properties and capsule theme names in `theming.md`.
- **Package entry points:** the paths in `package.json` `exports` (`.`, `./min`, `./css`, `./mawid.css`, `./themes/*`, `./dist/*`). Under `./dist/*`, the file names listed in `installation.md` are public.

## What is not public

These can change in any release, a patch included:

- Any function, module or file not listed above, including namespace members that `api.md` doesn't list, and the files under `src/`.
- The markup: element structure and `.mw-*` class names (style Mawid through the documented custom properties).
- The exact look, timing and animations.
- The wording of messages (`warning` text, labels). Codes are stable, messages are not.

## Deprecation

When something public is retired, this is how it goes:

1. **Announced:** the CHANGELOG lists it under **Deprecated**, and its guide marks it *Deprecated in x.y* with what to use instead.
2. **Warned once at runtime:** the first use emits `warning` with code `E_DEPRECATED`. The message names the replacement and the version that removes it.
3. **Kept for at least one minor release.** Removal happens only in the next major release.

Nothing is deprecated in 1.0. The snake_case option names are permanent aliases, not deprecated.

## Related

- `api.md`: the public exports and instance.
- `security.md`: escaping, the Content-Security-Policy, and what a host must escape itself.
- `../../CHANGELOG.md`: what changed in each version.
