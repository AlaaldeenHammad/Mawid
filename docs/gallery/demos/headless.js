/**
 * Mawid gallery demo: headless (docs/gallery/headless.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { createEngine } from '@alaaldeen.hammad/mawid';

// the same rules without any screen: createEngine() runs in Node, in a worker, or in a test
const day = sample.today;
const engine = createEngine({
  resources: [{ id: 'derm', slotMinutes: 15, capacity: { perSlot: 1, overbookPerDay: 1, allowOverbook: true } }],
  timespans: [{ resourceId: 'derm', start: `${day}T08:00`, end: `${day}T12:00` }],
  events: [{ id: 1, resourceId: 'derm', start: `${day}T09:00`, end: `${day}T09:15` }],
  now: () => `${day}T07:00`
});

const lines = [
  ['09:00, booked', engine.check('derm', `${day}T09:00`, `${day}T09:15`)],
  ['09:15, free', engine.check('derm', `${day}T09:15`, `${day}T09:30`)],
  ['13:00, after hours', engine.check('derm', `${day}T13:00`, `${day}T13:15`)]
].map(([what, v]) => `${what.padEnd(20)} ok: ${String(v.ok).padEnd(6)} ${v.reason || ''}${v.overbook ? ' (overbook)' : ''}`);
lines.push(`nearest free to 09:00: ${engine.findFree('derm', `${day}T09:00`, 15)}`);

const out = document.createElement('pre');
out.textContent = lines.join('\n');
container.append(out);
engine.destroy();
// #endregion demo
