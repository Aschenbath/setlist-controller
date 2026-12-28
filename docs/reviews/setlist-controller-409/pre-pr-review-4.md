# Pre-PR review: setlist-controller#409 Recheck of page test coverage (adversarial)

**Branch:** `setlist-controller-409-page-tests` vs `origin/main` (merge-base `c53661cd5b1bf031cf8d23a92906afb859275d49`, Merge pull request #422 from nick-vogel/setlist-controller-407-page-cuts)

**Reviewed at:** HEAD `f39adc7de3cbd48198ac4729a2d660eba748bd80` (setlist-controller#409 pre-PR review 3 closure). Clean at start, 29 files changed, +764 / -972.

**Delta under review:** The three finding commits after `773fdead` (setlist-controller#409 pre-PR review 3) match the closure table below. They add 21 lines across three test files and remove none. The separate sweep ran in the HEAD suites and falls outside this recheck.

**Reviewed against:** [#409](https://github.com/nick-vogel/setlist-controller/issues/409), [pre-PR review 3](pre-pr-review-3.md) and its remediation. The supplied copy differs only in punctuation on the three severity headings.

**Date:** 2026-12-28

**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Prior-review closure

All three MEDIUM findings fixed, none partial or outstanding. Each commit subject begins with `setlist-controller#409 pre-PR review 3`.

| Finding | Commit and rest of subject | Result |
| --- | --- | --- |
| 1 | `a7db630c` finding 1: a capo that only partly offsets a key change can leave the chart as typed | Fixed. The capo 1 row checks A shapes alongside the capo 3 cancellation case. |
| 2 | `09258f27` finding 2: numbers with a null stems key can fall back to letters | Fixed. The row passes an explicit null with numbers on and a usable chart key. |
| 3 | `be9085ab` finding 3: saving one part's display can erase another's | Fixed. Both non-default displays are read from the same store after the second write. |

## What was verified and how

I ran `sh docs/reviews/setlist-controller-409/repro/page-cuts.sh` with each argument below. For the parent comparison I used a temporary copy that replaced the test file copy with `git show "$fix^:$suite" > "$work/$suite"`. Production code and the chart helper were unchanged across the fixes. Each parent missed its fault (exit 1). The base and HEAD caught it in the intended assertion (exit 0).

| Check | Method | Result |
| --- | --- | --- |
| 1. Partial capo offset | `capo` returned the typed chart when the keys differed. | Held. At `test/chart-capo.test.ts:30` the result began with G instead of A. |
| 2. Null stems key | `numbers` returned letter names for an explicit null. | Held. At `test/chart-numbers.test.ts:83-89` the result was D, G, A instead of 1, 4, 5. |
| 3. Stored displays | `display` erased other parts' displays on save. | Held. At `test/device-settings.test.ts:149` Keys returned chords over lyrics instead of the section map after saving Vocals. |
| Existing cases | Compared passing test names in each unmodified suite on the parent, fix and HEAD with `pnpm exec vitest run` and its JSON report. | All prior cases kept passing. Capo passed 20, 21 and 22 cases respectively, numbers 15, 16 and 19, and device settings 55, 56 and 57. All 98 passed together at HEAD. |
| Default suite | `pnpm test --maxWorkers=3` | 156 files passed, 4,086 tests passed and 7 skipped. |
| Static checks | `pnpm lint` and `pnpm typecheck` | Both passed. |

**Overall:** Each restored case catches the specific mistake that escaped before its fix. The three additions preserved the existing cases and changed no production code.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The restored partial offset case rejects unchanged chords.
- held: 2. The restored null input rejects letters when the chart key supplies the numbers.
- held: 3. The second write exposes loss of the first part's saved display.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker remains from review 3.
