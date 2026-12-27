/**
 * Mawid playground: code ⇄ link. The code is compressed (deflate-raw) and base64url-encoded into
 * the link's hash (#code=…), so a shared link needs no server and the code never leaves the URL.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */

/** @param {Uint8Array} bytes */
const toB64url = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** @param {string} s */
const fromB64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/**
 * **CODE → HASH VALUE**
 * @param {string} code
 * @return {Promise<string>}
 * @author Alaaldeen Hammad
 */
export async function encode(code) {
  const stream = new Blob([code]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return toB64url(new Uint8Array(await new Response(stream).arrayBuffer()));
}

/**
 * **HASH VALUE → CODE** (null when the value is damaged)
 * @param {string} value
 * @return {Promise<string|null>}
 * @author Alaaldeen Hammad
 */
export async function decode(value) {
  try {
    const stream = new Blob([fromB64url(value)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  } catch (e) { return null; }
}
