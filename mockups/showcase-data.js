// @ts-check
/**
 * Mawid showcase: synthetic hospital data (no real patients, no real clinics' figures).
 *
 * Built on fixtures/synthetic.js (the same generator the tests and benchmarks use) and
 * dressed for a demo: bilingual clinic names in departments, Arabic patient names, the
 * HRN as the capsule's reference, and a provider whose network the demo can slow down or
 * break on purpose (to show Mawid's failure handling). Everything here is host code: the
 * library only sees resources, timespans and a provider.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { generate, addDays } from '../fixtures/synthetic.js';
import { createFakeProvider, fromSynthetic } from '../fixtures/fake-provider.js';

/** departments: [id, English, Arabic] */
export const DEPARTMENTS = [
  ['med', 'Medicine', 'الباطنية'],
  ['sur', 'Surgery', 'الجراحة'],
  ['wch', 'Women and children', 'النسائية والأطفال'],
  ['dia', 'Diagnostics and therapy', 'التشخيص والعلاج']
];

/** clinics: [department, English, Arabic, short, keywords] (made-up names, a typical outpatient list) */
const CLINICS = [
  ['med', 'Cardiology', 'أمراض القلب', 'CARD', 'heart echo ecg'],
  ['med', 'Dermatology', 'الأمراض الجلدية', 'DERM', 'skin'],
  ['med', 'Endocrinology', 'الغدد الصماء', 'ENDO', 'diabetes thyroid'],
  ['med', 'Gastroenterology', 'الجهاز الهضمي', 'GI', 'endoscopy'],
  ['med', 'Nephrology', 'الكلى', 'NEPH', 'kidney dialysis'],
  ['med', 'Neurology', 'الأعصاب', 'NEUR', 'brain epilepsy'],
  ['med', 'Pulmonology', 'الأمراض الصدرية', 'PULM', 'chest asthma lung'],
  ['med', 'Rheumatology', 'الروماتيزم', 'RHEU', 'joints arthritis'],
  ['med', 'Infectious diseases', 'الأمراض المعدية', 'ID', 'infection'],
  ['med', 'Haematology', 'أمراض الدم', 'HAEM', 'blood'],
  ['med', 'Oncology', 'الأورام', 'ONC', 'cancer chemotherapy'],
  ['med', 'Psychiatry', 'الطب النفسي', 'PSY', 'mental health'],
  ['med', 'Family medicine', 'طب الأسرة', 'FM', 'general practice gp'],
  ['med', 'Geriatrics', 'طب المسنين', 'GER', 'elderly'],
  ['med', 'Allergy and immunology', 'الحساسية والمناعة', 'ALL', 'allergy'],
  ['med', 'Pain management', 'علاج الألم', 'PAIN', 'pain'],
  ['sur', 'General surgery', 'الجراحة العامة', 'GS', 'surgery'],
  ['sur', 'Orthopaedics', 'جراحة العظام', 'ORTH', 'bones fracture'],
  ['sur', 'Urology', 'المسالك البولية', 'URO', 'kidney stones'],
  ['sur', 'Ear, nose and throat', 'الأنف والأذن والحنجرة', 'ENT', 'ear nose throat'],
  ['sur', 'Ophthalmology', 'العيون', 'OPH', 'eye vision'],
  ['sur', 'Neurosurgery', 'جراحة الأعصاب', 'NSG', 'spine brain'],
  ['sur', 'Plastic surgery', 'جراحة التجميل', 'PLS', 'burns'],
  ['sur', 'Vascular surgery', 'جراحة الأوعية الدموية', 'VASC', 'veins arteries'],
  ['sur', 'Cardiothoracic surgery', 'جراحة القلب والصدر', 'CTS', 'heart chest'],
  ['sur', 'Paediatric surgery', 'جراحة الأطفال', 'PSG', 'children'],
  ['sur', 'Maxillofacial surgery', 'جراحة الوجه والفكين', 'MFS', 'jaw face'],
  ['sur', 'Breast surgery', 'جراحة الثدي', 'BRS', 'breast'],
  ['sur', 'Colorectal surgery', 'جراحة القولون', 'CRS', 'colon'],
  ['sur', 'Anaesthesia pre-assessment', 'تقييم ما قبل التخدير', 'ANA', 'anaesthesia pre-op'],
  ['sur', 'Wound care', 'العناية بالجروح', 'WND', 'dressing'],
  ['wch', 'Obstetrics', 'التوليد', 'OBS', 'pregnancy antenatal'],
  ['wch', 'Gynaecology', 'أمراض النساء', 'GYN', 'women'],
  ['wch', 'Fertility', 'الخصوبة', 'IVF', 'ivf fertility'],
  ['wch', 'Paediatrics', 'طب الأطفال', 'PED', 'children'],
  ['wch', 'Neonatal follow-up', 'متابعة حديثي الولادة', 'NEO', 'newborn'],
  ['wch', 'Paediatric cardiology', 'قلب الأطفال', 'PCAR', 'children heart'],
  ['wch', 'Paediatric neurology', 'أعصاب الأطفال', 'PNEU', 'children epilepsy'],
  ['wch', 'Paediatric endocrinology', 'غدد الأطفال', 'PEND', 'children diabetes'],
  ['wch', 'Child development', 'نمو الطفل', 'DEV', 'development autism'],
  ['wch', 'Vaccination', 'المطاعيم', 'VAC', 'vaccines immunisation'],
  ['wch', 'Breastfeeding support', 'دعم الرضاعة', 'LAC', 'lactation'],
  ['dia', 'Radiology: X-ray', 'الأشعة: تصوير عادي', 'XR', 'radiology xray'],
  ['dia', 'Radiology: ultrasound', 'الأشعة: تصوير بالموجات فوق الصوتية', 'US', 'radiology ultrasound'],
  ['dia', 'Radiology: CT', 'الأشعة: تصوير مقطعي', 'CT', 'radiology ct scan'],
  ['dia', 'Radiology: MRI', 'الأشعة: رنين مغناطيسي', 'MRI', 'radiology mri'],
  ['dia', 'Mammography', 'تصوير الثدي', 'MAM', 'radiology breast'],
  ['dia', 'Nuclear medicine', 'الطب النووي', 'NM', 'scan'],
  ['dia', 'Physiotherapy', 'العلاج الطبيعي', 'PT', 'rehab physio'],
  ['dia', 'Occupational therapy', 'العلاج الوظيفي', 'OT', 'rehab'],
  ['dia', 'Speech therapy', 'علاج النطق', 'SLT', 'speech'],
  ['dia', 'Dietetics', 'التغذية العلاجية', 'DIET', 'nutrition'],
  ['dia', 'Audiology', 'السمعيات', 'AUD', 'hearing'],
  ['dia', 'Dental', 'الأسنان', 'DENT', 'teeth'],
  ['dia', 'Orthodontics', 'تقويم الأسنان', 'ORTD', 'teeth braces'],
  ['dia', 'Optometry', 'فحص النظر', 'OPT', 'glasses vision'],
  ['dia', 'Sleep studies', 'دراسات النوم', 'SLP', 'sleep'],
  ['dia', 'Cardiac tests', 'فحوصات القلب', 'CT-H', 'echo stress test'],
  ['dia', 'Endoscopy unit', 'وحدة التنظير', 'ENDU', 'endoscopy colonoscopy'],
  ['dia', 'Dialysis unit', 'وحدة غسيل الكلى', 'DIAL', 'dialysis'],
  ['dia', 'Day care', 'الرعاية النهارية', 'DAY', 'infusion'],
  ['dia', 'Pharmacy counselling', 'إرشاد صيدلاني', 'PHC', 'medicines']
];

