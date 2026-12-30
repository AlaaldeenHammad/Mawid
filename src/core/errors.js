// @ts-check
/**
 * Mawid scheduler: errors
 *
 * Programming errors (wrong option types, calls on a destroyed instance, a provider with
 * the wrong shape) throw a MawidError with a stable `code`. Runtime failures (provider
 * errors, vetoes) never throw out of user gestures: they become events (`loadError`,
 * `commitError`).
 *
 * @module mawid/core/errors
 * @author Alaaldeen Hammad
 * @copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad
 * @license Apache-2.0
 */

/** Stable error codes (docs/guide/errors.md). Warnings use the same codes, plus W_LOAD_RETRY. */
export const CODES = Object.freeze({
  E_CONFIG_UNKNOWN: 'E_CONFIG_UNKNOWN',
  E_CONFIG_INVALID: 'E_CONFIG_INVALID',
  E_CONFIG_INIT_ONLY: 'E_CONFIG_INIT_ONLY',
  E_DESTROYED: 'E_DESTROYED',
  E_PROVIDER_SHAPE: 'E_PROVIDER_SHAPE',
  E_PROVIDER_RESPONSE: 'E_PROVIDER_RESPONSE',
  E_LOAD_TIMEOUT: 'E_LOAD_TIMEOUT',
  E_EVENT_INVALID: 'E_EVENT_INVALID',
  E_EVENT_DUPLICATE: 'E_EVENT_DUPLICATE',
  E_EVENT_NOT_FOUND: 'E_EVENT_NOT_FOUND',
  E_DATE_INVALID: 'E_DATE_INVALID',
  E_VETOED: 'E_VETOED',
  E_HANDLER: 'E_HANDLER',
  E_DEPRECATED: 'E_DEPRECATED',
  E_SETUP: 'E_SETUP'
});

/**
 * **MAWID ERROR**
 * @description An Error with a stable `code` and optional `details`.
 * @author Alaaldeen Hammad
 */
export class MawidError extends Error {
  /**
   * @param {keyof typeof CODES} code
   * @param {string} message
   * @param {Object} [details]
   */
  constructor(code, message, details) {
    super(`[mawid] ${code}: ${message}`);
    this.name = 'MawidError';
    this.code = code;
    this.details = details;
  }
}

/**
 * **IS THIS AN ABORT?**
 * @description True for errors caused by an AbortController (fetch, or a provider that honours `signal`).
 * @param {*} err
 * @return {boolean}
 * @author Alaaldeen Hammad
 */
export function isAbort(err) {
  return !!err && (err.name === 'AbortError' || err.code === 'ABORT_ERR');
}
