# Pre-PR review: setlist-controller#411 Cut repeated tests of playback (adversarial)

**Branch:** `setlist-controller-411-playback-tests` vs `origin/main` (merge-base `7161e5b40dcb4877d92196f8f6808595c33ad7ab`, Merge pull request #425 from nick-vogel/setlist-controller-413-propresenter-tests)  
**Reviewed at:** HEAD `e4fdb1ffc83af202d854dfa1a4c25d42836336ae` (setlist-controller#411 pre-PR review 2 closure), clean at start, 53 files total, +1060 / -3813  
**Delta under review:** Re-check of [pre-pr-review-2.md](pre-pr-review-2.md), added in `7f9c0e90` (setlist-controller#411 pre-PR review 2). Only the two fixes below, 2 test files, +17 / -9.  
**Reviewed against:** [#411](https://github.com/nick-vogel/setlist-controller/issues/411), review 2 findings 1 and 2, testing and tests-can-go-red  
**Date:** 2026-12-29  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Compared the supplied review with the tracked copy and matched the fix subjects after the review commit to the closure table. | The copies differ only in severity punctuation. Both commits match. Neither changes controller code. |
| 1. Previous followed by Play | Ran `bash docs/reviews/setlist-controller-411/repro/playback.sh previous` and checked the failed assertions. | Held. The original case and the restored row both passed cleanly. With parking limited to Next, both saw Play start at beat 100 when they expected 80. Only the Previous row failed at HEAD, at `test/timeline-step.test.ts:314`. |
| 1. Existing Timeline behavior | Ran `test/timeline-step.test.ts` from the fix parent in a temporary copy and again at HEAD. Compared the Next assertions before and after the change. | All 19 passed before and all 20 passed after. Next still starts at beat 120 and advances to 121. Both directions check the landing, one start, no continue and the section after one beat. |
| 2. Skip during the first read | Ran `bash docs/reviews/setlist-controller-411/repro/playback.sh skip` and checked the rename and failed case. | Held. The clean run renamed cue 1 (Verse). Allowing a second edit during the read renamed cue 2 (Chorus). The original case and the extended case at `test/skip-edit.test.ts:239` both timed out waiting for the skipped Verse. Only that case failed at HEAD. |
| 2. Existing edit behavior | Ran `test/skip-edit.test.ts` from the fix parent in a temporary copy and again at HEAD. Checked the order of the two commands and the reply release. | All 17 passed on each side. The second command reaches the server before replies resume. The test still checks that a missing locator clears the wait without another rename. The separate post-rename case passed. |
| Branch checks | Ran `pnpm test`, `pnpm lint` and `pnpm typecheck` at HEAD. | 155 files passed, 3,751 tests passed and 6 skipped. Lint and type checking passed. |

**Overall:** Both restored checks fail for the same mistakes as the removed cases. The existing cases in both files still pass.

## Prior-review closure

Two MEDIUM findings fully fixed, none partially fixed and none untouched.

1. `c0d66c16` (setlist-controller#411 pre-PR review 2 finding 1: Previous can lose its parked start without failing a test) restores the Previous row and checks where Play starts.
2. `88b1fad3` (setlist-controller#411 pre-PR review 2 finding 2: a second Skip can replace the pending edit without failing a test) checks the first read and requires exactly one Verse rename.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1. The Previous row catches a return to the stop point even when the jump lands correctly. The existing Timeline cases still pass.
- held: Finding 2. The held read exposes replacement of the first Skip. The existing no-match and post-rename checks still pass.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. Neither prior blocker remains open.
