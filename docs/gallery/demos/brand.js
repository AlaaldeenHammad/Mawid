/**
 * Mawid gallery demo: brand (docs/gallery/brand.md). The page shows the region below as its code.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
// #region demo
import { create } from '@alaaldeen.hammad/mawid';

// one accent colour themes the whole calendar; four appointment styles (their CSS is loaded on this site)
const pick = document.createElement('select');
pick.innerHTML = ['ticket-stub', 'classic-card', 'transit-line', 'patient-coin'].map(t => `<option>${t}</option>`).join('');
pick.setAttribute('aria-label', 'Appointment style');
const colour = document.createElement('input');
colour.type = 'color'; colour.value = '#7A3E9D';
colour.setAttribute('aria-label', 'Accent colour');
const bar = document.createElement('div');
bar.style.cssText = 'display:flex;gap:8px;padding:6px 0';
bar.append(pick, colour);
const host = document.createElement('div');
host.style.height = 'calc(100% - 44px)';
container.append(bar, host);

const resources = [{ id: 'derm', name: 'Dermatology', slotMinutes: 20 }];
const cal = create(host, {
  resources, view: 'workweek', firstHour: 8, lastHour: 15,
  tokens: { accent: colour.value },
  timespans: sample.hours({ resources }),
  events: sample.events({ resources, statuses: ['scheduled', 'checkedin', 'noshow', 'overbook'] })
});
pick.onchange = () => cal.set({ capsuleTheme: pick.value });
colour.oninput = () => cal.set({ tokens: { accent: colour.value } });
// #endregion demo
