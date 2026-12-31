# Pre-PR review: setlist-controller#410 Set builder test coverage recheck (adversarial)

**Branch:** `setlist-controller-410-set-builder-tests` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `0a9a362b9f6c2e6c59614425f12e165b131d25c0` (setlist-controller#410 pre-PR review 2 closure), clean at start, 40 files total, +1546 / -3767
**Delta under review:** The five fixes listed below since `faec00c7` (setlist-controller#410 pre-PR review 2), five test files, +36 / -0
**Reviewed against:** #410, #401 and the supplied `410-pre-pr-review-2.md`. Its findings and closure table match `docs/reviews/setlist-controller-410/pre-pr-review-2.md`.
**Date:** 2026-12-30
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## Prior-review closure

All five findings are fully fixed. None are partially fixed or untouched. The five commit subjects matching `pre-PR review 2 finding` agree with the closure table.

| Finding | Fix commit and subject | Verdict |
| --- | --- | --- |
| 1 (MEDIUM) | `76632238` setlist-controller#410 pre-PR review 2 finding 1: Watch a new stems key reach the server when no song changes | Fixed |
| 2 (MEDIUM) | `855fda3f` setlist-controller#410 pre-PR review 2 finding 2: Time the second gap of a set of three songs | Fixed |
| 3 (MEDIUM) | `0b7c63a5` setlist-controller#410 pre-PR review 2 finding 3: Stop on a --replace that names no set folder | Fixed |
| 4 (MEDIUM) | `adb43fd6` setlist-controller#410 pre-PR review 2 finding 4: Name the hang a copied cue loses in the summary | Fixed |
| 5 (LOW) | `d76d95ab` setlist-controller#410 pre-PR review 2 finding 5: Read a flag of the skill whole | Fixed |

The later `cab3b277` (setlist-controller#410 Put back five inputs only a cut case gave) ran in the HEAD suites. It falls outside the five fixes under review.

## What was verified and how

I ran each affected file from its fix's parent in a temporary copy, first unchanged and then with the corresponding fault from `repro/coverage.sh`. Each parent passed both times. On HEAD I ran each proof from the repository root and checked the failing assertion. Each fault failed exactly one test.

| Check | Method | Result |
| --- | --- | --- |
| Scope | Checked origin, project instructions, issue, commit history and all five diffs | Only tests changed in the five fixes |
| 1. Key alone | `bash docs/reviews/setlist-controller-410/repro/coverage.sh key` | Held. All 49 parent manifest tests passed with the fault. HEAD timed out waiting for revision 4 after only the stems key changed. |
| 2. Second gap | `bash docs/reviews/setlist-controller-410/repro/coverage.sh gap` | Held. All 6 parent duration tests passed with the fault. HEAD rejected 12 beats in place of 16 for the second gap. |
| 3. Missing folder | `bash docs/reviews/setlist-controller-410/repro/coverage.sh replace` | Held. All 78 parent command tests passed with the fault. HEAD rejected exit 1 for a trailing `--replace` because it requires 2. |
| 4. Hang alone | `bash docs/reviews/setlist-controller-410/repro/coverage.sh hang` | Held. All 27 parent chain tests passed with the fault. HEAD detected the missing line about the hang removed from the copy. |
| 5. Whole flags | `bash docs/reviews/setlist-controller-410/repro/coverage.sh flag` | Held. All 164 parent skill tests in the file passed with the fault. HEAD caught the missing `--light` in the list of invalid flags. |
| Regression check | `pnpm exec vitest run test/set-manifest.test.ts test/set-builder-durations.test.ts test/set-builder-command.test.ts test/set-builder-lights-chain.test.ts test/build-set-skill-quotes.test.ts --maxWorkers=2` | All 332 passed on unmodified HEAD. The five parent files passed all 324 existing tests. |
| Static checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:private` | All passed |
| Extra suites | `pnpm test:skill`, `pnpm test:contract`, `pnpm test:scripts` | 305, 29 and 88 passed respectively |
| Default suite | `pnpm test` | 3,577 passed, 6 skipped across 155 files |

**Overall:** The five fixes restore coverage for all five failures reported in review 2. The affected tests passed on both sides without the faults, and no fix introduced a proven regression.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: 1. The watcher delivered revision 4 and the chart route returned the new stems key when only that key changed.
- held: 2. The three-song build had gaps of 12 and 16 beats followed by a null gap. Timing matched the independent measurement of the built set.
- held: 3. A bare `--replace` returned 2 with usage on stderr, empty stdout and an unchanged workspace.
- held: 4. The first run reported the removed hang. A second run left cues and levels unchanged and did not repeat the report.
- held: 5. The check accepted `--lights` and rejected both `--light` and `--lights-only`.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. No merge blocker remains from review 2.
