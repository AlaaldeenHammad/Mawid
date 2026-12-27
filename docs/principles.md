# Mawid: product and architecture principles

These are the standing rules for all Mawid work. Check a new feature against them before building it.

## 1. Familiar first, better second

Mawid is built for scheduling desks whose staff already know a classic scheduler (dhtmlxScheduler-style screens). A user should recognise Mawid on the first day and find it easier by the end of the first week.

- **Keep the workflow people know:** start from how classic schedulers do the task (screens, order of steps, names, shortcuts) before designing something new.
- **Keep what users rely on:** resource groups, the resource list, right-click menus, overbook rules and "open in a new tab" stay where users expect them.
- **Improve the friction points:** fix what is slow or error-prone at real scale, such as 50+ resources, long names, Arabic, small screens or repeated clicks. Don't redesign what already works.
- **Don't copy the look:** the familiar workflow is the reference; an old visual design isn't. Use the Mawid design tokens.

| Classic scheduler | Mawid keeps | Mawid adds |
|---|---|---|
| A resource drawer with folding groups | Same groups and order, names sorted, current resource marked, open in a new tab | Search in English and Arabic, favourites, recent, an "open today" filter, multi-select, a slim rail when collapsed |
| Click a resource to load it, and the drawer closes | Same on narrow screens (overlay) | On wide screens the panel stays docked, and one click changes the resource |

## 2. Quality bar (never traded away)

1. **UX:** modern, intuitive and calm.
2. **Code:** clean, scalable, maintainable code, with small modules and no clever tricks.
3. **Performance:**
   - render only what changed;
   - fetch each resource-day once;
   - register listeners once;
   - no layout loops.
4. **Configuration:** extensible through options, callbacks and CSS tokens, not forks.
5. **Backward compatibility:** a new option defaults to the old behaviour. For example, `enableMultiMode` defaults to `false`.
6. **Accessibility and RTL:** keyboard access, focus rings, reduced motion, Arabic mirroring and digits. These count from the first version, not as polish.

## 3. Package boundaries

Mawid is an independent scheduler package. Any application can use it; none is built into it.

- **The core stays generic:** `src/core`, `src/render` and `src/ui` know "resources", "groups", "events", "columns" and "slots". They never know a particular backend, its permission keys, its record numbers or its business rules.
- **The host supplies the domain:** resource data, names in each language, colours, badges, availability, permissions and business rules come from the host application through options and callbacks (`provider`, `can`, `countsTowardSlot`, `isOverbook`, `templates`, `contextMenu`, ...).
- **One engine for every mode:** single and multi-resource modes share the renderer, store, capsules, menus, drag and stretch-to-select. A mode is only a different column set.
- **Plain JS:** framework-agnostic and free of runtime dependencies. It loads as an ES module or as a `<script>` (`window.Mawid`). Styles use only `--mw-*` tokens.
- **No over-engineering:** add an abstraction when a second real use needs it, not before.
- **The server is the authority:** Mawid helps the user choose; the host's server still validates every booking (permissions, capacity) and Mawid reverts a change the server refuses.
- **No host code in this repository:** no code, data or internal documents from any application that uses Mawid. Examples and tests use synthetic data only (`fixtures/`).

| Module | Knows | Doesn't know |
|---|---|---|
| `src/core/` (`createEngine`) | options, events, store, wall-clock dates, layout and capacity, data loading, modes | the DOM, any backend |
| `src/views/timegrid.js` | drawing the day, week and multi-resource grids | where data comes from |
| `src/interaction/` | pointer, drag, resize, stretch, keyboard | what a booking means to the host |
| `src/ui/` | toolbar, mini calendar, resource panel, menu, cards, toasts, drawer | permissions, forms' content |
| `src/render/capsules.js` | appointment capsule markup and themes | where appointments come from |

## 4. How to apply

- **Before a feature:**
  1. Write down the workflow users have today in classic schedulers.
  2. Design the improvement on top of that workflow.
  3. Keep the domain out of the core: if a rule belongs to one kind of host, make it an option or a callback.
- **For each option:** document it in `docs/guide/options.md` (the contract tests check it), with a default that keeps the old behaviour.
- **To verify:** in the browser, both modes, English and Arabic, light and dark, and with the tests (`npm run check`, `npm run contract`, `npm run e2e`).
