# Pre-PR review: setlist-controller#254, #255, #256 Install secrets writer hardening (re-check)

**Branch:** `setlist-controller-254-install-secrets-writer` vs `origin/main` (merge-base `23039c55`, "Merge pull request #388 from nick-vogel/setlist-controller-345-saved-in-live")
**Reviewed at:** HEAD `132b875b` (`setlist-controller#254 pre-PR review 1 closure`) + 0 files with uncommitted changes, 0 untracked files, 9 files total against `23039c55`, +598 / −21.
**Delta under review:** `--recheck docs/reviews/setlist-controller-254/pre-pr-review-1.md` (added in `b64acc8a`, `setlist-controller#254 pre-PR review 1`). Fix commits in scope: `d348fc9b` (`setlist-controller#254 pre-PR review 1 finding 1: a folder that cannot be entered no longer reports a temporary file that was never made`) and `8c6ae8ff` (`setlist-controller#254 pre-PR review 1 finding 2: a test where the cleanup itself fails`), matching the closure table in `132b875b`. Code delta: 2 files (`src/install/write-secrets.ts` +11 / −4, `test/install-secrets.test.ts` +46).
**Reviewed against:** `docs/reviews/setlist-controller-254/pre-pr-review-1.md` (Findings 1 and 2, their briefs and preserved repros, Approach decisions, and Remediation table) per `~/.claude/docs/review/recheck.md`, plus `.claude/rules/public-repository.md` and `.claude/rules/testing.md`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Re-check surface and commit metadata | `DOC_AT=$(git log --diff-filter=A --format=%H -1 -- docs/reviews/setlist-controller-254/pre-pr-review-1.md)`; `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"`; `git cat-file -t` on all cited SHAs; author/committer check | 2 fix commits (`d348fc9b`, `8c6ae8ff`) match the closure table at `132b875b`; working tree clean; all commits use the GitHub noreply address |
| Finding 1 preserved repro | `bash docs/reviews/setlist-controller-254/repro/false-secret-leftover-alarm.sh` | `PASS` (exit 0): `exit=1 stderr_lines=1 files_in_token_dir=0`, no `Could not delete` line |
| Finding 1 regression test (HEAD and red-check on parent) | `pnpm exec vitest run test/install-secrets.test.ts -t "cannot be entered"` at HEAD, and in a temp copy with `git show d348fc9b^:src/install/write-secrets.ts` | HEAD: 1 passed (27 skipped); parent `d348fc9b^`: failed with `AssertionError: expected [ …(2) ] to have a length of 1 but got 2` |
| Finding 2 preserved repro | `bash docs/reviews/setlist-controller-254/repro/rm-fallback-untested.sh` | `CAUGHT` (exit 0): removing `.catch(...)` fails `names each temporary file it cannot delete, and still deletes the others` (1 failed, 27 passed) |
| Finding 2 regression test | `pnpm exec vitest run test/install-secrets.test.ts -t "names each temporary file it cannot delete"` | pass: 1 passed (27 skipped) |
| Parent vs HEAD parity on `write-secrets.ts` | Ran `git show d348fc9b^:src/install/write-secrets.ts` (in `mktemp -d` via `git archive`) and HEAD's `src/install/write-secrets.ts` on 6 cases: `fresh`, `dir0500`, `dir0600`, `dir0000`, `efbig` (`ulimit -f 1`), `uappend` | Identical behavior on `fresh` (`rc=0`, 3 files, modes `600,600,600`), `dir0500` (`rc=1`, 1 stderr line, 0 files), `efbig` (`rc=1`, `EFBIG`, 0 files), and `uappend` (`rc=1`, 2 `Could not delete` lines, 0 token files left); `dir0600` and `dir0000` fixed from 2 stderr lines (with false `Could not delete`) to 1 stderr line (0 `Could not delete`) |
| Secrets and launcher test suites | `pnpm exec vitest run test/install-secrets.test.ts test/install-launcher-scripts.test.ts` | pass: 55 passed (28 in `test/install-secrets.test.ts`, 27 in `test/install-launcher-scripts.test.ts`) |
| Typecheck, lint, and private check | `pnpm typecheck && pnpm lint && pnpm check:private && pnpm check:private --range origin/main..HEAD` | pass (exit 0 on all four) |
| Not run: full `pnpm test` and `pnpm test:e2e` | Re-check scope covers only `src/install/write-secrets.ts` and `test/install-secrets.test.ts`; no server, web, or shared files changed | targeted suites (55 tests across 2 files) plus typecheck, lint, and private checks ran |
| Not run: real `sops`, real install/seed, live devices | Strictly off limits; all checks used made-up values, temp folders, and fake `sops` | verified against fake `sops` and real macOS filesystem semantics |

**Overall:** Both MEDIUM blockers from `pre-pr-review-1.md` are closed and proved by execution, and neither fix commit introduced a regression. `stage()` now opens the temporary file with `open(temporary, 'wx', 0o600)` before adding it to `waiting`, eliminating the false secret-leftover alarm when a folder cannot be entered while preserving `0o600` mode, exclusive creation, partial-write cleanup, and error reporting. The new `chflags uappend` test proves the `rm(...).catch(...)` cleanup fallback end to end and kills the mutation that deletes it. Zero Confirmed Issues remain in this re-check, so the branch is ready to open a PR with the two deferred LOW items tracked as follow-ups.

