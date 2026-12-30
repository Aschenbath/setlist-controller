# Pre-PR review: setlist-controller#415 Previous and Click re-check (adversarial)

**Branch:** `setlist-controller-415-browser-specs` vs `origin/main` (merge-base `fae452e1`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)  
**Reviewed at:** HEAD `3251c0a957157fde1105de9bfcefe0e33509f7d1` (setlist-controller#415 pre-PR review 4), clean at start, 42 files total, +1074 / −1778  
**Delta under review:** The two fixes for `pre-pr-review-3.md` after `ea088301` (setlist-controller#415 pre-PR review 3), 2 files, +13 / −1  
**Finding 1:** `e9d2fb07` (setlist-controller#415 pre-PR review 3 finding 1: no browser test pressed Timeline's Previous across songs while Live plays)  
**Finding 2:** `637c423e` (setlist-controller#415 pre-PR review 3 finding 2: no browser test turned the metronome off)  
**Reviewed against:** #415, #401, the two MEDIUM findings in review 3, `testing` and `tests-can-go-red`  
**Date:** 2026-12-29  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Compared the supplied review with the tracked copy and matched the closure table to the commit subjects after review 3. | Only the punctuation in the two finding headings differs. Both copies name the same two fixes. Neither spec changed again before HEAD. |
| Before each fix | Ran `pnpm test:e2e e2e/timeline-step.spec.ts` on the first fix's parent and `pnpm test:e2e e2e/count-in.spec.ts` on the second fix's parent in temporary copies. | Four cases passed per file across WebKit and Chromium. |
| 1. Previous during playback | Ran `sh docs/reviews/setlist-controller-415/repro/transport.sh previous` and repeated its Chromium fault and filter on the first fix's parent. | Held. All five selected cases on the parent missed the fault. The script exited 0. Both the merge-base and HEAD caught cue 6 in place of 3. On HEAD the second jump failed at `e2e/timeline-step.spec.ts:85`. |
| 2. Turning Click off | Ran `sh docs/reviews/setlist-controller-415/repro/transport.sh click` and repeated its Chromium fault and filter on the second fix's parent. | Held. All four selected cases on the parent missed the fault. The script exited 0. Both the merge-base and HEAD caught the transport intercepting the press on Click: On. On HEAD the press failed at `e2e/count-in.spec.ts:112`. |
| Regression check | Ran `pnpm test:e2e` on an unmodified archive of HEAD. | 277 passed. WebKit skipped the Chromium-only touch case, which passed in Chromium. Both changed specs and the Timeline transport case passed in both browsers. |

**Overall:** Both restored presses caught the same mistakes as the original browser tests. The clean runs preserved the existing transport checks on both browsers.

## Prior-review closure

Two fully fixed, zero partially fixed, zero untouched.

1. **Closed.** During playback from song 2's Intro, Setlist Previous requests Count Off. Timeline Previous stays disabled until Safe Mode is off. The test then requires cues 6 and 3 in order and a waiting jump to song 1, section 3.
2. **Closed.** The Setlist test presses Click in each state and checks both the displayed state and Live's metronome after each press. Count in and Play still run afterward. The separate Timeline press still checks that playback continues.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The playing Previous case detects a jump that stays in song 2. The stopped Previous, Next and Play case still passes.
- held: 2. The second Click press detects an intercepted tap. The heading Count in, Play from start and both pages' Play controls still reach Live.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. Both MEDIUM blockers from review 3 are closed.
