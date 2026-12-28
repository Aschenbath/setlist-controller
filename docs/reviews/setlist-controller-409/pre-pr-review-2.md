# Pre-PR review: setlist-controller#409 Cut repeated tests of the pages

**Branch:** `setlist-controller-409-page-tests` vs `origin/main` (merge-base `c53661cd5b1bf031cf8d23a92906afb859275d49`, Merge pull request #422 from nick-vogel/setlist-controller-407-page-cuts)

**Reviewed at:** HEAD `5141c2de29006fca7e8a348fdd18d92bc6f457c0` (setlist-controller#409 Hold five rules that only removed tests held). Clean at start, no untracked files. The branch changes 26 files, +473 / -1036.

**Delta under review:** Four fixes after `b02622c5` (setlist-controller#409 pre-PR review 1), four test files, +20 / -3. The commit list matches the closure table. The separate sweep at HEAD ran in the suites but falls outside this recheck.

**Reviewed against:** #409 and [pre-PR review 1](pre-pr-review-1.md), including its remediation and approach decisions. The supplied copy differs only in the punctuation of five severity headings.

**Date:** 2026-12-28

**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## Prior-review closure

Four MEDIUM findings fixed, none partial, one LOW deferred. No finding closed through documentation alone. Each subject below starts with `setlist-controller#409 pre-PR review 1`.

| Finding | Commit and subject after the prefix | Result |
| --- | --- | --- |
| 1 | `4a920f63` finding 1: a missing chart key can change the displayed chords | Fixed. A stems key alone leaves the original chord names intact. |
| 2 | `4b5e753f` finding 2: the parser can collapse the spacing of a plain chart line | Fixed. One text chunk keeps the double spaces and has no chord. |
| 3 | `77b30bf1` finding 3: Pad ticks can follow the wrong song's meter | Fixed. The mixed set checks beats and offsets for both Pad and Pad Out and keeps the meter assertion. |
| 4 | `417c2243` finding 4: Stop can fire early when the fill time changes with it | Fixed. The timer uses the production duration. Independent advances check cancellation at 999 ms and exactly one completion by 1,000 ms and after release. |
| 5 | Deferred | All three comments remain. |

## What was verified and how

I ran the four proof commands in [review 1](pre-pr-review-1.md) with [the saved probe](repro/coverage.mjs). For each command I first set `OLD` to the corresponding fix's parent, then ran it at HEAD. Each injected mistake passed on its parent and failed exactly one assertion at HEAD.

| Check | Method | Result |
| --- | --- | --- |
| Missing key | `PROBE=chartKey`, chart and set-builder chart tests | Parent 181 passed. At HEAD the missing-key row caught C instead of G at `test/chart-transpose.test.ts:152`. |
| Plain text | `PROBE=spacing`, same files | Parent 182 passed. At HEAD `test/chart.test.ts:87` caught single spaces between the four chord names. |
| Pad ticks | `PROBE=ticks`, timeline and bar grid | Parent 21 passed. At HEAD `test/timeline.test.ts:79` caught the second tick at beat 28 and 96 pixels instead of beat 27 and 72 pixels. |
| Stop | `PROBE=hold`, hold and safe mode | Parent 29 passed. At HEAD `test/hold-to-stop.test.ts:25` caught a completion before release when the timer and fill both changed to 800 ms. |
| Ordinary behavior | Loaded each of the four test files from its fix's parent using `git show` in a temporary directory, then ran the same files at HEAD without the probes | All 87 parent cases and all 91 HEAD cases passed. No production file changed. |
| Default suite | `pnpm test` twice at the same HEAD | First run 4,068 passed, 5 failed, 7 skipped. Second run 4,072 passed, 1 failed, 7 skipped. The failures differed. See below. |
| Affected suites | `pnpm exec vitest run --maxWorkers=1 test/cue-clip-names.test.ts test/eos.test.ts test/server-scripts.test.ts test/set-builder-plan-order.test.ts` | All 345 passed. The Eos case also passed alone. |
| Extra suites | `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts` | 34, 321 and 94 passed respectively. |
| Static checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` | All passed. |
| Whitespace | `git diff --check b02622c5 417c2243` and `git diff --check c53661cd` | The four fixes passed. The branch-wide check flags only Markdown hard breaks in the first review at lines 3 to 6. |
| Limits | Recheck of test-only fixes | No browser run or full base checkout. No independent repeat of the separate sweep. |

**Overall:** The four restored checks catch the mistakes they were meant to catch. No regression was established in the fixes. The full-suite requirement in #409 remains open.

## Approach decisions

- Keep the independent chart expectations and the existing mixed-meter fixture.
- The remediation kept the separate fill transition check. The timer tests now establish the one-second rule independently. The unchanged stylesheet assertion cannot hide the early Stop in the saved probe.

## Confirmed Issues

### 5. Comment hygiene (LOW)

Introduced on this branch and deferred from review 1. The fixes leave these lines untouched. The base lacks the helper file and both page comments. A history search by each comment locates the first in `61ac8325` (setlist-controller#409 Share the chart tests' chord helpers and cut their repeated keys) and the others in `71dfd6c3` (setlist-controller#409 Cut the repeated page tests and share their helpers).

Remove the three restatements together under comments-must-be-load-bearing.

- `test/chart-text.ts:3` “What the chart tests read and type.”
- `test/pages.test.ts:472` “The setup screen's warnings about the set, one a line.”
- `test/pages.test.ts:679` “A target that is online, with every song and section matched.”

## Needs Further Investigation

### A. The default suite failed on different cases in two runs

On the first run the Eos reconnect check still saw offline after two seconds at `test/eos.test.ts:188`. The startup cases at `test/server-scripts.test.ts:63,69` and plan cases at `test/set-builder-plan-order.test.ts:66,90` hit five-second timeouts. All five passed on the second run. That run saw an empty list instead of a lost clip-name request at `test/cue-clip-names.test.ts:304`.

All four files are unchanged from the merge base. Each case passed in the other full run and in the single-worker rerun. The cause remains unproved. A clean full run is required before delivery. If a failure repeats, compare that case under the same conditions on the base before attributing it to this branch.

## Reviewed and Dismissed

- Changing both the fill and the timer together no longer masks an early Stop. The timer assertion alone failed under that probe.
- The Pad test still checks its meter, the Verse and Intro ticks and the gap. The new tick expectations add coverage without weakening those checks.

## Test quality

The fixes restored two table cases and strengthened three existing tests. All four probes failed on real output at HEAD. The production behavior is unchanged, so the unmodified parent runs passing is expected.

## Before opening the PR

- **CI readiness:** Obtain a green full suite. All extra suites and static checks passed.
- **Commit hygiene:** This recheck adds only this report. No source, test or history edits.
- **Likely reviewer ask:** The parent and HEAD results above show which mistake each restored check catches.

## Verdict

**Not ready to open the PR until the full suite passes.** The recheck has zero CRITICAL, HIGH or MEDIUM findings and no regression attributable to a fix. The one deferred LOW can follow separately.

## Implementer's note: 2026-12-28

The clean full run that point A asks for exists at the reviewed HEAD, `5141c2de`. Before the push, both halves of
`pnpm test` passed on that tree (4073 passed, 7 skipped), and the CI run of that commit is green. The two runs of this
review were on a Mac with 14 cores whose load average read 97 to 145 just after the review. That load is a likely
reason for the timeouts, not a measured one.
