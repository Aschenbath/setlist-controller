# Pre-PR review: setlist-controller#409 Repeated page tests (adversarial)

**Branch:** `setlist-controller-409-page-tests` vs `origin/main` (merge-base `c53661cd5b1bf031cf8d23a92906afb859275d49`, Merge pull request #422 from nick-vogel/setlist-controller-407-page-cuts)

**Reviewed at:** HEAD `0daab3a89f7422aa1f0ec50256bfa5c5eb7b005a` (setlist-controller#409 pre-PR review 2), clean working tree, 27 files, +569 / −1036

**Reviewed against:** [#409](https://github.com/nick-vogel/setlist-controller/issues/409), AGENTS.md, testing, public-repository, tests-can-go-red, tests-state-a-rule and whole-surface-of-a-change

**Date:** 2026-12-28

**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope | Compared the merge-base with HEAD and checked all 24 affected test paths against current `origin/main` at `c30b1add` (Merge pull request #430 from nick-vogel/overlap-from-a-section). | The 24 paths are unchanged on main since the base. The other three branch files are two review records and a repro. The comparison verifies the cuts against current main. Git cannot establish when the author ran checks. |
| Baseline | `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm build` (build in a temporary HEAD archive) | 156 test files passed, 4,073 tests passed and 7 skipped. Static checks and build passed. |
| Additional suites | `pnpm test:contract`, `pnpm test:skill`, `pnpm test:scripts`, `pnpm check:private` | Passed 34 contract, 321 skill and 94 script tests. The privacy check passed. |
| Cross-check | Repeated the three missed faults together in a temporary HEAD archive with `pnpm test --exclude test/conflict-markers.test.ts`. The omitted file needs a Git index and passed in the working tree. | All 155 files passed with the three faults present, 4,072 tests passed and 7 skipped. |
| 1. Capo with a different stems key | Return the typed chart unchanged when a valid capo and a key change coincide. | Broke. Only the old capo 1 case failed. All 20 current capo tests passed. |
| 2. Numbers with no stems key | Fall back to letters when the manifest explicitly has a null stems key. | Broke. The old chart-key fallback failed. All 15 current number tests passed. |
| 3. Two saved displays | Clear other parts' saved displays on each write. | Broke. The old second write lost the Keys display. All 55 current device settings tests passed. |
| 4. Numbered headings | Strip trailing digits when the parser stores a heading. | Held. Three retained set-builder chart tests reported unmatched verses. |
| 5. Repeated press | Allow a second timer during a hold. | Held. The surviving timer test saw two completions. |
| 6. Socket replacement | Accept a message from a retiring socket after a wake. | Held. Both versions observed an extra message. |
| 7. Disconnected controls | Allow Arm and Disarm to ignore connection loss. | Held. The paused row exposed both enabled buttons. |
| 8. Pad meter | Use the previous song's meter for a Pad leading into another meter. | Held. The mixed-meter test read four beats instead of three. |
| 9. Refresh | Call refresh twice on one setup POST. | Held. The retained method test saw three reads instead of two. |
| 10. Countdown | Omit the playing bar from the strip count. | Held. The strip and jump tests failed. |
| 11. Chart blocks | Count ordinary sections in four beats regardless of meter. | Held. A 6/8 verse showed six bars instead of eight. |
| 12. Picker order | Exchange Guitar and Bass in the offered parts. | Held. The rendered picker failed its label order check. |

**Overall:** The unmodified branch passed its checks. Three cuts violate the requirement that a surviving test fail for the same mistake. The failures below concern the tests only. The production changes used to demonstrate them lived in temporary folders.

The test diff totals +232 / −1036. The 24 test paths comprise `chart-blocks`, `chart-capo`, `chart-heading`, `chart-numbers`, `chart-strip`, `chart-transpose` and `chart` tests, `chart-text.ts`, `device-settings.test.ts`, `pages.test.ts`, `hold-to-stop.test.ts`, `server-connection.test.ts`, `producer.test.ts`, `setup-screen.test.ts`, `css.ts`, `snapshot.ts` and its eight consumers (click button, devices panel, durations, messages, power, safe mode, stage status and timeline). The fixtures and render helpers run synchronously. The timing and failure probes targeted holds, sockets, disconnected controls, repeated writes and refresh. The repro compares the base suite with the current suite in a temporary archive, including uncommitted edits to the named test file. Exit 1 means the fault escaped, exit 2 means the comparison failed, and exit 0 requires assertion failures on both sides. Check that both failures identify the intended behavior. The 12 probes sample the cuts. They do not establish equivalence for every deleted assertion. The browser suite was inspected for overlapping cases and was not run.

## Confirmed Issues

### 1. A capo can leave a chart unchanged when the two keys differ (MEDIUM)

- **Location:** `test/chart-capo.test.ts:29`
- **Attribution:** Introduced. `git show c53661cd:test/chart-capo.test.ts` has the two cases at lines 47-48. `git log -S'a chart in G for stems in Bb, capo 1' c53661cd..HEAD -- test/chart-capo.test.ts` identifies `61ac8325` (setlist-controller#409 Share the chart tests' chord helpers and cut their repeated keys).
- **Real-world trigger:** A guitarist opens a chart written in a different key from the backing track and chooses a capo that only partly offsets the difference.

**Evidence**
The remaining G to Bb case uses capo 3. The key change and capo cancel. The removed capo 1 case requires a real change to A shapes. The browser fixture uses matching keys in `e2e/chart-numbers.spec.ts:45-47`.

**Failure mode**
Returning the typed chart for every valid capo when the keys differ passed the remaining cases. The old test expected an A shape and received G. This is a gap in regression coverage for an ordinary playing choice.

**Recommended fix**
Restore the single capo 1 row from base line 48 after the capo 3 row. Use the existing `IN_G` and the original independent expected values.

**Remediation brief**

- **Design intent:** The selected capo lowers the stems key. The chart moves once from the typed key to that resulting key. Both cancellation and partial offset matter.
- **Full surface:** Only `test/chart-capo.test.ts:29` needs an addition. The page passes both keys through `web/src/ChartView.tsx:144,202` to `src/shared/chart.ts:103-106`. The test reads the actual result through `test/chart-text.ts:6`.
- **Must preserve:** Keep the cancellation case, the zero and invalid capo rows, and the numbers-ignore-capo cases. An expectation derived from the transposer would mask its mistakes.
- **Do not touch:** The production transposer or shared test helpers. The separately exercised chart meter and heading paths held in checks 4 and 11.
- **Proof:** `sh docs/reviews/setlist-controller-409/repro/page-cuts.sh capo` exits 1 today. It should exit 0 when both versions reject the mutation. Run the normal suite without the fault too.

### 2. The numbers tests miss a null stems key with a usable chart key (MEDIUM)

- **Location:** `test/chart-numbers.test.ts:68-76`
- **Attribution:** Introduced. `git show c53661cd:test/chart-numbers.test.ts` contains the null input at lines 116-120. `git log -S'no stems key, numbered from the chart key' c53661cd..HEAD -- test/chart-numbers.test.ts` identifies `61ac8325` (setlist-controller#409 Share the chart tests' chord helpers and cut their repeated keys).
- **Real-world trigger:** A musician chooses Nashville numbers for a chart with a known key. The builder found no note name in the song folder and wrote a null stems key.

**Evidence**
`src/set-builder/set-manifest.ts:24-26` writes the null independently of the chart metadata. The surviving table has an invalid string, a missing chart key and absent keys. The suffix test omits the stems key. None passes explicit null with numbers on.

**Failure mode**
Returning letters when the stems key is null passed the current table and the other chart and page tests. The deleted row failed because it expected degrees 1, 4 and 5.

**Recommended fix**
Add the former null row beside the invalid-string case, keeping the literal expected degrees. The two inputs exercise distinct manifest states.

**Remediation brief**

- **Design intent:** With numbers selected, a readable chart key supplies the degrees when no stems key is available. A song with neither key still shows letters.
- **Full surface:** Change only `test/chart-numbers.test.ts:68-76`. The writer above supplies the manifest to `web/src/ChartView.tsx:197-202`. The fallback is in `src/shared/chart.ts:90-101`. `test/chart-text.ts:6-15` supplies the existing helpers.
- **Must preserve:** Keep the invalid-string, missing chart key, no keys, suffix and numbers-off cases. Passing undefined instead of null would leave this fault undetected.
- **Do not touch:** The manifest writer, chart parser, or the letters-only null case at `test/chart-transpose.test.ts:146`. The numbered heading check held separately in check 4.
- **Proof:** `sh docs/reviews/setlist-controller-409/repro/page-cuts.sh numbers` exits 1 today and should exit 0 after the restored assertion catches the fault.

### 3. Saving a second part's display can erase the first without failing a test (MEDIUM)

- **Location:** `test/device-settings.test.ts:129-138`
- **Attribution:** Introduced. `git show c53661cd:test/device-settings.test.ts` has two writes on one storage object at lines 148-159. `git log -S'keeps a display stored' c53661cd..HEAD -- test/device-settings.test.ts` identifies `292676ad` (setlist-controller#409 Cut the repeated device settings tests).
- **Real-world trigger:** A shared device saves Section map for Keys, then saves Chords over lyrics for Vocals. When the player returns to Keys, losing the first setting changes the display back to its default.

**Evidence**
The loop creates fresh storage at `test/device-settings.test.ts:132` for every combination. The browser test in `e2e/chart.spec.ts:350-370` changes one display and switches to Bass and back without writing a second preference.

**Failure mode**
Clearing the other parts' preferences on save passed every current device settings test. The old test read Chords over lyrics for Keys after the Vocals write, where it expected Section map.

**Recommended fix**
Keep the single-write table and add one compact case with one store. Save both non-default displays, then read both back from the same store.

**Remediation brief**

- **Design intent:** Display settings survive a change of part. Each part has its own persistent display even when another part saves a different one on the same device.
- **Full surface:** Add the two-write case at `test/device-settings.test.ts:139` using `mapStorage` from line 46. `web/src/App.tsx:100-109` reads on a part change and writes on a display change through `web/src/device-settings.ts:68-80`.
- **Must preserve:** Keep the all-parts round trips and defaults, invalid values and storage failure cases. Read the first setting after the second write. A check before it alone misses the loss.
- **Do not touch:** Storage format, browser selection logic and the picker order check, which caught the reorder in check 12.
- **Proof:** `sh docs/reviews/setlist-controller-409/repro/page-cuts.sh display` exits 1 today and should exit 0 once both versions reject the destructive write.

## Reviewed and Dismissed

- held: 4. Dropping numbers from section names triggered chart warnings in `test/set-builder-charts.test.ts`.
- held: 5. Removing the second-press guard made the surviving restart test count two stops.
- held: 6. A stale socket's message reached the page and failed the wake test with the shared connection helper.
- held: 7. Dropping the connection check from Arm and Disarm failed the paused-row test.
- held: 8. Applying the old meter to a Pad failed the mixed-meter layout assertion.
- held: 9. A repeated refresh failed the retained POST test's read count.
- held: 10. Excluding the playing bar failed the countdown and jump cases.
- held: 11. Assuming four beats per bar failed the 6/8 chart view cases.
- held: 12. Exchanging two parts failed the rendered picker order check.

## Verdict

Three MEDIUM merge blockers, zero CRITICAL, HIGH or LOW. Restore the three independent assertions and rerun each proof and the normal checks before merge. No production changes are required.

## Remediation: 2026-12-28

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `a7db630c` | `page-cuts.sh capo` exits 0: the restored row and the old test both fail with the fault | 0 | fixed |
| 2 (MEDIUM) | `09258f27` | `page-cuts.sh numbers` exits 0, in the same way | 0 | fixed |
| 3 (MEDIUM) | `be9085ab` | `page-cuts.sh display` exits 0, in the same way | 0 | fixed |

### The other pairs of inputs

Each finding is a mistake that shows only when two inputs meet: a capo and a second key, numbers and a null key, two parts
that each save a display. A sweep of single small edits seldom makes such a mistake. So 29 faults of that kind were
written by hand from the removed cases in the chart, device settings, hold, setup screen, page and producer tests, the three findings
included, and run against this branch.

- One was not a usable edit.
- 12 were caught by the tests that stayed.
- 13 escaped and each has its removed case back: the three findings, and ten more in `93fdd34c` (an empty key and a key of
  spaces for the chart, an empty stems key, a key change or two unreadable keys with numbers on, the lyrics with numbers
  on, numbers with a capo in one key, a capo for each song, the Count Off in the strip, and the End of a later song).
- 3 still escape. The old tests of the release guard miss one too. One treats the key of Bb alone in a way no code path
  does. One gives the flags route a method check of its own, where all these routes share one function that the foot
  pedal's test holds.

`pnpm test` has 4086 tests passed and 7 skipped, and lint and the type check pass. A first run of the second half had three
timeouts in files this branch does not touch, with the machine at a load average of 263. The three files passed by
themselves and the whole half passed with three workers.

## Approach decisions

- A case that alone puts two inputs together comes back as a row of its table, or as the test it was.
