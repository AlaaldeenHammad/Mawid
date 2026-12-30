// @ts-check
/**
 * Mawid scheduler: icons (inline SVG, 24×24, stroke = currentColor). From the approved mockup.
 *
 * @module mawid/render/icons
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

/** @type {Record<string, string>} */
export const PATHS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6 3 3v3M8 12l2.5-4.5L14 9l2 3.5M12 15l-1-4"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
  ob: '<path d="M12 4v16M4 12h16"/>',
  noshow: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>',
  dot: '<circle cx="12" cy="12" r="4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cancel: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  // shell (Phase 4), from the approved mockup
  prev: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  x: '<path d="m7 7 10 10M17 7 7 17"/>',
  open: '<path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
  clinic: '<path d="M4 20V8l8-4 8 4v12"/><path d="M10 20v-5h4v5M12 9v4M10 11h4"/>',
  one: '<rect x="7" y="4" width="10" height="16" rx="2.5"/><path d="M7 9h10"/>',
  many: '<rect x="3" y="4" width="5" height="16" rx="1.6"/><rect x="9.5" y="4" width="5" height="16" rx="1.6"/><rect x="16" y="4" width="5" height="16" rx="1.6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'
};

/**
 * **AN ICON**
 * @param {string} name
 * @param {string} [cls]
 * @return {string} SVG markup (decorative: aria-hidden)
 * @author Alaaldeen Hammad
 */
export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.dot}</svg>`;
}
