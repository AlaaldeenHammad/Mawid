# A slow network

The data comes from a provider on a fake network that takes up to 1.2 seconds per answer. Days load as you move, come back at once from the cache, and requests for days you left are cancelled. The browser console logs each load.

<MawidDemo name="provider" :height="560" />

<<< @/gallery/demos/provider.js#demo

More: `providers.md`. The demo runs on the documentation site; on GitHub, its code is [`demos/provider.js`](demos/provider.js).
