# Pre-PR review: setlist-controller#415 Browser spec cuts (adversarial, re-check)

**Branch:** `setlist-controller-415-browser-specs` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `9b9977511e85049a2814a0257c70c2037186a8ce` (setlist-controller#415 pre-PR review 3 closure), 0 uncommitted files, 0 untracked files at start, 41 files total vs merge-base, +1029 / -1778
**Delta under review:** Re-check of [pre-pr-review-3.md](pre-pr-review-3.md) (added in `ea08830189061aba36d5c00ff5a8f8c0e75ba4a5`, setlist-controller#415 pre-PR review 3). Fix commits matching `pre-PR review 3 finding` (identical to the closure table): `e9d2fb07743feab04bfdca357f2fd3e71ed2f2a8` (setlist-controller#415 pre-PR review 3 finding 1: no browser test pressed Timeline's Previous across songs while Live plays) and `637c423ee89e1e39337d29a40b7dd395b9fe4a9d` (setlist-controller#415 pre-PR review 3 finding 2: no browser test turned the metronome off), 2 test files (`e2e/timeline-step.spec.ts`, `e2e/count-in.spec.ts`), +13 / -1. One additional non-finding commit (`a558f30dfd3a33b994de1299549dc133d0acfe08`, setlist-controller#415 Press Arm on a paused target, and Go and Back with the lights armed) landed between `ea088301` and closure `9b997751` for sibling single-state presses noted in the closure prose; it is outside the finding commit list and passes in the full browser suite.
**Reviewed against:** `nick-vogel/setlist-controller#415`, [pre-pr-review-3.md](pre-pr-review-3.md) and its remediation closure, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and `tests-can-go-red`.
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high), adversarial pass (re-check)

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Re-check surface and closure match | Diffed the supplied copy (`415-pre-pr-review-3.md`) against `docs/reviews/setlist-controller-415/pre-pr-review-3.md`; ran `git log --reverse --format='%H %s' ea088301..HEAD --grep "pre-PR review 3 finding"`; verified all cited SHAs with `git cat-file -t`; read `git show e9d2fb07` and `git show 637c423e`. | Supplied copy differs only in heading punctuation (em-dashes vs hyphens on the two finding headings). The `--grep` fix list (`e9d2fb07`, `637c423e`) matches the closure table exactly (+13 / -1 across `e2e/timeline-step.spec.ts` and `e2e/count-in.spec.ts`). No product code or rig files changed. |
| 1. Finding 1 closure (Timeline Previous across songs while playing) | Read `e2e/timeline-step.spec.ts:66-87` against Finding 1's brief; ran `sh docs/reviews/setlist-controller-415/repro/transport.sh previous` (Chromium, base vs HEAD with fault); ran the same fault on a `mktemp -d` copy of HEAD in `webkit-ipad`. | Held. Fix keeps the Setlist press and Count Off assertion, switches to Timeline, verifies Previous is disabled under Safe Mode, turns Safe Mode off, presses Previous, polls ordered jump args `[[6], [3]]`, and checks `snapshot.jump` is song 1 section 3. `transport.sh previous` exited 0 (both base and HEAD caught cue `6` instead of `3`). WebKit also failed at `e2e/timeline-step.spec.ts:85` expecting `3` and receiving `6`. |
| 2. Finding 2 closure (Click button turning metronome off) | Read `e2e/count-in.spec.ts:102-143` and `e2e/timeline.spec.ts:261-265` against Finding 2's brief; ran `sh docs/reviews/setlist-controller-415/repro/transport.sh click` (Chromium, base vs HEAD with `.click-toggle.on { pointer-events: none; }`); ran the same fault on a `mktemp -d` copy of HEAD in `webkit-ipad`. | Held. Fix keeps the Setlist Off-to-On press, presses `Click: On` via a normal click, waits for `Click: Off`, and verifies `rig.live.metronome()` is `false` before heading Count in, Play from start, and Play checks. `transport.sh click` exited 0 (both base and HEAD hit pointer-event interception on `Click: On`). WebKit also failed at `e2e/count-in.spec.ts:112` with `<section class="transport" aria-label="Transport">` intercepting pointer events. |
| 3. Parent vs HEAD regression check | Built and ran `e2e/timeline-step.spec.ts`, `e2e/count-in.spec.ts`, and `e2e/timeline.spec.ts` on fix parent `ea088301` (in a `mktemp -d` archive copy) and on unmodified HEAD `9b997751`, across both `webkit-ipad` and `chromium-android`. | Held. All 26 tests passed on `ea088301` and all 26 passed on HEAD (43.0s), with zero regressions in the modified specs or in `e2e/timeline.spec.ts`. |
| Default unit and integration suite | `pnpm test` on unmodified HEAD | Passed: 155 files passed, 3,741 passed, 6 skipped (3,747 total). |
| Full unmodified browser suite | `pnpm test:e2e` on unmodified HEAD | Passed: 277 passed, 1 skipped (Chromium-only touch case on WebKit). |
| Static, config, and private checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | All passed (exit 0). |

**Overall:** Both MEDIUM merge blockers from pre-PR review 3 (findings 1 and 2) are fully closed and proved by execution in both Chromium and WebKit, with zero regressions against the pre-fix parent `ea088301` and a clean full unit and browser suite on HEAD.

## Prior-review closure

2 of 2 fixed findings (both MEDIUM blockers) are fully closed; 0 partially fixed; 0 untouched.

| Finding | Severity | Commit | Result |
| --- | --- | --- | --- |
| 1. Timeline Previous can lose the jump to the previous song during playback | MEDIUM | `e9d2fb07` (setlist-controller#415 pre-PR review 3 finding 1: no browser test pressed Timeline's Previous across songs while Live plays) | Closed. `e2e/timeline-step.spec.ts:66-87` preserves the Setlist press and Count Off assertion, then switches to Timeline, checks Safe Mode disables Previous, disables Safe Mode, presses Previous, asserts ordered cues `[[6], [3]]`, and checks the waiting jump is song 1 section 3. `sh docs/reviews/setlist-controller-415/repro/transport.sh previous` exits 0, and WebKit catches the same fault. |
| 2. Neither remaining Click press turns the metronome off | MEDIUM | `637c423e` (setlist-controller#415 pre-PR review 3 finding 2: no browser test turned the metronome off) | Closed. `e2e/count-in.spec.ts:109-114` preserves the Off-to-On press and adds a real click on `Click: On`, asserting `Click: Off` visibility and `rig.live.metronome() === false` before Count in, Play from start, and Play checks. `sh docs/reviews/setlist-controller-415/repro/transport.sh click` exits 0, and WebKit catches the same pointer-event interception fault. |

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. Finding 1 (`e9d2fb07`) closed; `sh docs/reviews/setlist-controller-415/repro/transport.sh previous` exited 0 (Chromium caught cue `6` vs `3` at `e2e/timeline-step.spec.ts:85`) and WebKit caught the same injected fault.
- held: 2. Finding 2 (`637c423e`) closed; `sh docs/reviews/setlist-controller-415/repro/transport.sh click` exited 0 (Chromium caught pointer interception on `Click: On` at `e2e/count-in.spec.ts:112`) and WebKit caught the same injected fault.
- held: 3. Regression check across `ea088301` vs HEAD `9b997751` on `e2e/timeline-step.spec.ts`, `e2e/count-in.spec.ts`, and `e2e/timeline.spec.ts` passed 26/26 on both sides in both browsers, and the full unmodified `pnpm test` and `pnpm test:e2e` suites passed on HEAD.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM, or LOW findings. Both MEDIUM merge blockers from pre-PR review 3 are closed and verified by execution in Chromium and WebKit with no regressions.
