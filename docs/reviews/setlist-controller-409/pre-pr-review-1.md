# Pre-PR review: setlist-controller#409 Cut repeated tests of the pages

**Branch:** `setlist-controller-409-page-tests` vs `origin/main` (merge-base `c53661cd5b1bf031cf8d23a92906afb859275d49`, Merge pull request #422 from nick-vogel/setlist-controller-407-page-cuts)  
**Reviewed at:** HEAD `14ea270a070e25548f20ed7eef977da120c3896c` (setlist-controller#409 Hold the empty Cannot match list in the test that stays), 0 uncommitted files, 0 untracked files at start, 24 files total, +217 / -1054  
**Reviewed against:** #409, parent #401, AGENTS.md, testing, public-repository, tests-can-go-red, tests-state-a-rule, whole-surface-of-a-change and comments-must-be-load-bearing. Fresh review, no prior review or separate plan for #409.  
**Date:** 2026-12-28  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Checked origin, instructions, local refs, status and all eleven commits | Only tests and helpers changed. Current origin/main at `f463495f` (Merge pull request #423 from nick-vogel/setlist-controller-408-connection-tests) leaves all 24 paths and the production paths below unchanged since the merge base. Git cannot establish when the author checked each cut. |
| Default suite | `pnpm test` | 156 files passed, 4,066 tests passed, 7 skipped |
| Extra suites | `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts` | 34, 321 and 94 passed respectively |
| Static and repository checks | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `git diff --check c53661cd` | All passed |
| Test audit | Read the 21 modified test files' diffs and three helper diffs. Compared selected original tests from `git show` with the branch against the same in-memory mistakes. | Four lost checks below. The producer panel and numbered headings still have coverage. |
| Other evidence | Read the relevant browser specs and fixtures. Checked the server, set builder and page call sites. | Browser tests were not run. No production files changed. No separate base checkout was made under the Codex review rules. The probes sample the cuts, they do not prove equivalence for every deletion. |

**Overall:** Not ready. The ordinary suites pass, but four changes to behavior that the original tests rejected now pass the affected tests. Each is a gap in regression coverage under #409. None is a claim that the shipped application currently behaves incorrectly.

## Approach decisions

- Use the existing parameter tables, mixed-meter fixture and fake timers. Keep expectations independent of the production values. No runtime change or additional browser rig is needed.
- The commands below run from the repo root with [the saved probe](repro/coverage.mjs). Each currently exits 0 with the mistake present. Prefix it with `OLD=c53661cd` to load the original test files and see the one failing assertion. After remediation the same command without the prefix must fail on the restored check, and the ordinary suite must pass. An import or setup failure does not count.

## Confirmed Issues

### 1. A missing chart key can silently change the displayed chords (MEDIUM)

- **Location:** `test/chart-transpose.test.ts:142-149`
- **Attribution:** Introduced. `git show c53661cd:test/chart-transpose.test.ts` line 201 supplied a stems key alone. `git log -S'for a missing chart key' c53661cd..HEAD` identifies `61ac8325` (setlist-controller#409 Share the chart tests' chord helpers and cut their repeated keys).
- **Real-world trigger:** An arrangement supplies chart text without a chart key. The song folder supplies a stems key. A player opens the chart in letters with no capo.

**Evidence**

The retained table passes `keys: undefined`, an explicit invalid chart key or an absent stems key. None distinguishes `move(keys.chartKey, keys.stemsKey)` from assuming C when just the chart key is absent.

**Failure mode**

With that default, all 181 selected tests passed. The base failed only the missing-key row, with the first chord changed from G to C. The charts check reports a missing key separately from the rendering path.

**Recommended fix**

Return the row `{ what: 'for a missing chart key', keys: { stemsKey: 'F' } }` to the as-typed table.

**Remediation brief**

- **Design intent:** The plan reader and manifest writer keep chart text even without its key. The ordinary letter display needs two valid keys to move a chord. The capo and number paths have their own defaults.
- **Full surface:** Edit only `test/chart-transpose.test.ts:142-149`. Trace `src/set-builder/plan-reader.ts:261-270`, `src/set-builder/set-manifest.ts:26`, `src/shared/set-manifest.ts:93-99`, `web/src/ChartView.tsx:194-202`, `src/shared/chart.ts:90-106` and `src/shared/transpose.ts:99-102`.
- **Must preserve:** The table's literal expected spellings, including slash bass, the invalid-key cases and the independent fallbacks in the capo and number suites.
- **Do not touch:** The production defaults or shared chord reader. See the helper check below.
- **Proof:** `PROBE=chartKey pnpm exec vitest run --config docs/reviews/setlist-controller-409/repro/coverage.mjs --root . test/chart*.test.ts test/set-builder-charts.test.ts`

### 2. The parser can collapse spacing in a plain chart line (MEDIUM)

- **Location:** `test/chart.test.ts:30-44`
- **Attribution:** Introduced. `git show c53661cd:test/chart.test.ts` lines 56-58 held a plain line with repeated spaces. `git log -S'line of chords with no brackets' c53661cd..HEAD` identifies `4a5178d0` (setlist-controller#409 Cut the repeated chart heading, block and strip tests).
- **Real-world trigger:** A chart author spaces the chord names across an Intro without brackets. The plan warns about missing brackets but accepts the text.

**Evidence**

The parser stores `text: line.slice(0, first)` in the unchorded chunk. The surviving bracket-only case puts spaces in the chunks following brackets, a separate expression.

**Failure mode**

Collapsing repeated spaces in the first chunk passed all 181 selected tests. The original test alone failed when two spaces between each pair became one. The page preserves those spaces.

**Recommended fix**

Restore the plain-line case next to the bracket-only case. Assert a single chunk with a null chord and the exact interior spaces using the existing `words` helper.

**Remediation brief**

- **Design intent:** Unbracketed text stays text even if it looks like chords. Whitespace inside it reaches the chart as written. Trimming the end of a line is a separate rule.
- **Full surface:** Edit `test/chart.test.ts:35-40` only. See `src/set-builder/plan-warnings.ts:50-57`, `src/shared/chart.ts:56,115-118`, `web/src/ChartView.tsx:217-220` and `web/src/styles.css:645-646`.
- **Must preserve:** Bracket-only lines, plain text before a chord, and the unclosed-bracket case. Use an independent string literal for the expected text.
- **Do not touch:** Heading recognition or matching. The listing still checks numbered headings below.
- **Proof:** `PROBE=spacing pnpm exec vitest run --config docs/reviews/setlist-controller-409/repro/coverage.mjs --root . test/chart*.test.ts test/set-builder-charts.test.ts`

### 3. Pad ticks can follow the wrong song's meter (MEDIUM)

- **Location:** `test/timeline.test.ts:51-78`
- **Attribution:** Introduced. `git show c53661cd:test/timeline.test.ts` lines 184-191 checked the ticks. `git log -S'expect(pad.width)' c53661cd..HEAD` identifies `0e4608b0` (setlist-controller#409 Start the page tests from one shared snapshot).
- **Real-world trigger:** The leader opens Timeline on a Pad leading from a four-beat song to a three-beat song.

**Evidence**

The retained assertion reads `expect(layout.sections.find((s) => s.name === 'Pad')!.beatsPerBar).toBe(3)`. Tick positions are checked for Verse and Intro only.

**Failure mode**

I generated the correct number of ticks, spacing them by the outgoing song's beats per bar. All 21 timeline and bar-grid tests passed. The original test alone saw beats 16, 20 and 24 instead of 16, 19 and 22. The shared grid still returned the right answer. Timeline builds its own tick objects and uses their offsets to position the marks.

**Recommended fix**

Use the existing mixed set. Keep the Pad meter check and assert the Pad's tick beats and offsets as `[[24, 0], [27, 72]]`. Check Pad Out as `[[66, 0], [69, 72]]` in the same test.

**Remediation brief**

- **Design intent:** A Pad takes the next song's meter when one follows. The final Pad Out keeps its own. Each drawn tick must correspond to the correct grid beat, one bar apart.
- **Full surface:** Edit `test/timeline.test.ts:64-77` using the fixture at lines 13-39. The grid at `test/bar-grid.test.ts:39-49` feeds `web/src/timeline-model.ts:220-222,246-273`. The page consumes offsets at `web/src/TimelineView.tsx:560-566`.
- **Must preserve:** Verse and Intro positions, the mixed set's gap, and the separate gap without a Pad at `test/timeline.test.ts:140`.
- **Do not touch:** The grid, ruler, seek or gap logic. See the gap check below.
- **Proof:** `PROBE=ticks pnpm exec vitest run --config docs/reviews/setlist-controller-409/repro/coverage.mjs --root . test/timeline.test.ts test/bar-grid.test.ts`

### 4. Stop can fire early if the fill duration changes with it (MEDIUM)

- **Location:** `test/hold-to-stop.test.ts:16-37,216-218`
- **Attribution:** Introduced. `git show c53661cd:test/hold-to-stop.test.ts` lines 16-18 independently checked the one-second setting. `git log -S'holds for one second' c53661cd..HEAD -- test/hold-to-stop.test.ts` identifies `d51f38e8` (setlist-controller#409 Cut the repeated hold and release guard tests).
- **Real-world trigger:** A maintainer adjusts the timer and follows the stylesheet's instruction to keep them synchronized. A leader releasing Stop after 900 ms could stop a playing song.

**Evidence**

Both boundary tests pass `createHold(1000, onComplete)`. The modified fill test compares the transition to `STOP_HOLD_MS` and now has only that stylesheet assertion, contrary to testing rule 2.

**Failure mode**

I set the production interval to 800 ms and supplied the corresponding 800 ms transition to the CSS reader in memory. All 29 selected tests passed. Only the original one-second check failed. The browser Stop test releases at 300 ms and holds through 1,200 ms, which straddle both intervals.

**Recommended fix**

Use `STOP_HOLD_MS` as the input in both boundary tests while keeping the independent 999 and 1,000 ms advances. Check completion before releasing at 1,000 ms and keep the later once-only check. Retire the transition-string assertion as a timing oracle.

**Remediation brief**

- **Design intent:** Releasing before one second cancels. At one second exactly one action fires. A matching animation duration alone cannot establish that interval.
- **Full surface:** Change `test/hold-to-stop.test.ts:16-37,216-218` only. `web/src/hold.ts:6,20-34,150` supplies the timer to `web/src/StopButton.tsx:8`, `web/src/TimelinePauseButton.tsx:31` and `web/src/ConnectionsPanel.tsx:348`. The matching transition is at `web/src/styles.css:1000-1005`.
- **Must preserve:** Early release, no delayed callback after cancellation, one completion after a full hold, repeat-press coverage and the existing browser interactions in `e2e/stop.spec.ts:14-86`. The exact transition string is intentionally outside the testing rule. Keep the separate markup and pointer checks.
- **Do not touch:** The shared runtime or the release guard. See the guard check below.
- **Proof:** `PROBE=hold pnpm exec vitest run --config docs/reviews/setlist-controller-409/repro/coverage.mjs --root . test/hold-to-stop.test.ts test/safe-mode.test.ts`

### 5. Comment hygiene (LOW)

Introduced under comments-must-be-load-bearing. The first line is new in `61ac8325` (subject in finding 1). The other two are absent from the base and added by `71dfd6c3` (setlist-controller#409 Cut the repeated page tests and share their helpers). Remove together.

- `test/chart-text.ts:3` “What the chart tests read and type.” Remove the banner.
- `test/pages.test.ts:472` “The setup screen's warnings about the set, one a line.” Remove the restatement of `warningLines`.
- `test/pages.test.ts:679` “A target that is online, with every song and section matched.” Remove the restatement of the fixture.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Removing the producer panel before a set arrives still fails `test/pages.test.ts:1677`. The playlist picker must exist and be disabled.
- Dropping the numbers from parsed headings still fails `test/set-builder-charts.test.ts:225` with three unexpected missing-heading warnings. The first scratch run lacked the fixture setup and produced missing-directory errors. I discarded that result and reran the listing assertion with the project's global setup.
- The retained refresh test at `test/setup-screen.test.ts:248-259` checks the same successful POST, viewer update and single read after checking the rejected GET.
- The chart helper reads actual parser output. The fixture factories construct inputs only. The socket helper still distinguishes waiting, open and first delivery and closes before timer restoration.
- The separate no-Pad gap case remains. The release guard still checks a trailing click and a fresh press. Neither depends on the lost assertions above.
- No test reads a margin side through the CSS helper. Removing shorthand expansion did not affect any remaining assertion.

## Test quality

No new standalone tests. Two cases for Pad and Pad Out moved to the heading table. These exercise a live rejection rule. The empty unmatched-list check accompanies positive problem output. No new removal-only test, self-derived expectation, mocked unit or generated output snapshot was found. The production code under test is the same as at the base, so green there is expected. The probes above distinguish coverage.

## Before opening the PR

- **CI readiness:** All listed ordinary checks passed. Repeat after restoring the four guards.
- **Commit hygiene:** Keep the review and its repro together. No changes to production, tests or branch history were made during review.
- **Likely reviewer ask:** Show each restored assertion catching the corresponding mistake while the unmodified suite stays green.

## Verdict

**Not ready.** Four MEDIUM findings block the PR under #409. The LOW comment cleanup can follow. Zero CRITICAL or HIGH findings.

## Remediation: 2026-12-28

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `4a920f63` | the command of the brief fails on the restored row alone, and passes without the edit | 0 | fixed |
| 2 (MEDIUM) | `4b5e753f` | the command of the brief fails on the restored case alone, and passes without the edit | 0 | fixed |
| 3 (MEDIUM) | `77b30bf1` | the command of the brief fails on the mixed-meter test alone, and passes without the edit | 0 | fixed |
| 4 (MEDIUM) | `417c2243` | the command of the brief fails on the early release alone, and passes without the edit | 0 | fixed |
| 5 (LOW) | not fixed | | | deferred |

`pnpm test` has 4068 tests passed and 7 skipped, and `pnpm test:contract` 34 passed. Lint and the type check pass.

### Sweep of the other cuts

The review sampled the cuts, so each product line the removed tests run was then edited in small ways: 16,705 edits, one
of them by hand. The removed tests caught 4,893. The whole default suite of this branch caught all of those but seven.
One changes only the wording of the Auto-Lock tip, which `.claude/rules/testing.md` keeps out of the tests. The other six
make five gaps, closed in the commit "Hold five rules that only removed tests held":

- The chords of a song in Eb with a capo take the wrong letter (`src/shared/transpose.ts:120` and `:124`).
- The home chord of a song in E reads #7 in numbers (`src/shared/transpose.ts:195`).
- A borrowed chord moved from Ab to Bb takes the wrong name (`src/shared/transpose.ts:140`).
- Borrowed chords moved from Db to C take the wrong names (the same line).
- The Capo picker can list its choices in any order (`web/src/device-settings.ts:166`).

The sweep ran no browser spec and no stylesheet edit. For 777 of the caught edits this branch was red through a timeout
alone, twice each, so a few of those could be the load of the machine and not the edit.

## Approach decisions

- Finding 4: the assertion that the fill's transition takes `STOP_HOLD_MS` stays, although the brief retires it. It was there
  before this branch, it alone holds the stylesheet and the timer to the same time, and the epic removes a test only where
  another holds its rule. The hold time itself is now held by the two tests of the timer, which no stylesheet edit can satisfy.
