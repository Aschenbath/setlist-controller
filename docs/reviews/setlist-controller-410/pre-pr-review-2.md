# Pre-PR review: setlist-controller#410 Cut repeated set builder tests (adversarial)

**Branch:** `setlist-controller-410-set-builder-tests` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `6b9a5a4634765e9e97bca8485734dc6c7ea7e2b9` (setlist-controller#410 pre-PR review 1), clean at start, 37 files total, +1288 / -3793. The 36 test files account for +866 / -3793. The other file is the prior review, excluded from the pass.
**Reviewed against:** #410, parent #401, AGENTS.md, testing, public-repository, tests-state-a-rule and tests-can-go-red
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Checkout and base | Checked origin, project instructions, review-source, ancestry, diff and status | Correct repo and ticket. The merge base equals local origin/main. No product changes. |
| Static checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:private` | All passed |
| Default suite | `pnpm test` on unchanged HEAD | 3,570 passed, 6 skipped |
| Other suites | `pnpm test:skill`, `pnpm test:contract`, `pnpm test:scripts` | 304, 29 and 88 passed respectively |
| A1. Key-only edit | Ignore the stems key when comparing successive manifests | Broke. Both key edits lost revision 2 on main. HEAD passed. |
| A2. Three-song timing | Reuse the first gap for every non-final song | Broke. Main expected 16 beats and got 12. HEAD passed. |
| A3. Missing argument | Return 1 for a missing option value while keeping 2 for an unknown option | Broke. Only main caught the trailing `--replace`. |
| A4. Hang alone | Report removed times only if a follow was removed | Broke. Main caught the missing line for the hang. HEAD passed. |
| A5. Flag boundaries | Match a flag as a substring of the usage text | Broke. Only main rejected the prefix. |
| A6. Truncated pad | Trust the WAV header over the available bytes | Held. The short file got past the required stop. The retained test failed. |
| A7. Explicit pad key | Ignore the supplied key in the plan listing | Held. The listing gave G instead of A. |
| A8. Repeat at two places | Let a later loop replace the first count | Held. Three passes instead of two failed the path check. |
| A9. Cue numbers | Remove thousandths from the copy search | Held. The moved unit test required 22.995. |
| A10. Minor key | Compare plan and folder keys by root alone | Held. The E folder was wrongly picked for Em and the new table caught it. |
| A11. Bad lights config | Accept saturation up to 255 | Held. The row with 120 failed. |
| A12. Mixer volumes | Skip restoring each track's manual volume | Held. The retained edit test caught the change on swap. |
| Wider check of A1 through A5 together | Ran the five mutations in a temporary HEAD archive with `pnpm test --exclude test/conflict-markers.test.ts` and `pnpm test:skill` | 3,569 passed, 6 skipped in the default run. All 304 skill tests passed. The marker check needs Git metadata and ran on the clean checkout. |

**Overall:** Five cuts lose coverage required by #410. Each mutation made a removed assertion fail on the current base while the retained tests stayed green. The product still passes its tests unchanged. The 12 probes sample the cuts and cannot establish when the author checked each one.

## Confirmed Issues

The commands below run from the repository root. Each uses a temporary archive of HEAD with the working test folder, including local test edits. Append `base` to run against the pinned main tree instead. Exit 1 means the mutation escaped, 0 means the runner reported a failure matching the repro checks, and an inconclusive run needs inspection. Check the failing assertion in the output and run the original suite without the mutation before accepting a fix.

### 1. A key-only edit can leave the band on the old charts without a test failing (MEDIUM)

- **Location:** `test/set-builder-edit-key.test.ts:451`, after the retained edit cases. The removed block was at base lines 476 to 514.
- **Attribution:** Introduced. The base has both revision checks at lines 497 and 505. Searching the range for `a pitch shift bumps chartRevision` identifies `be97b4d5` (setlist-controller#410 cut the repeated build, pad and stop-rule tests).
- **Real-world trigger:** The operator changes a song's key while the band has the chart view open. The song list and chart text stay the same.

**Evidence** The retained checks at `test/set-builder-edit-key.test.ts:175,203` read the new key from disk. The watcher test at `test/set-builder-edit-failures.test.ts:323,336` changes the song list both times.

**Failure mode** Comparing the parsed songs without their stems keys left the server on revision 1. Both base cases timed out waiting for revision 2, for a pitch shift and a native folder. The file assertions still passed.

**Recommended fix** Extend the existing watch test after its second replacement. Rewrite the same song with only its stems key changed, deliver the file event, wait for revision 4 and assert the new key and revision from the charts route.

**Remediation brief**

- **Design intent:** The build writes the key. The server must notice that change alone and tell open viewers to fetch the updated chart.
- **Full surface:** Change `test/set-manifest.test.ts:281-300` using its existing file, viewer and charts helper. The comparison at `src/server/set-manifest.ts:54` feeds `src/server/server.ts:156,366` and `web/src/App.tsx:163`.
- **Must preserve:** The two existing rename notifications and their chart text checks, the missed-watch case at line 268, and both file-level key checks.
- **Do not touch:** Production comparison or mixer handling. A12 still catches lost track volumes.
- **Proof:** `bash docs/reviews/setlist-controller-410/repro/coverage.sh key`

### 2. No retained timing test measures a second gap (MEDIUM)

- **Location:** `test/set-builder-durations.test.ts:101-112`
- **Attribution:** Introduced. Base lines 119 to 125 measured two gaps. Searching for `times a whole set of three songs` finds `be97b4d5` (setlist-controller#410 cut the repeated build, pad and stop-rule tests).
- **Real-world trigger:** A service has three consecutive songs with different starting meters or tempos for songs two and three.

**Evidence** The remaining gap case builds `[GRACE, GREAT_ARE]`. It has one gap and a final null. The manifest checks at `test/set-builder-charts.test.ts:76,236` check that durations exist.

**Failure mode** Returning the first gap for each non-final song gave the second gap 12 beats instead of 16 on the base fixture. The server discards a gap whose beat count disagrees with the set.

**Recommended fix** Restore the distinct two-gap case with `[GOODNESS, TRUST, GRACE]` and import `TRUST` from the harness. Compare the full result with `measuredDurations` using `expectClose`. Assert the two gap lengths in order, 12 and 16 beats, and the final null.

**Remediation brief**

- **Design intent:** Each gap runs from that song's End to the next Count Off, at the next song's opening tempo and meter. Only the final song has no next gap.
- **Full surface:** Change only `test/set-builder-durations.test.ts`, adding the import at line 20 and the case after line 110. The index at `src/set-builder/set-durations.ts:26` serves both `src/set-builder/build-set.ts:224` and `src/set-builder/remake-cues.ts:76`. The consumer checks beats at `src/server/song-timings.ts:76`.
- **Must preserve:** The existing 12-beat, 10-second gap, two-song ramp, zero-length pad and overlap gaps, final null and independent envelope integration in this file.
- **Do not touch:** Production timing or WAV validation. A6 still catches a truncated pad.
- **Proof:** `bash docs/reviews/setlist-controller-410/repro/coverage.sh gap`

### 3. A missing replacement folder can return the wrong exit code (MEDIUM)

- **Location:** `test/set-builder-command.test.ts:305-370`
- **Attribution:** Introduced. Base lines 592 to 603 passed a bare flag last. Searching for `on a --replace with no set folder after it` finds `59b81c15` (setlist-controller#410 put the usage problems of a build in one table).
- **Real-world trigger:** An operator pastes a build command through `--replace` and leaves off its folder. A caller needs to distinguish a usage error from a failed build.

**Evidence** The retained duplicate and wrong-folder cases both supply values. The unknown flag at line 436 exercises a different parser error.

**Failure mode** Returning 2 only for unknown options made bare `--replace` exit 1. The base expected 2. All retained command cases passed.

**Recommended fix** Keep one missing-value case beside the duplicate replacement. Use `builtBefore`, snapshot the workspace, put the bare flag after all paths, and assert exit 2, empty stdout, a usage error naming the flag and an unchanged snapshot.

**Remediation brief**

- **Design intent:** Missing arguments stop in the parser before a build or replacement can start. The existing set must survive untouched.
- **Full surface:** Add the case at `test/set-builder-command.test.ts:370` using lines 39 and 315. The parser catch at `src/set-builder/main.ts:315-320` precedes the replacement checks at line 937.
- **Must preserve:** Duplicate and wrong-root refusals, the successful relative replacement and unknown-flag coverage.
- **Do not touch:** Parser behavior or plan listing. A7 covers a separate valid flag override.
- **Proof:** `bash docs/reviews/setlist-controller-410/repro/coverage.sh replace`

### 4. A copied cue can lose its hang without the summary saying so (MEDIUM)

- **Location:** `test/set-builder-lights-chain.test.ts:377-380`
- **Attribution:** Introduced. Base line 437 supplied a hang alone. Searching for `name: 'the hang', cue22: { hang: 2000 }, line:` finds `6a5aca6b` (setlist-controller#410 move the copy-number cases to the song cue unit tests).
- **Real-world trigger:** A fourth song needs a copy of the last song cue, which has a hang and no follow. README.md line 151 promises a report of the timing removed.

**Evidence** Both surviving summary rows supply a follow. The hang-only row at line 236 checks the console command and resulting state.

**Failure mode** Requiring a follow before reporting a removal suppressed the line about cue 1/24 losing the hang from 1/22. The base got six trailing lines instead of seven. The console still received the right command.

**Recommended fix** Put the hang-only input back into the two-run summary table. Check that the report identifies the hang, the copy and its source, then disappears on rerun.

**Remediation brief**

- **Design intent:** A copy must stop after its own song. The operator needs a record of which automatic advance the first run removed.
- **Full surface:** Add one row at `test/set-builder-lights-chain.test.ts:379`. The removed times at `src/set-builder/lights.ts:362-364` feed the summary at lines 441 to 448.
- **Must preserve:** The follow and combined rows, warning order, saved show path, unchanged second-run cues and levels, and no repeated copy or timing command.
- **Do not touch:** Copy numbering or the Eos fake. A9 verifies the decimal boundary in the unit suite.
- **Proof:** `bash docs/reviews/setlist-controller-410/repro/coverage.sh hang`

### 5. The skill flag check can accept a prefix as a complete option (LOW)

- **Location:** `test/build-set-skill-quotes.test.ts:327-338`
- **Attribution:** Introduced. Base lines 357 to 363 passed two invalid flags. Searching for `names a flag a text holds` finds `5db792fa` (setlist-controller#410 cut the skill tests the live checks already run).
- **Real-world trigger:** A future skill edit shortens `--lights` to `--light`. LOW cap because the current skill supplies valid flags. Reassess if an actual published example contains a rejected prefix.

**Evidence** The current skill check expects an empty list of unknown flags. Searching the usage string directly produces the same answer for every valid flag.

**Failure mode** The substring check returned only `--lights-only` and missed `--light`. Main required both. This is a structural check of valid command tokens.

**Recommended fix** Add one focused negative assertion against a short synthetic usage string containing `--lights`. Supply the valid flag, its prefix and its longer variant and require exactly the two invalid tokens.

**Remediation brief**

- **Design intent:** Only whole options count. The live skill supplies positive examples and the small invalid input exercises the rejection path.
- **Full surface:** Change only the flags block at `test/build-set-skill-quotes.test.ts:330-338`. Its sole live call is line 337. The README comparison at `test/readme.test.ts:31` uses its own extraction.
- **Must preserve:** Real skill and usage extraction, the nonempty guard, and the checks of worked examples. Keep fixed prose out of assertions.
- **Do not touch:** The published skill, CLI grammar or the plan listing exercised by A7.
- **Proof:** `bash docs/reviews/setlist-controller-410/repro/coverage.sh flag`

## Reviewed and Dismissed

- held: A6. Trusting the declared length failed the interrupted-copy check at `test/set-builder-pad.test.ts:644`.
- held: A7. Removing the explicit key return failed the plan listing at `test/set-builder-plan-list.test.ts:189`.
- held: A8. Removing the first-count guard failed the two-place order at `test/plan-order.test.ts:189`.
- held: A9. Limiting copies to two decimal places failed `test/song-cues.test.ts:88`.
- held: A10. Treating Em as E failed the folder selection row at `test/set-builder-plan-folders.test.ts:117`.
- held: A11. Relaxing the saturation ceiling failed `test/set-builder-lights-config.test.ts:99`.
- held: A12. Dropping mixer volume restoration failed `test/set-builder-edit.test.ts:329`.

## Verdict

0 CRITICAL, 0 HIGH, 4 MEDIUM, 1 LOW. Findings 1 through 4 block merge. Finding 5 is a follow-up. Run each proof against the changed tests, then rerun the unmodified suites.

## Remediation: 2026-12-30

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `76632238` | `coverage.sh key`: red with the fault, green without it | 0 | proved by execution |
| 2 (MEDIUM) | `855fda3f` | `coverage.sh gap`: red with the fault, green without it | 0 | proved by execution |
| 3 (MEDIUM) | `0b7c63a5` | `coverage.sh replace`: red with the fault, green without it | 0 | proved by execution |
| 4 (MEDIUM) | `adb43fd6` | `coverage.sh hang`: red with the fault, green without it | 0 | proved by execution |
| 5 (LOW) | `d76d95ab` | `coverage.sh flag`: red with the fault, green without it | 0 | proved by execution |

The findings share one pattern: a removed case was the only one that gave its input. So the removed cases were read again
for inputs of their own, and the set builder was broken in 187 small ways, each tied to one. The tests that stay caught
152. The other 35 ran on the tests of `main` at `fae452e1`, which caught 5. Those five inputs are back in `cab3b277`:
`--gap 0`, `--overlap 0`, `--overlap two`, two `--replace` flags beside `--list`, and a section played four times in a
row. The other 30 went unnoticed before this branch too, so they are not part of it.

`pnpm test` has 3577 tests passed and 6 skipped, and `pnpm test:skill` 305 passed. Lint and the type check pass.

## Approach decisions

- A cut case counts as covered only when a test that stays gives the same input, not when one runs the same line.
- A gap that `main` has too is left for its own ticket.
