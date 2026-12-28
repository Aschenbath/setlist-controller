# Pre-PR review: setlist-controller#408 Cut repeated tests of the ATEM, the connections, the hub and the scripts (re-check of review 1)

**Branch:** `setlist-controller-408-connection-tests` vs `origin/main` (merge-base `bb7a7b2f2a88cc907aaa653091bbeea879be6854`, "Merge pull request #421 from nick-vogel/setlist-controller-406-set-builder-cuts")
**Reviewed at:** HEAD `6fae603909ba0960486d729d9cdc48e1abd3a789` ("setlist-controller#408 Merge main, and keep the scrubber test with no arguments now that two scripts share its folders"), clean starting tree (0 uncommitted changes, 0 untracked files)
**Re-checked doc:** `docs/reviews/setlist-controller-408/pre-pr-review-1.md` (added in `c4cd1bc372f59455400f9ff37cb81db65f3c8fb6`, "setlist-controller#408 pre-PR review 1"; closure appended in `b1e5a926f6f6c700054b4bdc4bee85d94667dd04`, "setlist-controller#408 pre-PR review 1 closure")
**Scope (fix commits):** 2 commits matching `--grep "pre-PR review 1 finding"` after `c4cd1bc3` (2 files, +48 / -0):
- `5d75939a5b8e5818b3a01ddad1c94f2983f87646` ("setlist-controller#408 pre-PR review 1 finding 1: no test held the seed command's failed clean-up of its temporary file") — `test/seed-secrets.test.ts` (+35)
- `51c2878c93041f8eb232a7f3dce5f4f55696f2d7` ("setlist-controller#408 pre-PR review 1 finding 2: no test held a Start that fails after its name failed too") — `test/atem.test.ts` (+13)

*Surface note:* `pre-pr-review-1.md`'s closure table also cites the subsequent merge commit `6fae603909ba0960486d729d9cdc48e1abd3a789` as `fixed in part` for Finding 3 (LOW). Because `6fae6039` does not match `--grep "pre-PR review 1 finding"`, the re-check scope uses the 2-commit `--grep` list above per `~/.claude/docs/review/recheck.md`, and the restored default-path test in `test/scrub-pco-fixtures.test.ts` was also verified.

**Reviewed against:** `docs/reviews/setlist-controller-408/pre-pr-review-1.md`, `AGENTS.md`, `.claude/rules/public-repository.md`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon, high) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Surface & SHA verification | `git log --diff-filter=A` on `pre-pr-review-1.md`, `git log --grep "pre-PR review 1 finding"`, `git show --stat 5d75939a 51c2878c`, `git cat-file -t` on all cited SHAs, `git status --porcelain` | Clean starting tree; 2 fix commits (`5d75939a`, `51c2878c`, +48 / -0 across `test/seed-secrets.test.ts` and `test/atem.test.ts`); all cited SHAs verified as commits. |
| Finding 1 repro (`seed-secrets` cleanup `.catch`) | `node docs/reviews/setlist-controller-408/repro/review-1-seed-secrets-rm-catch.mjs` | **Closed (exit 0):** `MUTANT CAUGHT: test/seed-secrets.test.ts failed when rm(...).catch(...) was removed.` |
| Finding 2 repro (`atem` naming + start double failure) | `node docs/reviews/setlist-controller-408/repro/review-1-atem-name-and-start-fail.mjs` | **Closed (exit 0):** `MUTANT CAUGHT: test/atem.test.ts failed when startRecording() failure after nameRecording() failure was swallowed.` |
| Finding 1 & 2 diff fidelity vs original tests | Compared `5d75939a` and `51c2878c` diffs against `git show eea184f5:test/seed-secrets.test.ts` and `git show eea184f5:test/atem.test.ts` | Restored tests match the original merge-base tests verbatim; neither fix commit modifies production files or existing tests/helpers. |
| Changed test suites | `pnpm exec vitest run test/seed-secrets.test.ts test/atem.test.ts test/scrub-pco-fixtures.test.ts` | Passed: 3 test files, 143 tests passed (`test/seed-secrets.test.ts` 24/24, `test/atem.test.ts` 114/114, `test/scrub-pco-fixtures.test.ts` 5/5). |
| Finding 3 (LOW) default-path check | Mutated `'dist/pco-raw'` to `'nonexistent/raw'` in `scripts/scrub-pco-fixtures.mjs` inside a `mktemp -d` copy and ran `vitest run test/scrub-pco-fixtures.test.ts` | **Mutant caught:** the restored no-argument test fails when the default raw folder breaks. |
| Typecheck, lint, config & private checks | `pnpm typecheck && pnpm lint && pnpm check:config && pnpm check:private --range origin/main..HEAD` | All four passed (exit 0). |
| Full default & scripts test suites | Not run | Re-check scope only tests the files touched by the fix commits (`test/seed-secrets.test.ts`, `test/atem.test.ts`) plus `test/scrub-pco-fixtures.test.ts`; full suite passed in review 1 and no production files were changed by the fix commits. |

