/**
 * Mawid contract: what the package contains (npm pack --dry-run, Phase 6), and how it may be published (R6).
 * Only dist/, types/ and the four documents: no sources, tests, fixtures, bench or mockups.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT, pkg } from './helpers.js';

describe('npm pack', () => {
  const out = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  const files = out[0].files.map((/** @type {{path: string}} */ f) => f.path).sort();
  it('is publishable only with provenance, publicly, with its links (R6)', () => {
    expect(pkg.private).toBeUndefined();
    // provenance can only be made in CI: a publish from a laptop fails instead of going out unsigned
    expect(pkg.publishConfig).toEqual({ access: 'public', provenance: true });
    expect(pkg.license).toBe('Apache-2.0');
    expect(pkg.repository.url).toBe('git+https://github.com/AlaaldeenHammad/Mawid.git');
    expect(pkg.bugs.url).toBe('https://github.com/AlaaldeenHammad/Mawid/issues');
    expect(pkg.homepage).toMatch(/^https:\/\//);
    expect(pkg.dependencies).toBeUndefined();                     // no runtime dependencies
  });
  it('require() gets the library: the CommonJS build is a .cjs file (a .js one is an ES module in this package)', () => {
    const req = createRequire(join(ROOT, 'consumer.cjs'));
    expect(req.resolve('@alaaldeen.hammad/mawid')).toBe(join(ROOT, 'dist/mawid.cjs'));
    const m = req('@alaaldeen.hammad/mawid');
    expect(typeof m.create).toBe('function');
    expect(m.version).toBe(pkg.version);
    expect(req('@alaaldeen.hammad/mawid/min').version).toBe(pkg.version);
    expect(files).toContain('dist/mawid.cjs');
    expect(files).toContain('dist/mawid.min.cjs');
  });
  it('contains only dist, types and the package documents', () => {
    const other = files.filter((/** @type {string} */ f) => !/^(dist|types)\//.test(f));
    expect(other).toEqual(['CHANGELOG.md', 'LICENSE', 'NOTICE', 'README.md', 'package.json']);
  });
  it('ships every build output and the declarations', () => {
    for (const f of ['dist/mawid.esm.js', 'dist/mawid.esm.min.js', 'dist/mawid.umd.js', 'dist/mawid.umd.min.js', 'dist/mawid.css', 'dist/mawid.min.css', 'types/index.d.ts', 'types/types.d.ts', 'types/create.d.ts'])
      expect(files, f).toContain(f);
    for (const t of ['classic-card', 'transit-line', 'patient-coin']) expect(files).toContain(`dist/themes/${t}.min.css`);
  });
});
