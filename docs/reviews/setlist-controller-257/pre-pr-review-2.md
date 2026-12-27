# Pre-PR review: setlist-controller#257, #258 Seed atomicity and argument guard (re-check)

**Branch:** `setlist-controller-257-seed-never-overwrites` vs `origin/main` (merge-base `37b47bf0`, "Merge pull request #391 from nick-vogel/setlist-controller-254-install-secrets-writer")
**Reviewed at:** HEAD `2dec9344` (`setlist-controller#257 pre-PR review 1 closure`) + 0 files with uncommitted changes, 0 untracked files, 5 files total against `37b47bf0`, +364 / −8.
**Delta under review:** `--recheck docs/reviews/setlist-controller-257/pre-pr-review-1.md` (added in `e34b1c0b`, `setlist-controller#257 pre-PR review 1`). Fix commits in scope: `e5989fed` (`setlist-controller#257 pre-PR review 1 finding 1: a test that a refused argument is never printed`), matching the closure table in `2dec9344`. Code delta: 1 file (`test/seed-secrets.test.ts` +2 / −1).
**Reviewed against:** `docs/reviews/setlist-controller-257/pre-pr-review-1.md` (Finding 1, its brief and preserved repro, Approach decisions, and Remediation table) per `~/.claude/docs/review/recheck.md`, plus `.claude/rules/public-repository.md` and `.claude/rules/testing.md`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Re-check surface and commit metadata | `DOC_AT=$(git log --diff-filter=A --format=%H -1 -- docs/reviews/setlist-controller-257/pre-pr-review-1.md)`; `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"`; `git cat-file -t` on all cited SHAs; author/committer check | 1 fix commit (`e5989fed`) matches the closure table at `2dec9344`; working tree clean; all commits since `e34b1c0b` use the GitHub noreply address |
| Finding 1 preserved repro (HEAD) | `bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh` | `CAUGHT` (exit 0): 4 failed (`--dry-run`, `local.env`, `--help=no`, and `LEADER`), 19 passed (23) |
| Finding 1 repro on parent (`e5989fed^`) | Ran the same mutation in `mktemp -d` with `git show e5989fed^:test/seed-secrets.test.ts` | `SURVIVED`: 22 passed (22) before the fix |
| Finding 1 tail-echo mutation (HEAD) | Mutated `src/install/seed-secrets.ts` in `mktemp -d` to append `Got: ${args[0]}` after `USAGE` (leaving stderr line 1 unchanged) and ran `vitest run test/seed-secrets.test.ts` | `CAUGHT`: 1 failed (`LEADER` refused-argument case caught by `seed()`'s secret-value scan), 22 passed (23) |
| Parent vs HEAD test parity | Ran unmutated `test/seed-secrets.test.ts` at `e5989fed^` (in `mktemp -d`) and at HEAD (`pnpm exec vitest run test/seed-secrets.test.ts --reporter=verbose`) | `e5989fed^`: 22 passed (22); HEAD: 23 passed (23), all 22 prior tests plus the new `LEADER` refused-argument case |
| Typecheck, lint, config, and private checks | `pnpm typecheck && pnpm lint && pnpm check:config && pnpm check:private && pnpm check:private --range 37b47bf02e45d0c3c1aba2543605e2a6f2330b57..HEAD` | pass (exit 0 on all five) |
| Not run: full `pnpm test`, `pnpm test:scripts`, `pnpm test:e2e` | Re-check scope covers only `test/seed-secrets.test.ts` (+2 / −1); no production code changed since `pre-pr-review-1.md` | `test/seed-secrets.test.ts` (23/23) plus typecheck, lint, config, and private checks ran |
| Not run: real `sops`, real install/seed, live devices | Strictly off limits; all checks used made-up values, temp folders, and fake `sops` | verified against fake `sops` and real macOS filesystem semantics |

**Overall:** The sole MEDIUM blocker from `pre-pr-review-1.md` (Finding 1) is closed and proved by execution, and the fix commit introduced zero regressions. `test/seed-secrets.test.ts` now includes `[LEADER]` in the refused-argument table and asserts the first stderr line matches `'The seed takes no arguments, so nothing was seeded.'` verbatim, catching both a line-1 echo mutation (`repro/refused-arg-echoed.sh`) and a mutation that echoes the argument after `USAGE`. Zero Confirmed Issues remain in this re-check, so the branch is ready to open a PR with deferred LOW Finding 2 tracked as a follow-up.

## Approach decisions
- Atomic non-overwriting placement for `secrets:seed` (`#257`): `sops encrypt` writes to `${RELATIVE}.${process.pid}.${randomBytes(4).toString('hex')}` in the same directory with `--filename-override setlist-controller/local.env`, `link` puts it in place, and `rm(..., { force: true }).catch(...)` cleans up while still reporting success and exit 0 if `local.env` was already linked. Carried from review 1.
- Argument handling for `secrets:seed` (`#258`): deliberately avoids `parseArgs` + `error.message` so rejected arguments (which could be mistyped secrets) are never echoed and `pnpm secrets:seed -- --help` works. Carried from review 1.
- Guarding the no-echo invariant in `test/seed-secrets.test.ts`: include a known secret (`LEADER`) in the refused-argument cases and assert the first stderr line matches `'The seed takes no arguments, so nothing was seeded.'` verbatim (`e5989fed`). Carried from review 1, verified implemented.
- Cleanup fallback tests (`rm(...).catch(...)`) on macOS use `/usr/bin/chflags uappend` guarded by `it.skipIf(process.platform !== 'darwin')`, mirroring `test/install-secrets.test.ts:352`. Carried from review 1.

## Prior-review closure
`pre-pr-review-1.md` had 2 confirmed findings (1 MEDIUM, 1 LOW):
- **Fully fixed (1 of 2):**
  - Finding 1 (MEDIUM, `e5989fed`) — closed. `docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh` prints `CAUGHT` (exit 0) at HEAD after printing `SURVIVED` on `e5989fed^`, a tail-echo mutation appending `args[0]` after `USAGE` is also caught by the `[LEADER]` case's secret-value scan, and all 23 tests in `test/seed-secrets.test.ts` pass.
- **Partially fixed:** 0.
- **Untouched / deferred (1 of 2):**
  - Finding 2 (LOW, dead `.filter((arg) => arg !== '--')` alongside `args.includes('--help')` and Vitest `it.for` rendering `"--"` for `['--', '--help']`) — marked deferred in the review 1 closure table; not worked in this pass.
- No MEDIUM-or-higher prior finding remains open, and no prior finding was resolved by editing only a comment or doc.

## Confirmed Issues
None.

## Needs Further Investigation
None.

## Reviewed and Dismissed
- `test/seed-secrets.test.ts:230,238` (using `[LEADER]` and `result.stderr.split('\n')[0]` instead of `expect(result.stderr).not.toContain(args[0])`) — `USAGE` legitimately names `local.env`, so checking `not.toContain(args[0])` would fail on the `['local.env']` case; combining the exact line-1 check with `[LEADER]` (which `seed()` scans against the entire stdout and stderr via `VALUES`) closes both line-1 and anywhere-in-output echoing without breaking `['local.env']`.

## Minor / nits
None.

## Test quality
Tests added or modified in the re-checked fix commit (`e5989fed`): 1 new case (`[LEADER]`) and 1 new assertion (`expect(result.stderr.split('\n')[0]).toBe(...)`) in `test/seed-secrets.test.ts`.
- Verified red-before-green via mutation: `repro/refused-arg-echoed.sh` prints `SURVIVED` on `e5989fed^` and `CAUGHT` (4 failed) on HEAD; tail-echo mutation prints `CAUGHT` (1 failed on `LEADER`) on HEAD.
- All 23 tests pass at HEAD. Removal tests: 0. Tautology shapes: 0.

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private` (tree and range `37b47bf0..HEAD`), and `pnpm exec vitest run test/seed-secrets.test.ts` (23/23) all pass at `2dec9344`. Run the full `pnpm test` before final merge per repo rules.
- **Commit hygiene:** Working tree had 0 uncommitted changes before this doc; only `docs/reviews/setlist-controller-257/pre-pr-review-2.md` is untracked. Commit it with the subject `setlist-controller#257 pre-PR review 2` if keeping the review trail.
- **Likely reviewer asks:** None on Finding 1; list deferred LOW Finding 2 from `pre-pr-review-1.md` in the PR description / follow-up ticket.

## Verdict
**Ready to open a PR, with follow-ups.** The sole MEDIUM finding from `pre-pr-review-1.md` (Finding 1) is closed and proved by execution, with zero regressions found on parent-vs-HEAD verification and all targeted checks green. The deferred LOW finding from `pre-pr-review-1.md` (Finding 2) does not block the PR and can ship as a follow-up ticket.
