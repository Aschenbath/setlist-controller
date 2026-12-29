# Pre-PR review: setlist-controller#408 Connection and script test cuts (adversarial)

**Branch:** `setlist-controller-408-connection-tests` vs `origin/main` (merge-base `bb7a7b2f2a88cc907aaa653091bbeea879be6854`, Merge pull request #421 from nick-vogel/setlist-controller-406-set-builder-cuts)
**Reviewed at:** HEAD `e0b79fbb60eef02906629d21926d2309d86ed209` (setlist-controller#408 pre-PR review 3 closure), clean starting tree, 48 files total, +928 / −1633
**Re-checked doc:** [Review 3](pre-pr-review-3.md), added in `79dd893732f84bbb9b89df9d4ca5a0a0866bc5ee` (setlist-controller#408 pre-PR review 3). The supplied copy differs only in how its headings mark severity.
**Reviewed against:** #408, the test retention rule in #401 and the fixes recorded in review 3
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The two subjects matching `pre-PR review 3 finding` after review 3 define the scope, two test files with 11 lines added and 3 removed.

- `5786af4871bb45dd4b41a3817221853489c055d0` (setlist-controller#408 pre-PR review 3 finding 1: no test held the producer row's recording time when no disk is marked working), `test/atem.test.ts`
- `2d7b07e41258a221519f7fb5dfc3db1f8ab48dc2` (setlist-controller#408 pre-PR review 3 finding 2: no test held a fixture folder given relative to the current directory), `test/scrub-pco-fixtures.test.ts`

The closure table also credits finding 3 to `39744457558c940c063998c1d1aa1cea62a8dd71` (setlist-controller#408 Hold four rules that only removed tests held). Its subject falls outside that list. I ran the saved timeout repro and the restored test to check that closure alone. The other changes in that commit are outside this review.

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Checkout and scope | Checked origin, instructions, branch, status, merge base, both fix diffs and all cited commits | Clean start. Neither fix changes runtime code. |
| Finding 1 | `PROBE=disk pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-runtime.mjs --root . test/atem.test.ts test/native-loaders.test.ts`, first with `OLD=5786af48^`, then at HEAD | All 120 parent tests passed with the mistake. At HEAD only `test/atem.test.ts:1189` failed. The row lost the 20 minutes left. |
| Finding 2 | `pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-scrub.mjs --root .`, first with `OLD=2d7b07e4^`, then at HEAD | All five parent tests passed with the mistake. At HEAD only `test/scrub-pco-fixtures.test.ts:63` failed. Resolving the relative folders beside the script produced exit 1 instead of 0. |
| Finding 3 closure | `PROBE=timeout pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-runtime.mjs --root . test/rig-close.test.ts` | Only `test/rig-close.test.ts:68` failed. Ignoring a single timeout left the expected server error missing. |
| Unchanged implementation | `pnpm exec vitest run test/atem.test.ts test/native-loaders.test.ts test/scrub-pco-fixtures.test.ts test/rig-close.test.ts` | All 129 tests passed across four files. |
| Default suite | `pnpm test` | 4,061 passed and 6 skipped in 156 files. |
| Type check | `pnpm typecheck` | Passed. |

**Overall:** Both medium findings are closed. Each changed test detects the mistake that passed on its parent, and the affected suites pass against the unchanged implementation. I found no regression in either fix.

## Prior-review closure

Three fixed, none partially fixed, one deferred. Findings 1 and 2 are closed in the two scoped commits. The timeout repro confirms finding 3 separately. Review 3 deferred finding 4 (LOW), the exact ATEM event type check. It has no fix to recheck.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1. The restored producer row test distinguishes the switcher's 20 minutes from the spare disk's five hours. It fails if the row omits the time, even when the separate pre-service check still works.
- held: Finding 2. The replacement test passes both paths relative to a separate working directory. It still checks the absolute destination, the three output files, stale JSON removal and the unchanged README. The absolute-path and default-folder cases still pass.
- held: Finding 3. The restored test detects a missing server timeout error. With the normal harness it also checks the deadline and binds the released port.

## Verdict

No proven break in the fixes. 0 CRITICAL, 0 HIGH, 0 MEDIUM and 0 LOW in this recheck. No merge blocker remains from review 3. Its deferred LOW finding 4 remains a follow-up.
