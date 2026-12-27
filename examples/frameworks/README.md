# Mawid in React, Vue and Angular

Three small apps with the same calendar: two clinics, a pretend server (`clinic.js`), a light and dark switch, a button that removes the calendar and brings it back, and booking from a free slot. Each one shows the pattern from `docs/guide/lifecycle.md`: create in mount, `set()` for changes, `destroy()` in unmount.

| | Where the calendar lives | Build |
|---|---|---|
| React 19 | [`react/src/Calendar.jsx`](react/src/Calendar.jsx) | Vite |
| Vue 3 | [`vue/src/Calendar.vue`](vue/src/Calendar.vue) | Vite |
| Angular 22 | [`angular/src/app/calendar.component.ts`](angular/src/app/calendar.component.ts) | Angular CLI |

## Run one

```bash
npm run build                      # in the repository root: the package the examples install
cd examples/frameworks/react       # or vue, angular
npm ci
npm run dev                        # or: npm run build, then open dist/index.html through a static server
```

Each `package.json` takes Mawid from this repository (`"file:../../.."`), so the examples always run the current build. In your app, use the version from npm, or the packed file (`installation.md`). `clinic.js` is shared: each app reads it from here.

CI installs the packed package into each app (`npm pack`, then `npm install --no-save` of the file), so the examples build exactly what would be published. `tests/e2e/frameworks.spec.js` then opens each build: the calendar draws, the theme switches, booking works, and removing the calendar leaves nothing behind, with no errors or Mawid warnings in the console.
