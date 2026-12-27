/**
 * Mawid gallery demo: views (docs/gallery/views.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// day, work week and week: the toolbar switches them (or press D, F, W)
const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 15 }];
create(container, {
  resources, view: 'week', firstHour: 7, lastHour: 17,
  workDays: [0, 1, 2, 3, 4],              // Sunday–Thursday; [1, 2, 3, 4, 5] for Monday–Friday
  weekStart: 0,
  nowStyle: 'veil',                       // past time is veiled; 'line' or 'none'
  timespans: sample.hours({ resources }),
  events: sample.events({ resources })
});
// #endregion demo
