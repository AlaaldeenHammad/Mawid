// @ts-check
/**
 * Mawid scheduler: language packs
 *
 * Phase 2 holds the strings the time grid shows, Phase 3 those of gestures, the context menu
 * and the cards; Phase 4 completes the packs (toolbar, picker) and documents overriding them. A host can register its own language or
 * override single strings: `Mawid.locales.register('ar', { ref: 'رقم الملف' })`.
 * Texts are taken from the approved mockup (English and Arabic).
 *
 * @module mawid/i18n
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

/**
 * @typedef {{
 *   dir: 'ltr'|'rtl',
 *   status: Record<string, string>,
 *   ref: string,
 *   min: (n: string) => string,
 *   patients: (n: string) => string,
 *   expand: string,
 *   booked: (a: string, b: string) => string,
 *   count: (a: string, b: string) => string,
 *   ob: (a: string, b?: string) => string,
 *   noHours: string,
 *   notOpen: string, notLoaded: string,
 *   home: string,
 *   slotLen: (n: string) => string,
 *   now: string,
 *   days?: string[], daysLong?: string[], months?: string[],
 *   reasons: Record<string, string>,
 *   slots: (n: string|number) => string, span: (a: string, b: string) => string,
 *   stretchTip: (r: string, d: string, s: string) => string, stretchOb: (r: string) => string,
 *   moveTip: (from: string, to: string) => string, moved: (d: string) => string, movedTo: (d: string, c: string) => string,
 *   resized: (r: string) => string, removed: (n: string) => string,
 *   free: (f: string, c: string) => string, slotFull: string, outside: string, obLeft: (a: string, b?: string) => string,
 *   echo: { free: string, partial: string, full: string, closed: string, at: (t: string) => string },
 *   menu: { label: string, edit: string, remove: string, newAppt: string, overbook: string, findFree: string, slotAt: (d: string) => string },
 *   nextFree: (d: string) => string, noFree: string,
 *   cursor: (when: string, who: string, usage: string) => string, cardOf: (n: string) => string,
 *   openSingle: (n: string) => string, removeClinic: (n: string) => string,
 *   shell: Record<string, string | ((...a: any[]) => string)>, picker: Record<string, string | ((...a: any[]) => string)>,
 *   [k: string]: any
 * }} Pack
 *   days / daysLong / months: Sunday-first names. When a pack has them, dates are written
 *   without Intl (the first Intl.DateTimeFormat costs ~26 ms on a slow PC: ICU start-up);
 *   packs without them (a host's own language) use Intl.
 */

