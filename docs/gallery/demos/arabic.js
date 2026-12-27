/**
 * Mawid gallery demo: arabic (docs/gallery/arabic.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// Arabic, right to left, Arabic-Indic digits, Hijri dates under the Gregorian ones
const resources = [{ id: 'derm', name: 'الجلدية', slotMinutes: 15 }, { id: 'card', name: 'القلب', slotMinutes: 20 }];
create(container, {
  resources, locale: 'ar', digits: 'arab', hijri: 'secondary', enableMultiMode: true,
  view: 'workweek', firstHour: 8, lastHour: 15,
  timespans: sample.hours({ resources }),
  events: sample.events({ resources, titles: ['لينا حداد', 'عمر صالح', 'سامي عودة', 'نور عزيز', 'رانيا فارس', 'زيد أمين'] })
});
// #endregion demo