/** the clinics in round-robin department order, so a small hospital still has every department */
const ORDERED = (() => {
  const by = DEPARTMENTS.map(([d]) => CLINICS.filter(c => c[0] === d));
  const out = [];
  for (let i = 0; out.length < CLINICS.length; i++) for (const list of by) if (list[i]) out.push(list[i]);
  return out;
})();

/** made-up patient names, the generator's English list with Arabic spellings */
const AR = {
  Ahmad: 'أحمد', Lina: 'لينا', Omar: 'عمر', Rania: 'رانيا', Yousef: 'يوسف', Hala: 'هالة', Khaled: 'خالد', Noor: 'نور',
  Sami: 'سامي', Dana: 'دانا', Faris: 'فارس', Maha: 'مها', Tareq: 'طارق', Salma: 'سلمى', Ziad: 'زياد', Reem: 'ريم',
  Khatib: 'الخطيب', Haddad: 'الحداد', Nasser: 'ناصر', Saleh: 'صالح', Odeh: 'عودة', Masri: 'المصري', Zoubi: 'الزعبي',
  Abbadi: 'العبادي', Tarawneh: 'الطراونة', Qasem: 'قاسم', Momani: 'المومني', Shami: 'الشامي'
};
const arName = (/** @type {string} */ n) => n.split(' ').map(w => AR[w] || w).join(' ');

