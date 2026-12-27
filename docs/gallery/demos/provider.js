/**
 * Mawid gallery demo: provider (docs/gallery/provider.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// a provider on a slow fake network (0.4–1.2 s per answer): days load as you navigate,
// come back at once from the cache, and requests for days that left the screen are cancelled
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15 }, { id: 'card', name: 'Cardiology', slotMinutes: 20 }];
const cal = create(container, {
  resources, enableMultiMode: true, firstHour: 7, lastHour: 17,
  provider: sample.provider({
    events: sample.events({ resources, days: 60 }),
    timespans: sample.hours({ resources, days: 60 }),
    latency: [400, 1200]
  })
});
cal.on('load', ({ resourceIds, from, to }) => console.log('loaded', resourceIds.join(','), from.slice(0, 10), '→', to.slice(0, 10)));
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Booked' }));
// #endregion demo
