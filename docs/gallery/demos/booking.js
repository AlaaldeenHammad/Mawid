/**
 * Mawid gallery demo: booking (docs/gallery/booking.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// stretch over free slots (or double-click one) to book; drag to move, drag the edge to resize
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15, capacity: { perSlot: 1 } }];
const cal = create(container, {
  resources, view: 'day', firstHour: 7, lastHour: 15,
  drag: { move: true, resize: true, create: true },
  timespans: sample.hours({ resources }),
  events: sample.events({ resources, fill: 0.3 })
});

cal.on('createRequest', ctx => ctx.open({
  title: 'Book appointment',
  content: body => { body.innerHTML = '<label>Name <input name="name" value="Ana Silva"></label>'; },
  actions: [
    { id: 'cancel', label: 'Cancel' },
    { id: 'save', label: 'Book', primary: true, run: async h => {
      await cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: h.body.querySelector('input').value });
      h.close('saved');
    } }
  ]
}));

cal.on('eventMove', (event, previous) => cal.toast(`Moved ${event.title}`, {
  action: { label: 'Undo', run: () => cal.events.update(event.id, { start: previous.start, end: previous.end, resourceId: previous.resourceId }) }
}));
// #endregion demo