/** @type {Record<string, Pack>} */
const PACKS = {
  en: {
    dir: 'ltr',
    status: { scheduled: 'Scheduled', checkedin: 'Checked in', noshow: 'No-show', walkin: 'Walk-in', overbook: 'Overbook', referral: 'Referral (locked)', draft: 'New appointment' },
    ref: 'HRN',
    min: n => `${n} min`,
    patients: n => `${n} patients`,
    expand: 'Press to show each patient.',
    booked: (a, b) => `${a} of ${b} places booked`,
    count: (a, b) => `${a}/${b}`,
    ob: (a, b) => (b === undefined ? `OB ${a}` : `OB ${a}/${b}`),   // no b: no daily limit known (overbookPerDay Infinity)
    noHours: 'No clinic hours',
    notOpen: 'Not open today', notLoaded: 'Not loaded',
    home: 'Your clinic',
    slotLen: n => `${n} min`,
    now: 'Now',
    days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    daysLong: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    // Phase 3: gestures, menu, cards (wording from the approved mockup)
    reasons: {
      past: 'Appointments can’t be booked or moved into an earlier day.', blocked: 'That time is blocked.',
      full: 'That slot is full. Pick a slot with a free place.', overbookNotAllowed: 'This clinic doesn’t take overbooks.',
      overbookLimit: 'Overbook limit for this day is reached.', locked: 'This appointment can’t be changed.',
      referral: 'Referral appointments can’t be moved.', fixed: 'This appointment can’t be moved. Cancel it and book a new time.',
      readonly: 'This clinic is read-only.', notAllowed: 'You don’t have permission to do that.', noHours: 'The clinic has no hours on this day.',
      resizeOutside: 'The clinic is closed then. Shorten the appointment or add an overbook.', vetoed: 'The change was not accepted.',
      failed: 'The change couldn’t be saved. It was put back.',
      notLoaded: 'Appointments for this day are still loading. Try again in a moment.', loadFailed: 'Appointments for this day couldn’t be loaded. Retry first.',
      pending: 'This appointment is still being saved. Try again in a moment.', putBack: 'The change was put back.'
    },
    slots: n => (n === '1' || n === 1 ? '1 slot' : `${n} slots`),
    span: (a, b) => `${a}–${b}`,
    stretchTip: (r, d, s) => `${r} · ${d} · ${s}`,
    stretchOb: r => `${r} · outside clinic hours: overbook`,
    moveTip: (from, to) => `${from} → ${to}`,
    moved: d => `Moved to ${d}`,
    movedTo: (d, c) => `Moved to ${c}, ${d}`,
    resized: r => `Now ${r}`,
    removed: n => `${n} removed`,
    free: (f, c) => `${f} of ${c} places free`,
    slotFull: 'This slot is full',
    outside: 'Outside clinic hours: booking here is an overbook',
    obLeft: (a, b) => (b === undefined ? `Overbooks today: ${a}` : `Overbooks used today: ${a} of ${b}`),
    echo: { free: 'Free', partial: 'Partly free', full: 'Full', closed: 'Closed', at: t => `Free at ${t}` },
    menu: { label: 'Actions', edit: 'Edit', remove: 'Delete appointment', newAppt: 'New appointment', overbook: 'Add overbook', findFree: 'Find next free slot', slotAt: d => `Slot ${d}` },
    nextFree: d => `Next free slot: ${d}`,
    noFree: 'No free slot left on screen.',
    cursor: (when, who, usage) => `${who ? who + ', ' : ''}${when}. ${usage}`,
    cardOf: n => `Details of ${n}`,
    // Phase 4: shell (toolbar, clinic strip, mini calendar, drawer, toasts, clinic panel); approved mockup wording
    openSingle: n => `Open ${n} in single-clinic mode`,
    removeClinic: n => `Remove ${n} from the screen`,
    shell: {
      toolbar: 'Calendar controls', prev: 'Previous', next: 'Next', today: 'Today', views: 'View',
      day: 'Day', workweek: 'Work week', week: 'Week',
      modeLabel: 'Scheduler mode', modeSingle: 'Single clinic', modeMulti: 'Multi-clinic',
      dayOnly: 'Multi-clinic mode shows one day. Your view comes back when you switch to single clinic.',
      findFree: 'Find next free slot', changeClinic: 'Change clinic', addClinic: 'Add clinic',
      trayLabel: 'Clinics on screen', onScreenN: (n, m) => `${n} of ${m} on screen`, homeTip: 'The clinic you work in. It stays on screen in both modes.',
      mins: n => `${n}-minute slots`, legend: 'Legend', full: m => `Up to ${m} clinics side by side. Remove one first.`,
      pickDate: 'Choose a date', prevMonth: 'Previous month', nextMonth: 'Next month', inView: 'On screen',
      close: 'Close', dismiss: 'Dismiss', messages: 'Messages', removeHint: 'remove from the screen',
      discardTitle: 'Discard changes?', discardText: 'What you entered in this form will be lost.', keepEditing: 'Keep editing', discard: 'Discard',
      retry: 'Retry', loadFailed: n => (Number(n) === 1 ? 'Appointments for 1 column couldn’t be loaded.' : `Appointments for ${n} columns couldn’t be loaded.`)
    },
    picker: {
      title: 'Clinics', search: 'Search clinics', searchPh: n => `Search ${n} clinics`, all: 'All', fav: 'Favourites', open: 'Open today', recent: 'Recent',
      onScreen: (n, m) => `On screen · ${n} of ${m}`, clear: 'Clear', results: n => (n === 1 ? '1 clinic found' : `${n} clinics found`), more: n => `Show ${n} more`,
      none: 'No clinic matches', noneHint: 'Check the spelling, or clear the filter.', noFav: 'No favourites yet. Use the star on a clinic to keep it here.',
      full: m => `Up to ${m} clinics side by side. Remove one first.`, home: 'Your clinic', star: 'Add to favourites', unstar: 'Remove from favourites',
      newTab: 'Open in a new tab', addAll: 'Add all', removeAll: 'Remove all', remove: n => `Remove ${n}`,
      collapse: 'Hide clinic list', expand: 'Show clinic list', closed: 'Closed'
    }
  },
  ar: {
    dir: 'rtl',
    status: { scheduled: 'مجدول', checkedin: 'حاضر', noshow: 'لم يحضر', walkin: 'بدون موعد', overbook: 'حجز إضافي', referral: 'تحويل (مقفل)', draft: 'موعد جديد' },
    ref: 'رقم الملف',
    min: n => `${n} دقيقة`,
    patients: n => `${n} مرضى`,
    expand: 'اضغط لعرض كل مريض.',
    booked: (a, b) => `محجوز ${a} من ${b}`,
    count: (a, b) => `${a}/${b}`,
    ob: (a, b) => (b === undefined ? `إضافي ${a}` : `إضافي ${a}/${b}`),
    noHours: 'لا توجد ساعات عمل',
    notOpen: 'مغلقة اليوم', notLoaded: 'لم تُحمَّل',
    home: 'عيادتك',
    slotLen: n => `${n} دقيقة`,
    now: 'الآن',
    days: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    daysLong: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    // Levantine month names, as used in Jordan (Intl ar-JO)
    months: ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
    reasons: {
      past: 'لا يمكن حجز المواعيد أو نقلها إلى يوم مضى.', blocked: 'هذا الوقت محجوب.',
      full: 'هذه الفترة ممتلئة. اختر فترة فيها مكان متاح.', overbookNotAllowed: 'هذه العيادة لا تقبل الحجز الإضافي.',
      overbookLimit: 'تم بلوغ حد الحجز الإضافي لهذا اليوم.', locked: 'لا يمكن تعديل هذا الموعد.',
      referral: 'لا يمكن نقل مواعيد التحويل.', fixed: 'لا يمكن نقل هذا الموعد. ألغِ الموعد واحجز وقتاً جديداً.',
      readonly: 'هذه العيادة للقراءة فقط.', notAllowed: 'لا تملك صلاحية لهذا الإجراء.', noHours: 'لا توجد ساعات عمل للعيادة في هذا اليوم.',
      resizeOutside: 'العيادة مغلقة في هذا الوقت. قصّر الموعد أو أضف حجزاً إضافياً.', vetoed: 'لم يُقبل التغيير.',
      failed: 'تعذّر حفظ التغيير، فأُعيد كما كان.',
      notLoaded: 'ما زالت مواعيد هذا اليوم قيد التحميل. حاول بعد لحظة.', loadFailed: 'تعذّر تحميل مواعيد هذا اليوم. أعد المحاولة أولاً.',
      pending: 'ما زال هذا الموعد قيد الحفظ. حاول بعد لحظة.', putBack: 'أُعيد التغيير كما كان.'
    },
    slots: n => (n === '1' || n === 1 || n === '١' ? 'فترة واحدة' : `${n} فترات`),
    span: (a, b) => `${a}–${b}`,
    stretchTip: (r, d, s) => `${r} · ${d} · ${s}`,
    stretchOb: r => `${r} · خارج ساعات العيادة: حجز إضافي`,
    moveTip: (from, to) => `${from} ← ${to}`,
    moved: d => `تم النقل إلى ${d}`,
    movedTo: (d, c) => `تم النقل إلى ${c}، ${d}`,
    resized: r => `أصبح ${r}`,
    removed: n => `تم حذف ${n}`,
    free: (f, c) => `${f} من ${c} أماكن متاحة`,
    slotFull: 'هذه الفترة ممتلئة',
    outside: 'خارج ساعات العيادة: الحجز هنا حجز إضافي',
    obLeft: (a, b) => (b === undefined ? `الحجوزات الإضافية اليوم: ${a}` : `الحجوزات الإضافية اليوم: ${a} من ${b}`),
    echo: { free: 'متاح', partial: 'متاح جزئياً', full: 'ممتلئ', closed: 'مغلق', at: t => `متاح ${t}` },
    menu: { label: 'الإجراءات', edit: 'تعديل', remove: 'حذف الموعد', newAppt: 'موعد جديد', overbook: 'إضافة حجز إضافي', findFree: 'البحث عن أول فترة متاحة', slotAt: d => `الفترة ${d}` },
    nextFree: d => `أول فترة متاحة: ${d}`,
    noFree: 'لا توجد فترات متاحة على الشاشة.',
    cursor: (when, who, usage) => `${who ? who + '، ' : ''}${when}. ${usage}`,
    cardOf: n => `تفاصيل ${n}`,
    openSingle: n => `فتح ${n} بنمط العيادة الواحدة`,
    removeClinic: n => `إزالة ${n} من الشاشة`,
    shell: {
      toolbar: 'أدوات التقويم', prev: 'السابق', next: 'التالي', today: 'اليوم', views: 'العرض',
      day: 'يوم', workweek: 'أيام العمل', week: 'أسبوع',
      modeLabel: 'نمط الجدولة', modeSingle: 'عيادة واحدة', modeMulti: 'عدة عيادات',
      dayOnly: 'نمط العيادات المتعددة يعرض يوماً واحداً. يعود العرض السابق عند الرجوع إلى عيادة واحدة.',
      findFree: 'أول فترة متاحة', changeClinic: 'تغيير العيادة', addClinic: 'إضافة عيادة',
      trayLabel: 'العيادات المعروضة', onScreenN: (n, m) => `${n} من ${m} على الشاشة`, homeTip: 'العيادة التي تعمل فيها. تبقى ظاهرة في النمطين.',
      mins: n => `فترات ${n} دقيقة`, legend: 'دليل الألوان', full: m => `يمكن عرض ${m} عيادات كحد أقصى. أزل واحدة أولاً.`,
      pickDate: 'اختر تاريخاً', prevMonth: 'الشهر السابق', nextMonth: 'الشهر التالي', inView: 'معروض على الشاشة',
      close: 'إغلاق', dismiss: 'إخفاء', messages: 'الرسائل', removeHint: 'إزالة من الشاشة',
      discardTitle: 'تجاهل التغييرات؟', discardText: 'ستفقد ما أدخلته في هذا النموذج.', keepEditing: 'متابعة التعديل', discard: 'تجاهل',
      retry: 'إعادة المحاولة', loadFailed: n => { const k = Number(n); return k === 1 ? 'تعذّر تحميل مواعيد عمود واحد.' : k === 2 ? 'تعذّر تحميل مواعيد عمودين.' : `تعذّر تحميل مواعيد ${n} ${k <= 10 ? 'أعمدة' : 'عمودًا'}.`; }
    },
    picker: {
      title: 'العيادات', search: 'البحث عن عيادة', searchPh: n => `ابحث في ${n} عيادة`, all: 'الكل', fav: 'المفضلة', open: 'مفتوحة اليوم', recent: 'المستخدمة مؤخراً',
      onScreen: (n, m) => `على الشاشة · ${n} من ${m}`, clear: 'مسح', results: n => `${n} نتيجة`, more: n => `عرض ${n} أخرى`,
      none: 'لا توجد عيادة مطابقة', noneHint: 'تحقق من الكتابة، أو ألغِ التصفية.', noFav: 'لا توجد مفضلة بعد. اضغط النجمة بجانب العيادة لتبقى هنا.',
      full: m => `يمكن عرض ${m} عيادات كحد أقصى. أزل واحدة أولاً.`, home: 'عيادتك', star: 'إضافة إلى المفضلة', unstar: 'إزالة من المفضلة',
      newTab: 'فتح في تبويب جديد', addAll: 'إضافة الكل', removeAll: 'إزالة الكل', remove: n => `إزالة ${n}`,
      collapse: 'إخفاء قائمة العيادات', expand: 'إظهار قائمة العيادات', closed: 'مغلقة'
    }
  }
};

