/**
 * Mawid contract: a TypeScript host uses the published types (Phase 6). Type-checked only
 * (npm run typecheck:consumer); the @ts-expect-error lines prove that wrong use is refused.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { create, createEngine, CODES, MawidError, version } from '@alaaldeen.hammad/mawid';
import type { MawidInstance, MawidEngine, MawidOptions, Provider, MawidEvent, Change, Verdict, DayState } from '@alaaldeen.hammad/mawid';

const provider: Provider = {
  events: async ({ resourceIds, from, to, signal }) => { void resourceIds; void from; void to; void signal; return [] as MawidEvent[]; },
  save: async (change: Change) => change.event ?? undefined
};

const options: MawidOptions = {
  view: 'workweek', locale: 'ar', digits: 'arab', firstHour: 7, lastHour: 17, slot_height: 40,   // an alias type-checks too
  resources: [{ id: 'R1', name: 'Clinic', slotMinutes: 15, capacity: { perSlot: 2, overbookPerDay: 3, allowOverbook: true } }],
  provider, loading: { timeout: 10000, retry: 2 },
  can: (action) => action !== 'remove'
};

const cal: MawidInstance = create('#cal', options);
const eng: MawidEngine = createEngine({ resources: [{ id: 1 }] });

async function host(): Promise<void> {
  const ok: boolean = await cal.setDate('2026-12-20');
  const v: Verdict = cal.check('R1', '2026-12-20T09:00', '2026-12-20T09:15');
  const st: DayState = cal.dayState('R1', '2026-12-20');
  const off: () => void = cal.on('eventMove', (event, previous) => { const s: string = event.start; void s; void previous; });
  cal.on('loadError', info => { info.preventDefault(); const e: unknown = info.error; void e; });
  cal.on('commitError', info => { void info.change; });
  const added: MawidEvent = await cal.events.add({ id: 9, resourceId: 'R1', start: '2026-12-20T10:00', end: '2026-12-20T10:15' });
  const t = cal.toast('Saved', { tone: 'ok' }); t.close();
  cal.drawer.open({ title: 'Book', actions: [{ id: 'save', label: 'Book', primary: true }] });
  void ok; void v; void st; void off; void added; void eng; void version;
  if (CODES.E_LOAD_TIMEOUT !== 'E_LOAD_TIMEOUT') throw new MawidError('E_HANDLER', 'never');

  // @ts-expect-error not a view
  await cal.setView('month');
  // @ts-expect-error unknown option
  cal.set({ slot_heigth: 30 });
  // @ts-expect-error unknown event
  cal.on('eventMoved', () => {});
  // @ts-expect-error the engine has no DOM members
  eng.toast('x');
}
void host;