## Approach decisions
- Stripping the four secret names from the installing shell uses bash's builtin `unset` in `scripts/install-secrets.sh` before `exec sops exec-env`. Carried from review 1.
- Staging every changed secret file to a temporary file before renaming any target handles `#255` without leaving earlier targets replaced on staging errors, while preserving per-file `Changed:` / `Not changed:` accounting on rename errors. Carried from review 1.
- A temporary file path enters `waiting` only after `open(temporary, 'wx', 0o600)` creates it, so `rm` cleanup never runs on a file that was never created (`d348fc9b`). Carried from review 1, verified implemented.
- Cleanup fallback paths (`rm(...).catch(...)`) are exercised in macOS tests using `/usr/bin/chflags uappend` on a target folder, mirroring the adjacent `chflags uchg` test (`8c6ae8ff`). Carried from review 1, verified implemented.

## Prior-review closure
`pre-pr-review-1.md` had 4 confirmed findings (2 MEDIUM, 2 LOW):
- **Fully fixed (2 of 4):**
  - Finding 1 (MEDIUM, `d348fc9b`) — closed. `false-secret-leftover-alarm.sh` prints `PASS` (exit 0), the new test fails on `d348fc9b^` and passes on HEAD, and `dir0600` / `dir0000` both emit a single `Could not write` line with no `Could not delete` line.
  - Finding 2 (MEDIUM, `8c6ae8ff`) — closed. `rm-fallback-untested.sh` prints `CAUGHT` (exit 0), and the new `chflags uappend` test passes on HEAD and asserts the original error, both unremovable temp-file warnings, and continued deletion of the remaining temp file.
- **Partially fixed:** 0.
- **Untouched / deferred (2 of 4):**
  - Finding 3 (LOW, `ulimit -f 1` applying to `FAKE_SOPS_RECORD` in `test/install-secrets.test.ts:316-319`) — marked deferred in the review 1 closure table; not worked in this pass.
  - Finding 4 (LOW, pre-existing untouched `placeSecret` in `src/server/leader-secret.ts:56-61`) — marked deferred in the review 1 closure table; not worked in this pass.
- No MEDIUM-or-higher prior finding remains open, and no prior finding was resolved by editing only a comment or doc.

## Confirmed Issues
None.

## Needs Further Investigation
None.

## Reviewed and Dismissed
- `open(temporary, 'wx', 0o600)` + `file.writeFile(text)` + `file.close()` error-handling paths (`src/install/write-secrets.ts:83-91`) — checked on parent vs HEAD: `open` fails before `waiting.set` on any creation error (`EACCES`, `EROFS`, `EEXIST`), a `writeFile` failure (`EFBIG`) closes the handle ignoring close error and rethrows with `temporary` in `waiting` so cleanup deletes it, and a `close()` failure after `writeFile` still throws with `temporary` in `waiting` so cleanup deletes the temporary file.
- `src/install/write-secrets.ts:75-76` comment update ("before it is made" to "as soon as it exists") — accurate and matches the new code.
- `onTestFinished` cleanup ordering in both new tests (`test/install-secrets.test.ts:336`, `:356`) — registered after `setUp(onTestFinished)` so Vitest's LIFO teardown restores `chmod 0o755` and `chflags nouappend` before `fakeRig` removes the temporary directory; the `cannot be entered` test also restores `0o755` explicitly before calling `homeFiles(setup.rig)`.

## Minor / nits
None.

## Test quality
Tests added in the re-checked fix commits: 2 (both in `test/install-secrets.test.ts`).
- `prints one line, with no temporary file to delete, when the folder cannot be entered` (`d348fc9b`): red against `d348fc9b^` on a real assertion (`expected length 1, got 2`), green at HEAD.
- `names each temporary file it cannot delete, and still deletes the others` (`8c6ae8ff`): kills the `rm(...).catch(...)` deletion mutant in `repro/rm-fallback-untested.sh`, green at HEAD.
- Removal tests: 0. Tautology shapes: 0.

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `test/install-secrets.test.ts` (28/28), and `test/install-launcher-scripts.test.ts` (27/27) all pass at `132b875b`. Run the full `pnpm test` before final merge per repo rules.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this doc; only `docs/reviews/setlist-controller-254/pre-pr-review-2.md` is untracked. Commit it with the subject `setlist-controller#254 pre-PR review 2` if keeping the review trail.
- **Likely reviewer asks:** None on the closed findings; list deferred LOW findings 3 and 4 from `pre-pr-review-1.md` in the PR description / follow-up tickets.

## Verdict
**Ready to open a PR, with follow-ups.** Both MEDIUM findings from `pre-pr-review-1.md` are closed and proved by execution, with zero regressions found on parent-vs-HEAD verification and all targeted checks green. The two deferred LOW findings from `pre-pr-review-1.md` (Findings 3 and 4) do not block the PR and can ship as follow-up tickets.
