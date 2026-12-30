# Mawid: Claude Code instructions

Mawid (موعد) is a zero-dependency ES-module scheduler: a standalone, open-source library (Apache-2.0), published on npm as `@alaaldeen.hammad/mawid`. Applications use it as a library, in place of dhtmlxScheduler-style schedulers; no application is built into it.

## Where to start

- **Skill:** use `.claude/skills/mawid-dev/SKILL.md` for all work here: commands, where things are, the phase workflow, test and benchmark patterns, known traps.
- **Status:** `ROADMAP.md` (decisions, phases, release criteria). The docs index is `docs/README.md`.
- **Rules:** follow `docs/principles.md`: keep familiar workflows familiar, and keep the core generic, with domain rules supplied by the host.

## Approval workflow

Work phase by phase:
1. Analyse.
2. Explain the problems with exact files and lines.
3. Propose the change, its risks and the tests.
4. Wait for explicit approval.
5. Implement only that phase and test it.
6. Stop.

Questions and comments are never approval. Never start the next phase until the current one is reviewed.

## Repository rules

- **Never push**, and never create, change or delete remotes, branches or tags on GitHub. The owner pushes.
- **Never commit automatically.** A local commit happens only when the owner asks for it in a separate request.
- **Read-only git is fine:** `status`, `diff`, `log`, `show`, `branch`.
- **No host code here.** Don't copy code, data or internal documents from any application that uses Mawid into this repository, and don't name its private systems. Other repositories on this machine are read-only from this project unless the owner asks for a change there. `npm run scan` checks the repository against a term list kept outside it.
- **Synthetic data only** (`fixtures/`). No patient data, tokens, passwords or access codes, in code, tests, docs or logs.
- **Only the owner releases.** Don't publish the package, and don't create or push version tags; the steps are in `RELEASING.md`.

## Conventions

- **File headers:** every file has `@author Alaaldeen Hammad`, `@copyright 2026 Alaaldeen Hammad` and `@license Apache-2.0`. In `src/`, which ships in the package, the copyright line is `@copyright 2026 Electronic Health Solutions (EHS) and Alaaldeen Hammad`.
- **JSDoc:** use it on exported functions (`**TITLE**`, `@param`, `@return`, `@author`), with `// @ts-check`.
- **Changes:** keep them narrow. Add no runtime dependencies, and do no unrelated refactoring. After a change, run the relevant checks (`npm run check`, `npm run contract`, build, size, scan, e2e) and report the real results.