/**
 * **THE PACK FOR A LOCALE**
 * @description 'ar-JO' uses 'ar'; unknown languages use English.
 * @param {string} locale
 * @return {Pack}
 * @author Alaaldeen Hammad
 */
export function pack(locale) {
  const l = String(locale || 'en').toLowerCase();
  return PACKS[l] || PACKS[l.split('-')[0]] || PACKS.en;
}

/**
 * **ADD OR OVERRIDE A LANGUAGE**
 * @description Codes ignore case ('ar-JO' is 'ar-jo'). Missing strings come from the pack already under
 *   that code, then from its language ('ar' for 'ar-JO' and 'ar-x-clinic'), then from English.
 *   A new language never takes English day and month names: without its own, Intl writes them.
 * @param {string} code
 * @param {Partial<Pack>} strings
 * @author Alaaldeen Hammad
 */
export function register(code, strings) {
  const key = String(code).toLowerCase();                 // as pack() looks it up
  let base = PACKS[key] || PACKS[key.split('-')[0]];
  if (!base) {
    // a new language starts from English, but not from its day and month names: without names
    // of its own, dates are written by Intl in that language
    const { days, daysLong, months, ...rest } = PACKS.en;
    base = /** @type {Pack} */ (rest);
  }
  // nested groups merge one level deep, so overriding one reason keeps the others
  /** @type {any} */
  const out = { ...base, ...strings };
  for (const k of ['status', 'reasons', 'echo', 'menu', 'shell', 'picker']) out[k] = { .../** @type {any} */ (base)[k], .../** @type {any} */ (strings)[k] };
  PACKS[key] = out;
}

/** registered language codes, in lower case */
export const codes = () => Object.keys(PACKS);
