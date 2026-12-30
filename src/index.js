// @ts-check
/**
 * Mawid scheduler: package entry (ES module)
 *
 * `create(container, options)` mounts the time-grid view on an engine (Phase 2);
 * `createEngine(options)` is the headless core alone (Phase 1).
 *
 * The public surface (R2, API freeze): exactly what docs/guide/api.md lists, and what semver
 * covers (docs/guide/stability.md). The namespaces hold only their documented members; the rest
 * of each module is internal and may change in any release.
 *
 * @module mawid
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */
import * as D from './core/date.js';
import * as Layout from './core/layout.js';
import * as Modes from './core/modes.js';
import * as Capsules from './render/capsules.js';
import { applyStyles } from './render/dom.js';

export { createEngine, VERSION as version } from './core/engine.js';
export { MawidError, CODES } from './core/errors.js';
export { create } from './create.js';
export { h, esc } from './render/dom.js';
export * as locales from './i18n/index.js';

/** Wall-time helpers (dates as local wall time, no time zones) */
export const date = Object.freeze({
  parse: D.parse, toWall: D.toWall, toWallString: D.toWallString, dayKey: D.dayKey, add: D.add, startOf: D.startOf,
  diff: D.diff, isSameDay: D.isSameDay, weekday: D.weekday, minutesOfDay: D.minutesOfDay, format: D.format, hijri: D.hijri
});

/** Capacity and packing: the same rules the calendar applies (a server can check a booking with them too) */
export const layout = Object.freeze({
  rulesFor: Layout.rulesFor, usageAt: Layout.usageAt, check: Layout.check, nearestFree: Layout.nearestFree, slotAt: Layout.slotAt, pack: Layout.pack
});

/** The two calendar modes */
export const modes = Object.freeze({ SINGLE: Modes.SINGLE, MULTI: Modes.MULTI });

/** Appointment capsules for custom views: markup, its model, and applyStyles() to place inserted markup */
export const capsules = Object.freeze({
  THEMES: Capsules.THEMES, render: Capsules.render, renderStack: Capsules.renderStack, model: Capsules.model, applyStyles
});

// the public types (JSDoc typedefs; no runtime code): MawidOptions, MawidInstance, Provider, MawidEventMap, …
export * from './types.js';
