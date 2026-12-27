/**
 * Mawid gallery demo: menus (docs/gallery/menus.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// a click pins a card with quick actions; right-click (or long press) opens the menu
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15 }];
const cal = create(container, {
  resources, view: 'day', firstHour: 7, lastHour: 15, menuOnClick: false,
  timespans: sample.hours({ resources }),
  events: sample.events({ resources, statuses: ['scheduled', 'scheduled', 'checkedin'] }),
  quickActions: ev => [
    { id: 'arrive', label: 'Arrived', icon: 'check', disabled: ev.status === 'checkedin' },
    { id: 'call', label: 'Call' }
  ],
  contextMenu: {
    items: (ctx, defaults) => ctx.event ? [...defaults, { id: 'print', label: 'Print slip', run: () => cal.toast(`Printing a slip for ${ctx.event.title}`) }] : defaults
  },
  templates: {
    hoverCard: (ev, h) => h`<b>${ev.title}</b><br>File ${ev.ref}`   // the h tag escapes every value
  }
});
cal.on('quickAction', (action, ev) => {
  if (action === 'arrive') cal.events.update(ev.id, { status: 'checkedin' });
  else cal.toast(`Calling ${ev.title}…`);
});
cal.on('editRequest', event => cal.toast(`Edit ${event.title}`));
// #endregion demo
