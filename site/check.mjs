// @ts-check
/**
 * Mawid site: checks the built site (dist/), after every build. No browser, no dependencies.
 *
 *   - every link, script, style and image that points into the site exists, and so does its #anchor;
 *   - every page has its own title and description, and one canonical address on the public site;
 *   - the sitemap lists exactly the pages search engines may show;
 *   - the home page's structured data parses, and its preview image is there at the right size.
 *
 *   node check.mjs [dist folder]      exits 1 and lists what is wrong
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from './.vitepress/seo.mjs';

const dist = resolve(process.argv[2] || fileURLToPath(new URL('./dist', import.meta.url)));
/** @type {string[]} */
const problems = [];
const decode = (/** @type {string} */ s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const files = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.html')).map(f => f.split(sep).join('/')).sort();
if (!files.includes('index.html')) { console.error(`check: no built site in ${dist}`); process.exit(1); }
const html = new Map(files.map(f => [f, readFileSync(join(dist, f), 'utf8')]));

// the path this build is served under, from the home page's own script
const base = (/src="([^"]*?)assets\//.exec(html.get('index.html') || '') || [])[1] || '/';
/** @type {Map<string, Set<string>>} */
const ids = new Map();
const idsOf = (/** @type {string} */ f) => {
  if (!ids.has(f)) ids.set(f, new Set([...readFileSync(join(dist, f), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => decode(m[1]))));
  return /** @type {Set<string>} */ (ids.get(f));
};

let links = 0;
for (const [file, text] of html) {
  const body = text.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/g, '');   // a page's own code is not markup
  for (const [, raw] of body.matchAll(/<[a-z][^>]*?\s(?:href|src)="([^"]*)"/gi)) {
    const link = decode(raw);
    if (!link || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link)) continue;                    // another site, mailto:, data:
    links++;
    const url = new URL(link, `http://x${base}${file}`);
    const path = decodeURIComponent(url.pathname);
    if (!path.startsWith(base)) { problems.push(`${file}: ${link} leaves the site's path ${base}`); continue; }
    let target = join(dist, path.slice(base.length));
    if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
    if (!existsSync(target)) { problems.push(`${file}: ${link} does not exist`); continue; }
    const hash = decodeURIComponent(url.hash.slice(1));
    if (hash && !hash.includes('=') && target.endsWith('.html') && !idsOf(relative(dist, target)).has(hash)) problems.push(`${file}: ${link} has no such anchor`);
  }
}

// the showcase is a copied page with its own head: only its links are checked
const pages = files.filter(f => f !== '404.html' && !f.startsWith('showcase/'));
const one = (/** @type {string} */ f, /** @type {RegExp} */ re) => { const all = [...(html.get(f) || '').matchAll(re)].map(m => decode(m[1])); return all.length === 1 ? all[0] : null; };
const listed = [];
for (const [what, re] of /** @type {[string, RegExp][]} */ ([['title', /<title>([^<]+)<\/title>/g], ['description', /<meta name="description" content="([^"]*)"/g]])) {
  const seen = new Map();
  for (const f of pages) {
    const v = one(f, re);
    if (!v) { problems.push(`${f}: needs exactly one ${what}`); continue; }
    if (seen.has(v)) problems.push(`${f}: same ${what} as ${seen.get(v)}`);
    seen.set(v, f);
    if (what === 'description' && (v.length < 50 || v.length > 160)) problems.push(`${f}: the description has ${v.length} characters (50 to 160)`);
  }
}
for (const f of pages) {
  if (/<meta name="robots" content="noindex"/.test(html.get(f) || '')) continue;
  const want = SITE + f.replace(/(^|\/)index\.html$/, '$1');
  listed.push(want);
  if (one(f, /<link rel="canonical" href="([^"]*)"/g) !== want) problems.push(`${f}: the canonical address is not ${want}`);
  if (one(f, /<meta property="og:url" content="([^"]*)"/g) !== want) problems.push(`${f}: og:url is not ${want}`);
}
const map = existsSync(join(dist, 'sitemap.xml')) ? [...readFileSync(join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => decode(m[1])) : [];
for (const u of listed) if (!map.includes(u)) problems.push(`sitemap.xml: ${u} is missing`);
for (const u of map) if (!listed.includes(u)) problems.push(`sitemap.xml: ${u} should not be there`);
// the preview image: its address is on the public site, its file in this build, 1200 × 630 as the tags say
const image = one('index.html', /<meta property="og:image" content="([^"]*)"/g);
const png = image && image.startsWith(SITE) && existsSync(join(dist, image.slice(SITE.length))) ? readFileSync(join(dist, image.slice(SITE.length))) : null;
if (!png || png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630) problems.push(`index.html: the preview image ${image} is not a 1200 × 630 PNG in the site`);
try { JSON.parse((/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html.get('index.html') || '') || [])[1]); } catch { problems.push('index.html: no valid structured data'); }

if (problems.length) { console.error(`check: ${problems.length} problem(s) in the built site\n  ` + problems.join('\n  ')); process.exit(1); }
console.log(`check: ${files.length} pages, ${links} links, ${map.length} sitemap addresses: all good`);
