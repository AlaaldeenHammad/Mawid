# Releasing Mawid

<!-- @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0 -->

The owner releases; nothing here runs by itself. Pushing a version tag starts `.github/workflows/release.yml`. It checks everything again, **waits for your approval**, publishes to npm with provenance, then makes the GitHub Release, checks npm and the CDNs, and updates the site.

Part A was done once, for the first public release (0.10.0, 2026-12-27), except A3 step 4, trusted publishing: 0.10.1 (2026-12-28) was published with a token too. Set it up just before the next release. Part B is every release.

## A. Once: the public repository and npm

### A1. A public repository with clean history

The private repository's history still holds text that must not go public, and its pull requests keep old commits reachable even after a rewrite. So the public repository starts from a single commit of the current files, and the private one stays private as the archive.

1. CI is green on `dev`. Merge `dev` into `main` (a pull request, as usual), and wait for CI on `main`.
2. Rename the private repository, so the public one can take the name `Mawid`. The `repository` field in `package.json` and npm's provenance check expect exactly `AlaaldeenHammad/Mawid`.

   ```bash
   gh repo rename Mawid-archive --repo AlaaldeenHammad/Mawid --yes
   ```

3. Export the files of `main`, without history, into a new folder, and check them:

   ```bash
   cd <your current clone>
   git fetch origin && git switch main && git pull --ff-only
   mkdir -p ~/mawid-public && git archive main | tar -x -C ~/mawid-public
   cd ~/mawid-public
   npm ci
   MAWID_SCAN_TERMS_FILE=/path/to/scan-terms.txt npm run scan        # must say: no banned terms
   ```

4. One commit, a new public repository, push:

   ```bash
   git init -b main
   git add -A
   git commit -m "Mawid 0.10.0"
   gh repo create AlaaldeenHammad/Mawid --public --source . --remote origin --push \
     --description "A scheduling calendar for appointment desks: time grids, resources, capacity, Arabic and RTL. No dependencies."
   git log --oneline                      # exactly one commit
   ```

5. Work from the new clone from now on. **Don't push the old folder to the new repository**: its history would go with it. Keep it, renamed, pointing at the archive:

   ```bash
   mv <your current clone> <your current clone>-archive
   git -C <your current clone>-archive remote set-url origin https://github.com/AlaaldeenHammad/Mawid-archive.git
   git clone https://github.com/AlaaldeenHammad/Mawid.git <your current clone>
   cd <your current clone> && npm ci && git switch -c dev && git push -u origin dev
   ```

### A2. Settings of the public repository (github.com → Mawid → Settings)

