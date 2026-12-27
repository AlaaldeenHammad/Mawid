/**
 * Mawid gallery demo: keyboard (docs/gallery/keyboard.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// click into the grid, then: arrows move the slot cursor, Enter opens its menu,
// Up/Down on an appointment go to the next one, Delete removes, T today, D/W/F views, / search
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15 }];
const cal = create(container, {
  resources, label: 'Appointments, Dermatology', view: 'day', firstHour: 7, lastHour: 15,
  timespans: sample.hours({ resources }),
  events: sample.events({ resources })
});
cal.on('createRequest', ctx => cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'Booked by keyboard' }));
cal.on('editRequest', event => cal.toast(`Edit ${event.title}: your form opens here`));
// #endregion demo
