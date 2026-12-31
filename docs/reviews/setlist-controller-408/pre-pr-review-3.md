# Pre-PR review: setlist-controller#408 Connection and script test cuts (adversarial)

**Branch:** `setlist-controller-408-connection-tests` vs `origin/main` (merge-base `bb7a7b2f2a88cc907aaa653091bbeea879be6854`, Merge pull request #421 from nick-vogel/setlist-controller-406-set-builder-cuts)
**Reviewed at:** HEAD `57fa73b0913a65ccf8bd2aa5ac1f8faed3cfa63f` (setlist-controller#408 pre-PR review 2), clean worktree, 44 files total, +654 / −1678
**Reviewed against:** #408 and the test retention rule in #401, AGENTS.md, testing and public-repository
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Checkout | Checked origin, instructions, branch, refs, diff and status | Correct repository. One source comment, 39 test and fixture files, four prior review artifacts excluded from the attack. |
| Current main | Compared the merge base with `c53661cd` (Merge pull request #422 from nick-vogel/setlist-controller-407-page-cuts) | No change to the four cases below or their code. Cannot establish the timing of earlier manual checks from the diff. |
| Default suite | `pnpm test` | 4,057 passed, 6 skipped in 156 files |
| Other suites | `pnpm test:scripts`, `pnpm test:contract`, `pnpm test:skill` | 89, 34 and 321 passed respectively |
| Static checks | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private` | All passed |
| A1 | Drop the switcher's time from the producer row when no disk is marked working | Broke, finding 1 |
| A2 | Resolve explicit relative scrubber paths beside the script | Broke, finding 2 |
| A3 | Ignore a single shutdown timeout | Broke, finding 3 |
| A4 | Add optional context to the ATEM error event | Broke, finding 4 |
| A5 | Reuse the last all-device message ID for identical text | Cleared by the browser spec after the unit and hub tests passed the mutation |
| A6 | Prefer the first disk even when the switcher reports no time | Held, the row test detected a spurious duration |
| A7 | Use the zero-based month in recording names | Held, two tests failed |
| A8 | Ignore manual cuts outside Pro and Camera while a report is pending | Held, the pause test timed out waiting for the missing state |
| A9 | Omit closing the ATEM client | Held, the loader test failed |
| A10 | Leave the failed socket process marked usable | Held, four tests failed |
| A11 | Pause every armed target on Fade out | Held, ten tests failed |
| A12 | Match only the first MIDI message in a switch's list | Held, the second Next failed |
| Remaining cuts | No further mutations after the 12-run limit | Not run individually. The green suites do not establish equivalence for every deletion. |

**Overall:** Four changes that the base caught now pass the affected checks. The branch changes no runtime behavior. The failures below concern #408's promise that a remaining test detects the same mistake.

The repros run from the repository root. They change code in memory or in a temporary copy. Each command currently succeeds with the mistake present. After restoring coverage, the command must fail on the named assertion or type check, and the ordinary suite must pass. Prefix a command with `OLD=bb7a7b2f` to use the base test. For the base ATEM recording run, use the narrower command given below to avoid unrelated deleted fixtures.

## Confirmed Issues

### 1. The producer row can lose the switcher's remaining time unnoticed (MEDIUM)

- **Location:** `test/atem.test.ts:1185` and `test/atem.test.ts:1596`
- **Attribution:** Introduced. `git show bb7a7b2f:test/atem.test.ts` lines 1851-1856 checked the row. `git log -S"shows the switcher's own time" bb7a7b2f..HEAD -- test` identifies `42611696` (setlist-controller#408 Drop the ATEM tests another test already holds, and share the set-up of the rest).
- **Real-world trigger:** The producer checks recording time before the service. The switcher reports available time and a disk, but no listed disk matches the working set. The adapter reads these reports separately. This pass used the existing fake, with no hardware claim.

**Evidence**

`src/server/atem.ts:647-649` reads `const time = workingTimeLeft(recording)` to build the line. The check at line 688 reads the same helper separately.

**Failure mode**

I changed only the row to take a working disk's time or null. All 120 ATEM and loader tests passed. The base row assertion saw only “Not recording” where it expected 20 minutes left. The surviving pre-service check still reported the shortage correctly.

**Recommended fix**

Put the base row test back alongside the no-time case, using the existing `proIso` and `atemRig` helpers. Give the spare five hours, mark it nonworking, give the switcher 20 minutes and assert the producer sees 20 minutes.

**Remediation brief**

- **Design intent:** The working disk takes precedence. When none is identified, the switcher's time still reaches the producer. The pre-service warning and the row are distinct outputs.
- **Full surface:** Change `test/atem.test.ts:1185` only. The report comes from `src/server/atem-switcher.ts:189-199` through `src/server/atem.ts:308,619-620,647-651`. The separate check is exercised at `test/atem.test.ts:1596-1599`.
- **Must preserve:** Keep the null-time case at 1185, the no-disk case at 1330, and the working-disk priority check at 1619. If the switcher also lacks a time the row must show none.
- **Do not touch:** The production helper, recording names or manual-cut logic. See A6-A8.
- **Proof:** `PROBE=disk pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-runtime.mjs --root . test/atem.test.ts test/native-loaders.test.ts`. Compare with `OLD=bb7a7b2f PROBE=disk pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-runtime.mjs --root . test/atem.test.ts -t recording` (one failure, 71 passed).

### 2. No test catches explicit relative fixture paths resolved from the wrong folder (MEDIUM)

- **Location:** `test/scrub-pco-fixtures.test.ts:54-66,107-138`
- **Attribution:** Introduced. `git show bb7a7b2f:test/scrub-pco-fixtures.test.ts` lines 107-117 ran from the input folder's parent. `git log -S'resolves a relative --raw' bb7a7b2f..HEAD -- test` identifies `439a0fe9` (setlist-controller#408 Drop the install, launcher and script tests another test already holds).
- **Real-world trigger:** An operator runs the documented fixture command from a recording workspace, passing relative input and output folders. The defaults are repository-relative, while explicit arguments belong to the caller's directory.

**Evidence**

`scripts/scrub-folders.mjs:10` chooses between `resolve(import.meta.dirname, '..', fallback)` and `resolve(given)`.

**Failure mode**

I replaced the latter with `resolve(import.meta.dirname, given)` in a scratch copy. All five tests passed. The base relative-path test alone failed with exit 1 instead of 0. Absolute arguments and omitted arguments both bypass the mistake.

**Recommended fix**

Use relative arguments in the existing replacement case. Compute both paths with `relative(cwd, raw)` and `relative(cwd, out)` from a scratch working directory distinct from the script's. Pass that directory as the third argument to `scrub`.

**Remediation brief**

- **Design intent:** The operator chooses the folders. A successful run replaces the intended JSON files while retaining the hand-written README. Empty input must leave output untouched.
- **Full surface:** Add `relative` to the path import at `test/scrub-pco-fixtures.test.ts:4`, use `scratchFolder()` at line 17 for the working directory and change the call at line 60. The runner already accepts a working directory at line 26. Both `scripts/scrub-pco-fixtures.mjs:18` and `scripts/scrub-propresenter-fixtures.mjs:19` call the shared resolver.
- **Must preserve:** Assert the absolute destination, three written files, stale JSON removal and unchanged README at lines 62-66. Keep the in-place, symlink, empty-input, byte-for-byte and default-folder tests. All inputs and outputs must stay in scratch folders.
- **Do not touch:** The real recordings, committed fixtures or either scrub script. The existing in-place and empty-input cases still need their absolute paths.
- **Proof:** `pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-scrub.mjs --root .` (five pass, base one failure and five passes).

### 3. A single stuck shutdown step can be reported as a success (LOW)

- **Location:** `test/rig-close.test.ts:32-51`
- **Attribution:** Introduced. `git show bb7a7b2f:test/rig-close.test.ts` lines 54-77 held a target open. `git log -S'fails, naming the server' bb7a7b2f..HEAD -- test` identifies `206cadfa` (setlist-controller#408 Drop the hub, device, message and pedal tests another test already holds).
- **Real-world trigger:** A test target never settles during teardown. Capped at LOW because the timeout belongs to the test harness, with no stage user path. Revisit if a runtime caller of `closeInOrder` appears under `src/`.

**Evidence**

`test/harness.ts:302` throws when `open.length > 0`. The remaining partial-request test requires a successful close.

**Failure mode**

With the threshold changed to more than one open step, both tests passed. The removed test received no error after the server timed out. It also checked that the fake Live's port was released.

**Recommended fix**

Restore the original stuck-target case and its two imports. Release the held stop in a finally block so an assertion failure cannot leave it running.

**Remediation brief**

- **Design intent:** Teardown has a shared deadline. Report a stalled step by name and still give each later resource a chance to close.
- **Full surface:** Restore the datagram and fake-target imports at `test/rig-close.test.ts:1-6` and the test before line 51. The order is set at `test/harness.ts:259-263`, the deadline at 270-302. The proxied browser rig also uses the helper at `e2e/rig.ts:69`.
- **Must preserve:** Keep the fast successful partial-request case and the stopLive case. Check the server timeout, the upper bound and successful port rebind. Always close the probe socket after binding.
- **Do not touch:** Production shutdown or the loader's separate client-close test, which caught A9.
- **Proof:** `PROBE=timeout pnpm exec vitest run --config docs/reviews/setlist-controller-408/repro/review-3-runtime.mjs --root . test/rig-close.test.ts` (two pass, base one failure and two passes).

### 4. The new comment promises an exact event type check that no longer runs (LOW)

- **Location:** `src/server/atem-switcher.ts:28-33` and `test/atem-switcher.test.ts:110`
- **Attribution:** Introduced. `git show bb7a7b2f:test/atem-switcher.test.ts` lines 117-123 pinned all five tuples. `git log -S'expectTypeOf<AtemEvents' bb7a7b2f..HEAD -- test` identifies `42611696` (setlist-controller#408 Drop the ATEM tests another test already holds, and share the set-up of the rest).
- **Real-world trigger:** An upgrade extends an event with optional context. Capped at LOW because this compatible addition has no demonstrated runtime impact. Revisit if an actual upgrade changes how a listener interprets its arguments.

**Evidence**

The listener uses `...args: AtemEvents[T]`, and the stub imports the same map. The branch says an event the library retypes is a type error in the wrapper.

**Failure mode**

I extended the library's error tuple from `[string]` to `[string, context?: string]` in the compiler's input only. The project produced zero diagnostics. The base test produced TS2344 at line 120.

**Recommended fix**

Restore the five event tuple assertions from the base as one type test and describe the division of responsibility accurately in the wrapper comment.

**Remediation brief**

- **Design intent:** The wrapper checks use of the installed types. A separate fixed expectation catches a change to the event contract even if the compiler accepts the listener.
- **Full surface:** Restore the `expectTypeOf` import at `test/atem-switcher.test.ts:6`, add the event test in the client suite at line 130, and adjust `src/server/atem-switcher.ts:28-30`. The listeners are at lines 84, 87, 92, 97 and 112.
- **Must preserve:** Keep the typed stub, shared setup and error-spy cleanup. Run the normal type check against the installed dependency after the injected change has been rejected.
- **Do not touch:** Installed packages or socket recovery. A10 caught a lost-process regression.
- **Proof:** `node docs/reviews/setlist-controller-408/repro/review-3-types.mjs` (zero diagnostics, base one TS2344).

## Reviewed and Dismissed

- cleared: A5, `e2e/messages.spec.ts:63-84` sends the same text to all again after dismissal and reload, then requires the banner. The 59 unit and hub tests passed ID reuse, but `src/server/hub.ts:263-267` skips delivery on equal IDs and `web/src/App.tsx:181` hides dismissed IDs. The browser spec covers the mistake by inspection. It was not run here.
- held: A6, the ATEM row test for unknown time failed when the first disk supplied a duration unconditionally.
- held: A7, the refused-name and recording-log tests both caught a month one too early.
- held: A8, a cut to input 4 with a pending own report still has to pause the target.
- held: A9, the native loader test observed the unclosed switcher.
- held: A10, repeated process failures, fresh connection and both close paths caught reuse of a lost process.
- held: A11, the pause and count-in suites caught the lost fade opt-out.
- held: A12, the Next test required both alternating messages to advance the song.
- not run: Additional mutations of the other connection, device, hub, flag, setup, manifest, matcher, transport, launcher, install, secret and CLI cuts reached the 12-attack limit. Their ordinary tests ran. No live hardware or browser run was used.

## Verdict

0 CRITICAL, 0 HIGH, 2 MEDIUM and 2 LOW. Findings 1 and 2 block the merge under #408. Findings 3 and 4 are follow-ups.

## Remediation: 2026-12-28

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `5786af48` | the command of the brief fails on the restored test with the edit, and `test/atem.test.ts` passes without it | 0 | fixed |
| 2 (MEDIUM) | `2d7b07e4` | the command of the brief fails on the changed test with the edit, and `test/scrub-pco-fixtures.test.ts` passes without it | 0 | fixed |
| 3 (LOW) | `39744457` | eight edits of the close's time limit in `test/harness.ts` each fail the restored test | 0 new, 2 restored with their test | fixed with the sweep |
| 4 (LOW) | not fixed | | | deferred |

### Sweep of the other cuts

This pass stopped after 12 attacks and left the other cuts to their ordinary tests. So each product line the removed
tests run was edited in small ways, 14,074 edits in all: 11,174 in memory and 4,338 on disk for the tests that start a
child process, some in both. The removed tests caught 5,997. The whole default suite of this branch caught all of those but 14, which make
four gaps. `39744457` closes them:

- Previous on the pedal in the first section of the set (`src/server/playback-controller.ts:559`).
- A section of an unknown target kind in `pnpm check:config` (`src/server/connections-config.ts:127`).
- A clean log that `pnpm lateness` says has 0 malformed lines (`src/lateness/summary.ts:154`).
- A rig close that times out, which is finding 3.

The sweep cannot reach checks of types, so it says nothing on finding 4.

## Approach decisions

- A removed test that alone holds a rule comes back as it was, or its one assertion joins a test that stays.
