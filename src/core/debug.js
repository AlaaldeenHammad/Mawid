// @ts-check
/**
 * Mawid scheduler: dev-mode helpers
 *
 * With `dev: true` Mawid adds measures to the browser's performance timeline
 * (DevTools > Performance, or performance.getEntriesByType('measure')):
 *   mawid:load    from the first request of a load to its last answer
 *   mawid:paint   one frame of the view (the columns that changed)
 *
 * @module mawid/core/debug
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

const perf = () => (typeof performance !== 'undefined' && typeof performance.mark === 'function' && typeof performance.measure === 'function' ? performance : null);

/**
 * **MARK AND MEASURE**
 * @description Sets the mark `start` and/or adds the measure `name` from the mark `from` (or a
 * time in ms) to now. Does nothing where the User Timing API is missing, and never throws.
 * @param {string} start   a mark to set now ('' for none)
 * @param {string} [name]  a measure to add ('' or absent for none)
 * @param {string|number} [from]  the measure's start: a mark name or performance.now() time
 * @return {void}
 * @author Alaaldeen Hammad
 */
export function mark(start, name, from) {
  const p = perf(); if (!p) return;
  try {
    if (start) p.mark(start);
    if (name) p.measure(name, { start: from });
  } catch (e) { /* a missing mark (the first measure after a clear) is not worth an error */ }
}

/**
 * **NOW**
 * @return {number} performance.now(), or 0 without the API
 * @author Alaaldeen Hammad
 */
export const now = () => { const p = perf(); return p ? p.now() : 0; };
