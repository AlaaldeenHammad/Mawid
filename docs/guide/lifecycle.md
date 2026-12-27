# Lifecycle

What happens from `create()` to `destroy()`, and how to fit Mawid into a page or a framework component.

## The steps

| Step | What happens | What you do |
|---|---|---|
| **`create(el, options)`** | Synchronous. Builds the calendar inside `el`, reads the options, and **starts loading the days on screen** (with a provider). The grid is drawn in the next animation frame | Keep the instance. Add listeners right away |
| **First load** | The provider's `events()` and `timespans()` are called for the days on screen. `load` fires when they answer, `loadError` if they fail after the retries | `await cal.ready()`, or listen to `load` / `loadError` |
| **Use** | Navigation loads the new days, cancels requests for days that left the screen, and serves cached days at once. Changes are saved optimistically through the provider | Listen to events, call the API |
| **`cal.set(patch)`** | Changes options in place. Nothing is rebuilt; only what the option affects is redrawn or reloaded | Use it for theme, language, hours… (`options.md`) |
| **`cal.destroy()`** | Removes the calendar's elements, closes its popups, emits `destroy`, runs the plugins' clean-ups, cancels requests, removes every listener. Safe to call twice | Call it when the page or component goes away |

After `destroy()`, every method throws `MawidError` with code `E_DESTROYED`; `cal.isDestroyed` is `true`.

## The order of events

```js
import { create } from '@alaaldeen.hammad/mawid';

const provider = { events: async () => [], timespans: async () => [] };
const cal = create('#cal', { date: '2026-12-20', view: 'day', resources: [{ id: 'R1' }], provider });
const seen = [];
for (const name of ['beforeLoad', 'load', 'dateChange', 'destroy']) cal.on(name, () => seen.push(name));

console.log(cal.isLoading);   // true: the first load started inside create()
await cal.ready();
await cal.next();             // the next day
await cal.ready();
cal.destroy();
console.log(seen);            // ['load', 'dateChange', 'beforeLoad', 'load', 'destroy']
```

**The first load starts inside `create()`**, so a listener added afterwards sees its `load` but not its `beforeLoad`. To show your own loading state from the start, read `cal.isLoading` after `create()`, then follow `loadingChange`.

## Several calendars on one page

Each `create()` is independent: its own options, data, cache, keys and listeners. There is no global state, except the language packs (`locales.register()` adds a language for every calendar). Keyboard shortcuts act on the calendar that has the focus.

```js
import { create } from '@alaaldeen.hammad/mawid';

document.body.innerHTML = '<div id="a" style="height:400px"></div><div id="b" style="height:400px"></div>';
const a = create('#a', { resources: [{ id: 'R1', name: 'Dermatology' }], events: [], view: 'day' });
const b = create('#b', { resources: [{ id: 'R2', name: 'Radiology' }], events: [], view: 'week', theme: 'dark' });
console.log(a.view, b.view);   // 'day' 'week'
a.destroy(); b.destroy();
```

## In a framework

Mawid owns the DOM inside its container. Give it an empty element, create it when the component mounts, and destroy it when the component unmounts. Pass later changes with `cal.set()` instead of creating a new calendar. The same pattern in React, Vue and Angular follows.

Each snippet is taken from a small working app in `examples/frameworks/` in the repository: two clinics, a theme switch, booking, and a button that removes the calendar and brings it back. CI builds all three from the packed package and tests them in three browsers.

**React:**

```jsx
import { useEffect, useRef } from 'react';
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

export function Calendar({ resources, provider, theme }) {
  const el = useRef(null);
  const cal = useRef(null);

  useEffect(() => {
    cal.current = create(el.current, { resources, provider, theme });
    return () => cal.current.destroy();       // StrictMode mounts twice in development: this cleans up the first
  }, []);                                     // create once; resources and provider are create-only

  useEffect(() => { cal.current?.set({ theme }); }, [theme]);

  return <div ref={el} style={{ height: 720 }} />;
}
```

**Vue 3:**

```vue
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

const props = defineProps(['resources', 'provider', 'theme']);
const el = ref(null);
let cal = null;                               // a plain variable: don't make the instance reactive

onMounted(() => { cal = create(el.value, { resources: props.resources, provider: props.provider, theme: props.theme }); });
onBeforeUnmount(() => cal?.destroy());
watch(() => props.theme, theme => cal?.set({ theme }));
</script>

<template><div ref="el" style="height: 720px"></div></template>
```

**Angular** (signal inputs; zoneless, the default since Angular 21):

```ts
import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, effect, inject, input, viewChild } from '@angular/core';
import { create, type MawidInstance, type Provider, type Resource } from '@alaaldeen.hammad/mawid';

@Component({
  selector: 'app-calendar',
  template: '<div #host style="height: 720px"></div>'
})
export class CalendarComponent implements AfterViewInit, OnDestroy {
  readonly resources = input.required<Resource[]>();
  readonly provider = input<Provider>();
  readonly theme = input<'light' | 'dark'>('light');
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly zone = inject(NgZone);
  private cal?: MawidInstance;

  constructor() {
    effect(() => { const theme = this.theme(); this.cal?.set({ theme }); });
  }

  ngAfterViewInit() {
    // outside Angular's zone: harmless without zone.js; with it, pointer moves and frames don't run change detection
    this.cal = this.zone.runOutsideAngular(() => create(this.host().nativeElement, { resources: this.resources(), provider: this.provider(), theme: this.theme() }));
    this.cal.on('createRequest', ctx => this.zone.run(() => this.openBookingForm(ctx)));   // back inside for your own UI
  }
  ngOnDestroy() { this.cal?.destroy(); }
  openBookingForm(ctx: unknown) { /* your dialog */ }
}
```

Add the stylesheet to `angular.json`: `"styles": ["node_modules/@alaaldeen.hammad/mawid/dist/mawid.min.css"]`.

The rules are the same in any framework:

- **Don't render children into the container.** The framework must not touch the DOM inside it.
- **Always destroy.** A second `create()` on an element whose calendar wasn't destroyed warns `E_SETUP` ("already holds a calendar"). React's StrictMode mounts twice in development, so a missing cleanup shows at once.
- **Don't store the instance in reactive state.** Vue's `ref()`/`reactive()` or similar wrap it in a proxy. Use a plain variable, `shallowRef`, or `markRaw`.
- **Create-only options** (`resources`, `provider`, `events`, `timespans`, `active`, `defaultSelection`, `dev`, `label`) are read once. Change them through the API (`cal.resources.set()`, `cal.reload()`…), not by creating the calendar again.
- **Server-side rendering:** create the calendar only in the browser (`useEffect`, `onMounted`). Importing the package on the server is safe; `create()` there is not.

## Related

- `plugins.md`: code that installs into a calendar and cleans up with it.
- `providers.md`: loading, caching and saving.
- `api.md`: `ready()`, `isLoading`, `destroy()`.
