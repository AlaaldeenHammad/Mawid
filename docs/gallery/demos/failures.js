/**
 * Mawid gallery demo: failures (docs/gallery/failures.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// every 3rd load fails: the failed column is hatched, one message offers Retry.
// Saves at 12:00 or later are refused by the "server", and put back with its message.
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15 }];
const cal = create(container, {
  resources, view: 'day', firstHour: 7, lastHour: 15,
  loading: { timeout: 5000, retry: 0 },
  provider: sample.provider({
    events: sample.events({ resources, days: 60, fill: 0.3 }),
    timespans: sample.hours({ resources, days: 60 }),
    latency: [300, 700],
    failLoads: 3,
    refuse: change => change.event && change.event.start.slice(11) >= '12:00' ? 'Afternoon slots are kept for emergencies.' : null
  })
});
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Booked' }));
// #endregion demo
