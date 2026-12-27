// @ts-check
/**
 * Mawid home page: the accents a visitor can try. Each has a value for light and for dark, with the
 * text colour that goes on it; every pair passes WCAG AA (tests/e2e/landing.spec.js runs axe on each).
 * The first is Mawid's own colour, from mawid.css.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
export const ACCENTS = [
  { name: 'Teal', light: '#0D7480', dark: '#45BAC5', onDark: '#062126' },
  { name: 'Cobalt', light: '#1D56B0', dark: '#86B1F4', onDark: '#0A1B36' },
  { name: 'Brick', light: '#A33A24', dark: '#F29B84', onDark: '#34100A' },
  { name: 'Moss', light: '#436B23', dark: '#A3CC7F', onDark: '#14240A' },
  { name: 'Graphite', light: '#37474F', dark: '#B9C8CF', onDark: '#141F25' }
];

/** the `tokens` option for an accent (null: Mawid's own) */
export const tokensFor = (/** @type {number} */ i, /** @type {boolean} */ dark) => i === 0 ? null
  : { accent: dark ? ACCENTS[i].dark : ACCENTS[i].light, 'accent-ink': dark ? ACCENTS[i].onDark : '#FFFFFF' };
