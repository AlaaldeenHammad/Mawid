/**
 * Mawid gallery demo: plugin (docs/gallery/plugin.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';
import { rememberView } from './plugins/remember-view.js';

// change the view or the mode, then reload the page: the calendar comes back as you left it
const resources = [{ id: 'derm', name: 'Dermatology' }, { id: 'card', name: 'Cardiology' }, { id: 'ent', name: 'ENT' }];
const cal = create(container, {
  resources, enableMultiMode: true, firstHour: 8, lastHour: 15,
  timespans: sample.hours({ resources }),
  events: sample.events({ resources })
});
cal.use(rememberView, { key: 'mawid-gallery.plugin' });
// #endregion demo
