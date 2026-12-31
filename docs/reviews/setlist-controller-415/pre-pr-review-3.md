# Pre-PR review: setlist-controller#415 Browser spec cuts (adversarial)

**Branch:** `setlist-controller-415-browser-specs` vs `origin/main` (merge-base `fae452e1`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)  
**Reviewed at:** HEAD `a718533d343c015c68da2eb39c6fffde278b6392` (setlist-controller#415 pre-PR review 2), clean at start, 39 files total, +836 / −1784  
**Reviewed against:** #415, parent #401, `AGENTS.md`, `testing`, `public-repository`, `tests-can-go-red` and `whole-surface-of-a-change`  
**Date:** 2026-12-29  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Compared the merge-base with HEAD, read the changed tests and traced the rig imports. | 33 browser specs including five deletions, one rig, three unit test files and two review records. No product changes. |
| Promise | Compared removed presses against remaining callers and README line 201. Checked equivalence against the local main tip. | The coverage categories still apply. Two removed interactions caught faults the remaining tests miss. The diff cannot establish when each prior check ran. |
| Build and static checks | `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm check:config` on clean copies of HEAD | Passed. |
| Default suite | `pnpm test` with an isolated copy of the tracked index for the conflict-marker check | 155 files passed, 3,741 tests passed, 6 skipped. A first archive lacked Git metadata. A retry pointed scratch tests at the shared Git directory and changed the local identity and worktree path. I removed the overrides, verified the checkout and identity, and reran with isolated metadata. |
| Other suites | `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts` | 29, 326 and 88 passed respectively. |
| Browser suite | `pnpm test:e2e` on unmodified HEAD | 277 passed, one Chromium-only touch case skipped on WebKit. |
| 1. Previous across songs | Sent an ordinary Previous from Timeline only while playing. | Broke. The old spec caught cue 6 in place of 3. All five selected browser cases on HEAD passed. |
| 2. Click while on | Made the on state ignore pointer input. | Broke. The old spec could no longer press the button. Four selected browser cases on HEAD passed. |
| 3. Check-only rows | Removed `followsCues: false` from connection snapshots. | Held. Both the former Charts test and the remaining Playback Mac test failed on the extra arm state. |
| 4. Loop | Dropped the loop from the viewer's Now playing panel. | Held. The page-pair assertion failed. |
| 5. Setup | Suppressed cue-clip warnings when a locator warning was present. | Held. The combined warning assertion failed. |
| 6. Section map | Hid bar counts in the section map. | Held. The Drums assertion failed. |
| 7. Stage status | Removed the waiting jump from the snapshot passed to the leader's status line. | Held. The waiting-jump assertion failed. |
| 8. Manifest update | Ignored every folder watch notification. | Held. The changed chart reached the open page with its scroll and reload marker intact. |
| 9. Connection buttons | Sent an unknown manual button ID from the shared row. | Held. ATEM, Lights and ProPresenter all rejected the wrong result in their moved cases. |
| 10. Offline row | Disabled the offline border rule. | Held. The expected red border stayed grey and the test failed. |
| 11. Pending skip | Disabled the unavailable section rule. | Held. The test caught opacity 1 instead of 0.45. |
| 12. Teardown | Opened two tabs together through a proxy, wrote config and manifest files, then rejected a registered close. | Held. Both pages were closed, the error surfaced, later closes ran and all three temporary paths were gone at exit. |

**Overall:** Two cuts fail #401's requirement that a remaining test catch the same mistake. Both can be covered in tests that already open the relevant view. The injected faults were confined to temporary copies.

## Confirmed Issues

### 1. Timeline Previous can lose the jump to the previous song during playback - MEDIUM

- **Location:** `e2e/timeline-step.spec.ts:66-78` and `e2e/timeline.spec.ts:280-285`
- **Attribution:** Introduced. `git show fae452e1:e2e/timeline-step.spec.ts` lines 79-105 exercise both views from song 2's Intro. `git log -S'await previous.click()'` on that file identifies `6b462356` (setlist-controller#415 Cut the browser cases that repeat a faster test).
- **Real-world trigger:** A leader turns Safe Mode off and presses Previous in Timeline during song 2's Intro. A change that uses the Setlist command while playing leaves the leader in song 2. The defect here is lost regression coverage.

**Evidence**

```ts
await setlistPrevious.click();
await expect.poll(() => rig.received(JUMP).at(-1)?.args).toEqual([SONG_2_COUNT_OFF_CUE]);
```

**Failure mode**

That is now the end of the playing Intro case. The stopped case exercises the crossing command, and the other playing case moves from Verse to Intro within one song. Both pass when Timeline sends a bare Previous only during playback. The old case saw cue 6 (song 2 Count Off) instead of cue 3 (song 1 Ending). The 51 focused unit tests passed with the fault. `test/timeline-step.test.ts:125-136` supplies the intended commands itself, and lines 398-429 check enabled states.

**Recommended fix**

Extend the existing playing Intro case after its Setlist assertion. Switch to Timeline, verify Previous is disabled, turn Safe Mode off and press Previous there. Poll for both cues in order, then verify the waiting jump names song 1, section 3. Keep Previous in the case name so the repro selects it.

**Remediation brief**

- **Design intent:** The Setlist control stays within the song. Timeline can cross to the prior Ending when Safe Mode is off. At the same position the two commands have distinct observable results.
- **Full surface:** Extend `e2e/timeline-step.spec.ts:66-78` using its existing cue constants, watcher and `switchToTimeline`. `web/src/SectionControls.tsx:37` sends bare Previous. `web/src/TimelineView.tsx:617-619` sends crossing Previous and Next. `src/server/playback-controller.ts:630-634` passes that choice to `src/shared/section-step.ts:85-87`.
- **Must preserve:** Keep the Setlist press and its Count Off check, stopped Previous and Next with Play at `e2e/timeline-step.spec.ts:34-64`, and the playing Next and Previous pair in `e2e/timeline.spec.ts:280-285`. A missing second command must fail the poll even if the first one arrived.
- **Do not touch:** Leave product code, rig cleanup and the pending Skip style check alone (dismissals 11 and 12).
- **Proof:** `sh docs/reviews/setlist-controller-415/repro/transport.sh previous` exits 1 on this branch. It should exit 0 once both copies detect the wrong cue. Run the unmodified browser suite as well.

### 2. Neither remaining Click press turns the metronome off - MEDIUM

- **Location:** `e2e/count-in.spec.ts:109-111` and `e2e/timeline.spec.ts:261-264`
- **Attribution:** Introduced. `git show fae452e1:e2e/click.spec.ts` lines 11-30 press On in Setlist and Off in Timeline. `git log -S'await click.click()'` on the deleted file identifies `6b462356` (setlist-controller#415 Cut the browser cases that repeat a faster test).
- **Real-world trigger:** The leader taps Click while the metronome is on. A style change can leave the button visible and enabled while taps hit the transport instead. Both replacement tests stop at seeing On.

**Evidence**

```ts
await page.getByRole('button', { name: 'Click: Off' }).click();
await expect(page.getByRole('button', { name: 'Click: On' })).toBeVisible();
expect(rig.live.metronome()).toBe(true);
```

**Failure mode**

With pointer events disabled on the on state, Chromium reported the transport intercepting the old Setlist press at line 19. Both moved presses still turned the metronome on. The four selected browser cases and 51 focused unit tests passed. `test/click-button.test.ts:47-49,65-75` checks markup and invokes the handler directly, so a misplaced hit target is invisible there.

**Recommended fix**

In the existing Setlist case, press Click again while it shows On. Wait for Off, then verify the fake Live reports false before Count in. Keep the first press and the separate Timeline press. Use the ordinary browser click so an intercepted press fails.

**Remediation brief**

- **Design intent:** The button displays the reported metronome state. Both directions must accept a press and reach Live. A visible label alone cannot prove that the button receives input.
- **Full surface:** Add the reverse press at `e2e/count-in.spec.ts:111`. The two render sites are `web/src/App.tsx:441` and `web/src/TimelineView.tsx:622`. Both use `web/src/ClickButton.tsx:18-27`.
- **Must preserve:** Keep Setlist Off to On, heading Count in, top Play from start and both Play checks at `e2e/count-in.spec.ts:102-140`. Keep Timeline's press during playback and no-stop check at `e2e/timeline.spec.ts:261-264`. A missing state update or unchanged metronome must still fail.
- **Do not touch:** Leave the shared component, stylesheet, connection buttons and offline style checks alone (dismissals 9 and 10).
- **Proof:** `sh docs/reviews/setlist-controller-415/repro/transport.sh click` exits 1 on this branch. It should exit 0 once both copies detect interception. Keep Click in the case name. Verify both browsers with the original styles.

## Reviewed and Dismissed

- held: 3. `e2e/power.spec.ts:12` caught the extra arm state on the shared check-only row.
- held: 4. `test/pages.test.ts:237` caught the missing viewer loop.
- held: 5. `test/pages.test.ts:519` caught the missing second warning.
- held: 6. `test/pages.test.ts:2023` caught the lost Drums bar counts.
- held: 7. `test/stage-status.test.ts:157` caught the missing waiting jump.
- held: 8. `e2e/chart.spec.ts:256` passed with a silent folder watcher.
- held: 9. The moved connection checks failed at the Camera status, Eos command sequence and Clear slide request.
- held: 10. `e2e/producer.spec.ts:26` caught the missing red border.
- held: 11. `e2e/timeline-edit.spec.ts:106` caught the missing dimming.
- held: 12. `e2e/rig.ts:29-39` surfaced the rejected close and still released the tabs, temporary folder, config and manifest.

## Verdict

Two MEDIUM merge blockers, findings 1 and 2. Zero CRITICAL, HIGH or LOW findings. Restore both interactions in the existing cases and rerun both repro modes and the clean suite before merge.

## Remediation: 2026-12-29

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `e9d2fb07` | `transport.sh previous` exits 0: both the old and the current tests fail with the fault | 0 | proved by execution |
| 2 (MEDIUM) | `637c423e` | `transport.sh click` exits 0, in the same way | 0 | proved by execution |

`pnpm test` has 3741 tests passed and 6 skipped, and `pnpm test:e2e` 277 passed and 1 skipped. Lint and the type check
pass.

### The other presses in one state

Both findings are a button that a test still presses, but no longer in one of its states. So the presses of each cut case
were read again against the presses that stay, state by state. Two more had no press left: Arm on a target paused by
hand, and Go and Back with the lights armed. With a fault in each, the tests of this branch passed: eight browser specs in
WebKit and seven vitest files. `a558f30d` presses both again, and with the same faults the two tests fail in both browsers.

## Approach decisions

- A cut browser press counts as kept only when a test that stays presses the same button in the same state.
