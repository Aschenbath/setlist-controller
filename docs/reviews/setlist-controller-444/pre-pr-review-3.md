# Pre-PR review: setlist-controller#444 Drop the launcher's clean-up of installs from before 29 November (adversarial)

**Branch:** `setlist-controller-444-old-installs` vs `origin/main` (merge-base `f6851e38cda6f35120a0f30918e5a30dc16498db`, Merge pull request #439 from nick-vogel/setlist-controller-438-decided-cuts)
**Reviewed at:** HEAD `80b784a892e39facbefdd012e431e128f8911f28` (setlist-controller#444 pre-PR review 2), clean at start, 7 files total (+162 / -77; 5 non-review files, +10 / -77)
**Reviewed against:** [#444](https://github.com/nick-vogel/setlist-controller/issues/444), [#401](https://github.com/nick-vogel/setlist-controller/issues/401), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-30
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Script test suite | Ran `pnpm test:scripts` (`test/eos-recording-scripts.test.ts` and `test/install-launcher-scripts.test.ts`). | Passed (74 passed across 2 files). |
| Default test suite | Ran `pnpm test` across all 155 test files. | 154 files passed (3,580 passed, 6 skipped); 1 timeout in untouched `test/cue-clip-names.test.ts` under load (re-tested in Attack 9). |
| Static, config, build and privacy checks | Ran `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `bash -n`, `shellcheck`, and checked commit author/committer addresses. | All project checks and `bash -n` passed; all 5 branch commits use GitHub noreply addresses; `shellcheck` reported only pre-existing notices (`SC2148`, `SC2034`, `SC1091`, `SC2153`, `SC2045`). |
| Attack 1: Old file names absent from scripts | Executed a Node regex scan over code and comments in `scripts/install-launcher.sh`, `scripts/uninstall-launcher.sh`, and `scripts/launcher-common.sh` for `LaunchAgents`, `OLD_*`, `DEV_CONNECTIONS`, `connections.json`, `com.nlvogel.setlist-controller.plist`, `$LABEL.plist`, `login agent`, `29 November`, and `before the (app\|choice\|two)`. | Held. Zero matches across all three scripts. |
| Attack 2: Old files present on disk during install and uninstall | Ran `scripts/install-launcher.sh` and `scripts/uninstall-launcher.sh` in a scratch git repo and fake `launchctl`/`pnpm` rig in `mktemp -d` with all three old files present alongside `connections-dev.json`, and again with `connections.json` present without `connections-dev.json`. | Held. Install no longer refuses or renames `connections.json`, stops the running job, writes both job plists and `config/connections-dev.json`, and leaves all three old files untouched; uninstall removes only the new artifacts and leaves the old files untouched. |
| Attack 3: Spaces in `HOME` and checkout, plus empty `HOME` uninstall | Ran `scripts/uninstall-launcher.sh` against an empty `HOME`, then ran `scripts/install-launcher.sh`, `plutil -lint`, and `scripts/uninstall-launcher.sh` using `HOME` and checkout paths containing spaces. | Held. Empty uninstall exited 0; install wrote valid plists and updated `releases/current`; uninstall removed all installed artifacts with exit 0. |
| Attack 4: Running server stop and delayed `launchctl bootout` unload | Ran `scripts/install-launcher.sh` with a loaded fake job where `launchctl bootout` exits 1 and the marker clears after 0.5 s (`FAKE_BOOTOUT_ERROR`, `FAKE_UNLOAD_AFTER=0.5`). | Held. `stop_job` polled `launchctl print` until the job unloaded and install exited 0. |
| Attack 5: Failure paths (non-Darwin OS and build failure cleanup) | Shadowed `uname` to print `Linux` across all four launcher scripts, and triggered `FAKE_BUILD_ERROR=boom` during `scripts/install-launcher.sh` with a loaded server. | Held. All four scripts exited 1 with `macOS only`; build failure left the running server loaded and removed the temporary `.build.*` folder via the `EXIT` trap. |
| Attack 6: Contract with callers (`install-config.sh`, `install-secrets.sh`, `src/launcher/main.ts`) | Ran `scripts/install-launcher.sh`, exercised `releases/current/src/launcher/main.ts` (`start --connections production`, switch to `dev`, `stop`) against the installed plists and config files, and ran `scripts/install-config.sh check` and `scripts/install-secrets.sh` under `set -euo pipefail`. | Held. Every caller exited 0 with no unbound variable or missing path. |
| Attack 7: Exact file inventory for install and uninstall | Installed over a running fake server, inventoried every file under `HOME` and ran `plutil -lint`, then wrote a server log, ran `scripts/uninstall-launcher.sh`, and checked the remaining file list. | Held. Install stopped the server, wrote both plists, `releases/current`, config files, and the applet, and wrote nothing in `Library/LaunchAgents`; uninstall left only the three config files and `server.log`. |
| Attack 8: Old-install wording removed from `docs/install.md` and other docs | Executed a Node regex scan over `docs/install.md` and a `git grep` across all non-review Markdown files for old-install, `LaunchAgents`, `connections.json`, and rename phrasing. | Held. Zero remaining claims that the install or uninstall script moves or cleans up an old install. |
| Attack 9: Full-suite timeout attribution in `test/cue-clip-names.test.ts` | Checked `git log -1` on `test/cue-clip-names.test.ts` and ran `pnpm exec vitest run test/cue-clip-names.test.ts` in isolation. | Held. File was last touched in `d3260e4e` (pre-existing, untouched by this branch) and all 16 tests passed in 663 ms. |
| Attack 10: `stop_job()` return code when a job never unloads | Inspected `scripts/launcher-common.sh:23-30` against `f6851e38`. | Cleared. Only the comment above `stop_job()` changed; its loop and callers are unchanged from base. |

**Overall:** Every acceptance criterion for `#444` holds under execution: the three launcher scripts name none of the pre-29-November files, installs still stop a running server and write valid job definitions without touching `LaunchAgents`, uninstalls remove what installs create while preserving logs and config, all callers stay compatible, and `docs/install.md` no longer describes old-install migration. No break was proved on this branch.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1, Node regex scan of `scripts/install-launcher.sh`, `scripts/uninstall-launcher.sh`, and `scripts/launcher-common.sh` found zero references to the three old files or pre-29-November migration.
- held: Attack 2, executed `scripts/install-launcher.sh` and `scripts/uninstall-launcher.sh` with all three old files present on disk (with and without `connections-dev.json`); install succeeded, stopped the running server, updated `connections-dev.json` from `config/`, and left the old files untouched, and uninstall removed only the new files.
- held: Attack 3, executed `scripts/uninstall-launcher.sh` on an empty `HOME` and ran full install, `plutil -lint`, and uninstall with spaces in both `HOME` and the checkout path; all exited 0.
- held: Attack 4, executed `scripts/install-launcher.sh` with a loaded job whose `launchctl bootout` failed initially and unloaded after 0.5 s; `stop_job` polled until unload completed before continuing install.
- held: Attack 5, executed all four scripts with `uname` shadowed to `Linux` (all refused with exit 1) and triggered a `pnpm build` failure during install (left the running job loaded and cleaned up `.build.*`).
- held: Attack 6, executed `releases/current/src/launcher/main.ts` (`start` production, switch to dev, `stop`), `scripts/install-config.sh check`, and `scripts/install-secrets.sh` against artifacts written by `scripts/install-launcher.sh`; all callers succeeded with no missing variable or path.
- held: Attack 7, executed full install and uninstall and audited the complete file tree under `HOME`; install stopped the running server, wrote both valid job plists and nothing under `Library/LaunchAgents`, and uninstall removed the applet, releases, and both plists while keeping logs and config files.
- held: Attack 8, scanned `docs/install.md` and grepped all non-review Markdown files; no remaining text claims the script moves or cleans up an old install.
- held: Attack 9, checked `test/cue-clip-names.test.ts` (`d3260e4e`, untouched by this branch) and ran it standalone via `pnpm exec vitest run test/cue-clip-names.test.ts`; all 16 tests passed in 663 ms.
- cleared: `scripts/launcher-common.sh:23-30`, `stop_job()` returning 0 if a job stays loaded past 10 seconds is unchanged from base `f6851e38` (this branch only edited the comment above it).

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Ready to open PR.
