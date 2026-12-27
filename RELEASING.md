# Releasing Mawid

<!-- @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0 -->

The owner releases; nothing here runs by itself. Pushing a version tag starts `.github/workflows/release.yml`. It checks everything again, **waits for your approval**, publishes to npm with provenance, then makes the GitHub Release, checks npm and the CDNs, and updates the site.

Part A is done once, before the first public release. Part B is every release.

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
| Environments → New: `npm` | Required reviewers: you. Deployment branches and tags: tags matching `v*` only. Environment secret `NPM_TOKEN` (A3), for the first release only |
| Pages → Build and deployment | Source: GitHub Actions. The site will be at `https://alaaldeenhammad.github.io/Mawid/` |
| Branches → Add rule for `main` | Require a pull request and the CI checks to pass |
| Code security | Private vulnerability reporting: on (`SECURITY.md` points to it). Dependabot alerts: on |

### A3. npm

1. On npmjs.com, with two-factor authentication on: the scope `@alaaldeen.hammad` exists (your user or organization).
2. **For the first release only**, a granular access token: Packages and scopes, **read and write**, limited to the `@alaaldeen.hammad` scope; expiry **7 days**; "Bypass two-factor authentication" on (CI can't type a code). Put it in the `npm` environment as `NPM_TOKEN`. A token can't publish without provenance from your laptop either: `publishConfig.provenance` makes a local `npm publish` fail.
3. **After the first release**, switch to trusted publishing and remove the token:
   - npmjs.com → the package → Settings → Trusted publishing → GitHub Actions: owner `AlaaldeenHammad`, repository `Mawid`, workflow `release.yml`, environment `npm`.
   - Same page: Publishing access → "Require two-factor authentication and disallow tokens".
   - Delete the `NPM_TOKEN` secret, and revoke the token on npmjs.com.

   From then on the workflow logs in to npm with GitHub's short-lived OIDC identity; no secret exists to leak.

## B. Every release

1. **Version.** Follow `docs/guide/stability.md`: before 1.0, a breaking change raises the minor version (0.10 → 0.11), anything else the patch. Then:

   ```bash
   npm version <x.y.z> --no-git-tag-version
   ```

   Set the same number in `src/core/engine.js` (`VERSION`; a contract test checks it). In `CHANGELOG.md`, rename `## [Unreleased]` to `## [x.y.z] - <today>` and add a fresh empty `## [Unreleased]` above it.
2. **Check locally** on that commit: `node scripts/release.mjs` (every check, the reproducible build, the packed file installed and loaded, e2e in three browsers). It ends with the commands for step 3.
3. **Merge to `main`**, through a pull request, with CI green. Then tag `main` and push the tag:

   ```bash
   git switch main && git pull --ff-only
   git tag -a vx.y.z -m "Mawid x.y.z"
   git push origin vx.y.z
   ```

4. **Approve.** The workflow runs the checks (about 20 minutes), then waits: GitHub → Actions → the run → "Review deployments" → `npm` → Approve. Only then does it publish.
5. **Watch the rest:** the GitHub Release (notes from the CHANGELOG, the package file, `SHA256SUMS.txt` with SRI hashes, the SBOM); "check npm and the CDNs" (installs from npm, compares the files with a build from the tag, loads the page from jsDelivr and unpkg); the site on Pages.
6. **Hosts:** update the version in the host's `package.json` and read the CHANGELOG section.

A version number can be published only once. If something is wrong after publishing, fix it and release the next patch; `npm deprecate @alaaldeen.hammad/mawid@x.y.z "<why>"` warns anyone who installs the broken one. A pre-release (`0.11.0-rc.1`) goes to the `next` tag, never `latest`.

**1.0.0** comes after the production pilot (`ROADMAP.md`): two weeks without critical issues, the screen-reader pass with NVDA and VoiceOver (`docs/guide/accessibility-testing.md`), and the benchmark on a clinic PC.