| Where | What |
|---|---|
| Secrets and variables → Actions | `MAWID_SCAN_TERMS`: the term list, as before (CI's term scan) |
| Environments → New: `npm` | Required reviewers: you. Deployment branches and tags: tags matching `v*` only. Environment secret `NPM_TOKEN` (A3), only for a release without trusted publishing |
| Pages → Build and deployment | Source: GitHub Actions. The site is at `https://alaaldeenhammad.github.io/Mawid/` |
| Environments → `github-pages` (made when Pages is turned on) | Deployment branches and tags: add a **tag** rule `v*` next to `main`. The release deploys the site from the tag; without the rule GitHub refuses it, after npm has already published |
| Branches → Add rule for `main` | Require a pull request and the CI checks to pass |
| Code security | Private vulnerability reporting: on (`SECURITY.md` points to it). Dependabot alerts: on |

### A3. npm

1. On npmjs.com, with two-factor authentication on: the scope `@alaaldeen.hammad` exists (your user or organization).
2. **Only until trusted publishing is set up** (step 4), a granular access token: Packages and scopes, **read and write**, limited to the `@alaaldeen.hammad` scope; expiry **7 days**; "Bypass two-factor authentication" **ticked** (CI can't type a code). It is off by default; check it in the summary before generating the token, because without it npm refuses the publish with a 403. Put it in the `npm` environment as `NPM_TOKEN`. A token can't publish without provenance from your laptop either: `publishConfig.provenance` makes a local `npm publish` fail.
3. **After each release made with a token**, remove it at once: delete the `NPM_TOKEN` secret, revoke the token on npmjs.com, and set the package's Publishing access (npmjs.com → the package → Settings) to "Require two-factor authentication and disallow tokens".
4. **Just before the next release**, not earlier, set up trusted publishing. npm expires a new configuration that has not published within 2 days; if that happens, delete it and create it again.
   - npmjs.com → the package → Settings → Trusted publishing → GitHub Actions: owner `AlaaldeenHammad`, repository `Mawid`, workflow `release.yml`, environment `npm`.

   From then on the workflow logs in to npm with GitHub's short-lived OIDC identity; no secret exists to leak. After the first release made this way, delete the `NODE_AUTH_TOKEN` line from `.github/workflows/release.yml`. Going back to a token is not a plan: npm intends to end direct publishing with tokens that bypass two-factor authentication on 28 February 2027 ([announcement](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).

## B. Every release

1. **Version.** Follow `docs/guide/stability.md`: before 1.0, a breaking change raises the minor version (0.10 → 0.11), anything else the patch. Then:

   ```bash
   npm version <x.y.z> --no-git-tag-version
   ```

   Set the same number in `src/core/engine.js` (`VERSION`; a contract test checks it). In `CHANGELOG.md`, rename `## [Unreleased]` to `## [x.y.z] - <today>` and add a fresh empty `## [Unreleased]` above it.
2. **Check locally** on that commit: `node scripts/release.mjs` (every check, the reproducible build, the packed file installed and loaded, e2e in three browsers). It ends with the commands for step 3.
3. **Merge to `main`**, through a pull request, with CI green. If trusted publishing isn't set up yet, do it now (A3, step 4). Then tag `main` and push the tag:

   ```bash
   git switch main && git pull --ff-only
   git tag -a vx.y.z -m "Mawid x.y.z"
   git push origin vx.y.z
   ```

4. **Approve.** The workflow runs the checks (about 20 minutes), then waits: GitHub → Actions → the run → "Review deployments" → `npm` → Approve. Only then does it publish.
5. **Watch the rest:** the GitHub Release (notes from the CHANGELOG, the package file, `SHA256SUMS.txt` with SRI hashes, the SBOM); "check npm and the CDNs" (installs from npm, compares the files with a build from the tag, loads the page from jsDelivr and unpkg); the site on Pages.
6. **Hosts:** update the version in the host's `package.json` and read the CHANGELOG section.

**If the run fails before npm has the version**, nothing is public yet. When the cause is outside the repository (a token, a setting), fix it and rerun only the failed jobs: `gh run rerun <run id> --failed`, then approve again. When the fix is a commit, merge it first, then move the tag to the new `main`; a rerun would use the old commit.

A version number can be published only once. If something is wrong after publishing, fix it and release the next patch; `npm deprecate @alaaldeen.hammad/mawid@x.y.z "<why>"` warns anyone who installs the broken one. A pre-release (`0.11.0-rc.1`) goes to the `next` tag, never `latest`.

**1.0.0** comes after the production pilot (`ROADMAP.md`): two weeks without critical issues, the screen-reader pass with NVDA and VoiceOver (`docs/guide/accessibility-testing.md`), and the benchmark on a clinic PC.

## C. The site, between releases

A release publishes the site. For anything that shouldn't wait for one (the home page, a documentation fix):

1. Merge the change to `main`, with CI green.
2. GitHub → Actions → **Site** → Run workflow → branch `main` → Run workflow (`.github/workflows/site.yml`). It builds the site, runs its browser tests and deploys it. If a check fails, the live site stays as it was.

**Which library it shows:** always the released one. If `src/` or `scripts/build.mjs` on `main` has changed since the last release tag, the library, guides, gallery, examples and showcase come from that tag, and only the home page, the playground page and `site/` from `main`. A guide fix then waits for the next release. To see which case applies: `node scripts/site-source.mjs` (it changes nothing).

Don't start it while a release waits for approval: the two take turns, so it would wait too.

**Google Search Console, once:**

1. [search.google.com/search-console](https://search.google.com/search-console) → Add property → **URL prefix** → `https://alaaldeenhammad.github.io/Mawid/` (capital M).
2. Verify with **HTML tag**: Google shows a `google-site-verification` value. It is public, not a secret; add it to the `head` list in `site/.vitepress/config.mjs`, publish the site, then press Verify.
3. Sitemaps → enter `sitemap.xml` → Submit. This is needed: Google reads `robots.txt` only at the root of a host, and `alaaldeenhammad.github.io/` isn't this site.
