/**
 * Mawid gallery demo: multi (docs/gallery/multi.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// several clinics side by side for one day; the clinic panel adds and removes them
const resources = {
  groups: [{ id: 'out', name: 'Outpatient' }, { id: 'img', name: 'Imaging' }],
  items: [
    { id: 'derm', name: 'Dermatology', groups: ['out'] },
    { id: 'card', name: 'Cardiology', groups: ['out'], slotMinutes: 20 },
    { id: 'ent', name: 'ENT', groups: ['out'] },
    { id: 'xray', name: 'X-ray', groups: ['img'], slotMinutes: 10 },
    { id: 'mri', name: 'MRI', groups: ['img'], slotMinutes: 30 }
  ]
};
const cal = create(container, {
  resources, enableMultiMode: true, maxColumns: 8, firstHour: 7, lastHour: 17,
  picker: { open: false, storageKey: null },
  defaultSelection: active => [active, 'card', 'ent', 'xray'],     // given the working clinic's id
  timespans: sample.hours({ resources: resources.items }),
  events: sample.events({ resources: resources.items, fill: 0.35 })
});
cal.setMode('multi');                     // or press M
// #endregion demo