**Overall:** Both MEDIUM gate findings from pre-PR review 1 are closed: `5d75939a` restores both `rm(...).catch(...)` cleanup-failure tests in `test/seed-secrets.test.ts`, `51c2878c` restores the combined naming-and-start failure test in `test/atem.test.ts`, both preserved mutation repros now exit 0 (`MUTANT CAUGHT`), and all 143 tests across the three affected suites pass with zero regressions. Finding 3 (LOW, non-gate) was partially addressed outside the fix-commit list during the `main` merge (`6fae6039`), which kept the no-argument defaults test in `test/scrub-pco-fixtures.test.ts` while leaving the relative-path test removed as documented. The branch is ready to open a PR.

## Prior-review closure
- **Fully fixed (2 of 2 gate findings):**
  - **Finding 1 (MEDIUM):** Fixed in `5d75939a5b8e5818b3a01ddad1c94f2983f87646`. Restored the `spawnSync` import and both cleanup-failure tests in `test/seed-secrets.test.ts:188-220` covering both branches of `src/install/seed-secrets.ts:86-89` (`code === 0 && !linkError` append-only folder case on macOS, and `sops` failure with `0o600` folder `EACCES` case). `review-1-seed-secrets-rm-catch.mjs` exits 0; all 24 tests in `test/seed-secrets.test.ts` pass.
  - **Finding 2 (MEDIUM):** Fixed in `51c2878c93041f8eb232a7f3dce5f4f55696f2d7`. Restored `turns the row red with the Start's own failure when the name and the Start both fail, and logs the name's` in `test/atem.test.ts:924-935` covering `src/server/atem.ts:441-455`. `review-1-atem-name-and-start-fail.mjs` exits 0; all 114 tests in `test/atem.test.ts` pass.
- **Partially fixed (1 of 1 non-gate finding):**
  - **Finding 3 (LOW):** Marked `fixed in part` in the review 1 closure table via merge commit `6fae603909ba0960486d729d9cdc48e1abd3a789`. The no-argument defaults test (`reads dist/pco-raw/ and writes test/fixtures/planning-center/ when run with no arguments`) is restored in `test/scrub-pco-fixtures.test.ts:124-139` matching `origin/main` (`bb7a7b2f`), catching broken default folder paths in `scripts/scrub-pco-fixtures.mjs`; the relative-path test remains intentionally removed. Not a merge gate per review 1.
- **Untouched:** 0.

## Approach decisions
- **Error-path test restoration (carried forward from review 1):** Both fix commits (`5d75939a`, `51c2878c`) restore the original error-path tests verbatim rather than writing new replacements, matching the approach decision recorded in `pre-pr-review-1.md`.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed
- `5d75939a` (`test/seed-secrets.test.ts:1,188-220`) — cleared: adds only the `spawnSync` import and the two original cleanup-failure tests (with `onTestFinished` hooks restoring `chflags nouappend` and `chmod 0o755`), touches no production code or existing tests, passes all 24 tests in `test/seed-secrets.test.ts`, and flips `review-1-seed-secrets-rm-catch.mjs` from red to green.
- `51c2878c` (`test/atem.test.ts:924-935`) — cleared: adds only the original double-failure test (relying on top-level `afterEach` `vi.restoreAllMocks()` at `test/atem.test.ts:22`), touches no production code or existing tests, passes all 114 tests in `test/atem.test.ts`, and flips `review-1-atem-name-and-start-fail.mjs` from red to green.
- `6fae6039` (`test/scrub-pco-fixtures.test.ts:124-139`) — cleared: kept the no-argument defaults test as `origin/main` (`bb7a7b2f`) has it (running from `root`, matching `main`, not a regression); passes all 5 tests in `test/scrub-pco-fixtures.test.ts` and catches a mutated `'dist/pco-raw'` default in `scripts/scrub-pco-fixtures.mjs`.

## Minor / nits

None.

## Test quality
tests added (restored in fix commits): 3 (`test/seed-secrets.test.ts` × 2 in `5d75939a`, `test/atem.test.ts` × 1 in `51c2878c`) · red-before-green verified via preserved mutation repros: 3/3 (plus the no-argument defaults test kept from `main` in `6fae6039` verified against a mutated default folder) · tautology shapes found: 0 · removal tests found: 0.

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, and the targeted Vitest runs for `test/seed-secrets.test.ts`, `test/atem.test.ts`, and `test/scrub-pco-fixtures.test.ts` all pass at HEAD `6fae6039`. Run the full `pnpm test` suite before opening/merging the PR if required after the `main` merge (`6fae6039`).
- **Commit hygiene:** Working tree had zero uncommitted changes before this doc was written; only `docs/reviews/setlist-controller-408/pre-pr-review-2.md` is added.
- **Likely reviewer asks:** None; note in the PR description that Finding 3's relative-path scrubber test remains intentionally removed while the no-argument defaults test is kept.

## Verdict
**Ready to open PR** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW). Both MEDIUM gate findings from review 1 are closed with executed mutation-repro proof and zero regressions in the fix commits.