/** access types (the generator's), as the legend and the clinic hours' labels */
export const ACCESS = {
  new: { en: 'New patient', ar: 'مريض جديد', color: 'rgb(46 134 171)' },
  follow: { en: 'Follow-up', ar: 'مراجعة', color: 'rgb(110 160 64)' },
  proc: { en: 'Procedure', ar: 'إجراء', color: 'rgb(196 140 40)' }
};

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** Sunday of this week, 'YYYY-MM-DD' (local time) */
export function thisWeek() {
  const d = new Date(); d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * **A SHOWCASE HOSPITAL**
 * @description `clinics` clinics over four departments, three weeks of appointments around
 *   today, a lunch break in the first clinic, and a provider that answers after
 *   `net.latency` ms or fails while `net.fail` is true. Patient names follow `lang()` at the
 *   time of each load, so a language switch only needs a reload.
 * @param {{ clinics?: number, lang: () => 'en'|'ar', net: { latency: number, fail: boolean } }} o
 * @return {{ resources: any[], groups: any[], provider: any, start: string, counts: { clinics: number, appointments: number } }}
 * @author Alaaldeen Hammad
 */
export function hospital(o) {
  const n = Math.min(o.clinics || 12, CLINICS.length);
  const start = addDays(thisWeek(), -7);
  const days = 21;
  const ds = generate({ seed: 11, resources: n, groups: 1, start, days, events: Math.round(n * days * 5 / 7 * 22) });
  const data = fromSynthetic(ds);
  const ar = () => o.lang() === 'ar';
  // clinics: names, departments and search terms from the list
  const resources = data.resources.map((r, i) => {
    const [dep, en, arn, short, keywords] = ORDERED[i];
    return { ...r, groups: [dep], name: en, nameEn: en, nameAr: arn, shortName: short, altName: arn, keywords };
  });
  // clinic hours carry the access type's label; a lunch break in the first clinic shows blocked time
  const spans = data.timespans.map(t => ({ ...t, labelEn: ACCESS[t.type]?.en, labelAr: ACCESS[t.type]?.ar }));
  ds.meta.days.forEach(day => spans.push({ resourceId: 'R1', start: `${day}T13:00`, end: `${day}T13:30`, kind: 'blocked', labelEn: 'Lunch break', labelAr: 'استراحة الغداء' }));
  const events = data.events.map(e => ({ ...e, ref: e.data && e.data.ref, nameEn: e.title, nameAr: arName(e.title) }));
  const fake = createFakeProvider({ events, timespans: spans, latency: 0, withTimespans: true });
  const wait = (/** @type {AbortSignal|undefined} */ signal) => new Promise((res, rej) => {
    const t = setTimeout(() => (o.net.fail ? rej(Object.assign(new Error('Simulated network failure'), { userMessage: '' })) : res(null)), o.net.latency);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
  const localise = (/** @type {any} */ e) => ({ ...e, title: ar() ? e.nameAr || e.title : e.nameEn || e.title });
  const provider = {
    async events(/** @type {any} */ q) { await wait(q.signal); return (await fake.provider.events(q)).map(localise); },
    async timespans(/** @type {any} */ q) { await wait(q.signal); return (await fake.provider.timespans(q)).map((/** @type {any} */ t) => ({ ...t, label: ar() ? t.labelAr : t.labelEn })); },
    async save(/** @type {any} */ change) { await wait(undefined); return fake.provider.save(change); },
    async remove(/** @type {any} */ change) { await wait(undefined); return fake.provider.remove(change); }
  };
  const groups = DEPARTMENTS.map(([id, en, arn]) => ({ id, name: ar() ? arn : en }));
  return { resources: resources.map(r => ({ ...r, name: ar() ? r.nameAr : r.nameEn, altName: ar() ? r.nameEn : r.nameAr })), groups, provider, start, counts: { clinics: n, appointments: events.length } };
}
