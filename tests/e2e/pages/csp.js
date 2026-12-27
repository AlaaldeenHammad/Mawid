// @ts-nocheck
/**
 * Mawid under a strict CSP (R2): mounts the shipped ES module with multi-clinic mode, the clinic
 * panel, a legend and colours, and records every CSP violation in window.violations.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { create } from '../../../dist/mawid.esm.js';

window.violations = [];
document.addEventListener('securitypolicyviolation', e => window.violations.push(`${e.violatedDirective}: ${(e.sample || e.blockedURI || '').slice(0, 60)}`));
document.documentElement.style.height = document.body.style.height = '100%';
document.body.style.margin = '0';
document.getElementById('cal').style.height = '100%';

const DAY = '2026-12-14';
const R = [
  { id: 'R1', name: 'Dermatology', slotMinutes: 15, groups: ['g'], color: '#2e86ab', capacity: { perSlot: 2 } },
  { id: 'R2', name: 'Cardiology', slotMinutes: 30, groups: ['g'], color: { r: 200, g: 80, b: 60 } },
  { id: 'R3', name: 'Neurology', slotMinutes: 20, groups: ['h'] }
];
window.cal = create('#cal', {
  date: DAY, view: 'day', now: () => `${DAY}T09:10`, first_hour: 7, last_hour: 15, locale: 'en',
  enable_multi_mode: true, picker: true, legend: [{ label: 'New patient', color: '#2e86ab' }],
  resources: R,
  timespans: [
    { resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T12:00`, label: 'New patient', color: '#2e86ab' },
    { resourceId: 'R1', start: `${DAY}T10:00`, end: `${DAY}T10:30`, kind: 'blocked', label: 'Meeting' },
    { resourceId: 'R2', start: `${DAY}T08:00`, end: `${DAY}T12:00`, capacity: 3 },
    { resourceId: 'R3', start: `${DAY}T08:00`, end: `${DAY}T12:00` }
  ],
  events: [
    { id: 1, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:30`, title: 'Lina Haddad' },
    { id: 2, resourceId: 'R1', start: `${DAY}T08:00`, end: `${DAY}T08:15`, title: 'Omar Saleh' },
    { id: 3, resourceId: 'R1', start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'Reem Odeh' },
    { id: 4, resourceId: 'R1', start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'Sami Odeh' },
    { id: 5, resourceId: 'R1', start: `${DAY}T09:00`, end: `${DAY}T09:15`, title: 'Nour Saleh' },
    { id: 6, resourceId: 'R2', start: `${DAY}T09:00`, end: `${DAY}T09:30`, title: 'Hala Nassar' }
  ]
});
window.cspReady = true;
