# Pre-PR review: setlist-controller#411 Cut repeated tests of playback (adversarial)

**Branch:** `setlist-controller-411-playback-tests` vs `origin/main` (merge-base `7161e5b40dcb4877d92196f8f6808595c33ad7ab`, Merge pull request #425 from nick-vogel/setlist-controller-413-propresenter-tests)  
**Reviewed at:** HEAD `ad5f2c83a6adfee73db9ad6c4d0a76f63d9879e2` (setlist-controller#411 pre-PR review 1), clean at start, 51 files total, +842 / -3804  
**Reviewed against:** [#411](https://github.com/nick-vogel/setlist-controller/issues/411), AGENTS.md, testing, public-repository, tests-can-go-red, tests-state-a-rule and whole-surface-of-a-change  
**Date:** 2026-12-29  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Source and scope | Checked origin, repository instructions, review-source, issue, merge base and diff. Searched for consumers of the rigs, fixtures and removed fake option. | Current origin/main is the merge base. 49 test paths, the fake Live and one review record. Only the removed jump case supplied loopAt. |
| Branch checks | pnpm test, pnpm test:contract, pnpm test:skill, pnpm test:scripts, pnpm lint, pnpm typecheck | Green. Default 3,750 passed and 6 skipped. Contract 29, skill 326 and scripts 89 passed. |
| Same mistake on main and HEAD | Applied each fault only in temporary copies. Compared the relevant old case with the remaining tests. | 12 probes. This samples the cuts and cannot establish when each was checked by the author. |
| Broader check for findings 1 and 2 | Ran both faults together in an archive of HEAD with `pnpm test --exclude test/conflict-markers.test.ts`. The Git index check requires a checkout. Inspected the corresponding browser cases. | 154 files, 3,749 passed, 6 skipped. The normal checkout passed the index check. No browser run. |
| A1 | Allow another Fade out during the downward steps | Held, the restore after loss failed |
| A2 | Keep a count-in alive when Live stops before the jump goes | Held, three remaining cases failed |
| A3 | Accept a second Skip during the read that locates the first edit | Broke, finding 2 |
| A4 | Drop the lower bound on a count-in after its start was reached | Held, the backward move test failed |
| A5 | Park stopped Timeline steps only in the forward direction | Broke, finding 1 |
| A6 | Ignore Click while Live plays | Held, toggling back on failed |
| A7 | Omit the snapshot publication when a start times out | Held for this comparison, the old retry case and all 108 selected current cases passed |
| A8 | Clamp a long count to beat zero instead of the song start | Held, the remaining overlap and fade cases caught it |
| A9 | Require a landing sample among the reports used to judge set time | Held, the combined contract run and stopped judgment failed |
| A10 | Time the guide from the previous tempo after a tempo change | Held, the downbeat test failed |
| A11 | Delay the last retry interval to 2,000 ms | Held, the minute of refused attempts failed |
| A12 | Drop a planned jump when its section also loops | Held, the final pass failed to jump |

**Overall:** Two removed cases on current main fail for mistakes the remaining suite lets through. Both losses violate the second acceptance criterion. The controller behaves correctly without the injected faults. Change only the tests.

## Confirmed Issues

### 1. Previous can lose its parked start without failing a test (MEDIUM)

- **Location:** `test/timeline-step.test.ts:302-333`, between the Next and two-press cases.
- **Attribution:** Introduced. `git show 7161e5b4:test/timeline-step.test.ts` has the case at line 420. The range search with `git log -S'Previous inside the song parks'` finds `88e1d3d5` (setlist-controller#411 cut the jump and section step tests another test holds).
- **Real-world trigger:** A leader stops in the Chorus, presses Previous in Timeline view, then Play. A change that restricts parking to Next would resume the Chorus while the leader expects the Intro. The defect in this branch is the loss of the check.

**Evidence**

```ts
// test/timeline-step.test.ts, lines 327-330
    leader.send(across('previous'));
    await liveHasJumps(2);

    expect(jumps()).toEqual([CUES.songThreeIntro, CUES.songTwoChorus]);
```

**Failure mode**

The two-press case ends at the jump. Changing the section parking condition at `src/server/playback-controller.ts:647` to `parks && direction === 'next'` still sends the right jump. The old case saw Play resume at beat 100 instead of 80. All 19 current Timeline cases passed with the fault, as did the 55 cases run across Timeline, bar seek and section navigation. The browser case at `e2e/timeline-step.spec.ts:47` presses Play after Next only.

**Recommended fix**

Parameterize the stopped Next case at line 302 with a Previous row. Start both at 98 and stop at 100. For Previous expect songTwoIntro, beat 80, song 2 section 1, then beat 81. Keep the Next row at songThreeIntro, beat 120, song 3 section 1, then beat 121.

**Remediation brief**

- **Design intent:** A stopped Timeline step parks Play at the selected section. A bare step or pedal step leaves Play to resume at the stop point. The locator jump alone cannot distinguish those outcomes.
- **Full surface:** Change `test/timeline-step.test.ts:302-317` using the helpers at lines 287-300. The calls come from `web/src/TimelineView.tsx:617-619` through `src/shared/command.ts:64` and `src/server/playback-controller.ts:630-655,2101-2108`. The bare and pedal paths are `web/src/SectionControls.tsx:37` and `src/server/server.ts:277`.
- **Must preserve:** Wait for the landing with no pending jump and a fresh playing snapshot. Check one start, no continue, and movement into the chosen section. Keep the pending Next then Previous, End and bare Previous cases at lines 321, 333 and 349.
- **Do not touch:** Controller behavior, the page or the fake. The retry publication experiment in A7 does not establish another lost check.
- **Proof:** Run `bash docs/reviews/setlist-controller-411/repro/playback.sh previous` from the root. It exits 1 now. After remediation it must exit 0 with the clean suite green and the new Previous assertion red under the fault. Inspect the failed assertion to rule out an unrelated failure.

### 2. A second Skip can replace the pending edit without failing a test (MEDIUM)

- **Location:** `test/skip-edit.test.ts:239-276`, the two phases of a rename.
- **Attribution:** Introduced. `git show 7161e5b4:test/skip-edit.test.ts` has the case at line 413. The range search with `git log -S'ignores a second set-skip'` finds `ab2ed572` (setlist-controller#411 cut the small playback tests another test holds).
- **Real-world trigger:** Two Skip commands reach the controller before Live answers the first locator read. Two control pages can send them before either sees the disabled buttons. Losing this guard lets the second tap change which section gets skipped.

**Evidence**

```ts
    rig.live.loseNext(CUE_POINTS);
    rig.live.releaseReplies();
    await vi.waitFor(() => expect(renames()).toHaveLength(1));

    leader.send({ kind: 'set-skip', song: 1, section: 2, skip: true });
```

**Failure mode**

This surviving test at line 258 sends the second command after the rename. Restricting the guard to `renameWaiting && !askedSkip` still protects that phase. Before the first reply, the same change lets the Chorus overwrite the Verse request. The controller probe recorded cue 2, `1 - Chorus +LOOP:2 +SKIP`, in place of cue 1, `1 - Verse +SKIP`. The old case timed out waiting for the skipped Verse. All 17 current edit cases passed, as did the 23 cases run across edit and section skip. The browser test at `e2e/timeline-edit.spec.ts:115` waits until the button is enabled again.

**Recommended fix**

Extend the first held read at line 239. After the pending snapshot and before releasing replies, send Skip for section 2 and await the existing settle barrier. Release the replies, require the Verse alone to be skipped and verify the single Verse rename. Retain the later attempt after the read has finished.

**Remediation brief**

- **Design intent:** The first read finds the current locator by name and beat. The second confirms the rename. One edit owns both reads, including the interval before the first reply.
- **Full surface:** Change `test/skip-edit.test.ts:239-256` using `settle` at line 73 and the existing rename and section helpers. The flow is `web/src/TimelineView.tsx:65,544`, `src/shared/command.ts:82`, `src/server/playback-controller.ts:2244-2252,1808-1822` and `src/server/live-bridge.ts:245`.
- **Must preserve:** Keep the pending snapshot, the unchanged locator check, the no-match release, the post-rename rejection at line 258 and the reconnect case at line 345. Assert the actual locator changed so a missed reply cannot count as success.
- **Do not touch:** Leave the server guard and UI disabling in place. The separate last-active-section rule and planned flags do not serialize edits. A12 covers the combined flags.
- **Proof:** Run `bash docs/reviews/setlist-controller-411/repro/playback.sh skip` from the root. It exits 1 now. After remediation it must exit 0 with the clean suite green and the overlapping edit case red under the fault. Check the printed rename and the case that failed.

## Reviewed and Dismissed

- held: A1, the remaining mid-fade loss and second press case caught a restart while stepping.
- held: A2, the shared count-in fixtures still expose a jump or count left behind after Stop.
- held: A4, playing on after moving back to the landing exposed the missing lower bound.
- held: A6, Click must turn off before the retained test can turn it on again.
- held: A7, the deleted retry case also passed without the timeout publication, so this mutation shows no differential loss.
- held: A8, clamping to zero passed the deleted first-song case and failed the retained later-song cases.
- held: A9, the combined set-time run and the non-playing sample rejected the extra landing requirement.
- held: A10, the planned cue bar caught the stale tempo shared by the guide timers.
- held: A11, the retained fake-clock retry test rejected the two-second interval.
- held: A12, the planned-jump run required the jump after the loop's last pass.

## Verdict

Two MEDIUM merge blockers, zero CRITICAL, HIGH or LOW. Restore coverage for Previous followed by Play and for a second Skip before the initial reply. Both reproductions must detect their fault before merge.

## Remediation: 2026-12-29

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `c0d66c16` | `playback.sh previous` exited 1 before the change and exits 0 after it. With the fault, the Previous row reads beat 100 where it expects 80 | 0 | fixed |
| 2 (MEDIUM) | `88b1fad3` | `playback.sh skip` exited 1 before the change and exits 0 after it. With the fault, the Chorus is renamed in place of the Verse, and the test never sees the Verse skipped | 0 | fixed |

`pnpm test` has 3751 tests passed and 6 skipped. Lint and the type check pass.

## Approach decisions

- A case that alone puts two inputs together comes back as a row of its table, or inside the staying test that already
  holds the same moment, as in the review of setlist-controller#409.
