# Pre-PR review: setlist-controller#402 A song with no picture keeps the dropped song's light colour (adversarial re-check)

**Branch:** `setlist-controller-402-template-colour` vs `origin/main` (merge-base `172f133a55081bd0334bae51b955530d08350170`, "Merge pull request #400 from nick-vogel/setlist-controller-396-fake-eos-nodelay")
**Reviewed at:** HEAD `fb9d27affb61ce79c9768471c9e7de159fda3544` ("setlist-controller#402 pre-PR review 2 closure"), clean starting tree (0 uncommitted changes, 0 untracked files); 19 files changed, +1124 / -48 against merge-base (3 files, +67 / -14 since `7acca25cf8d713b8698096c7de980df492fdc1c2`).
**Re-checking:** `docs/reviews/setlist-controller-402/pre-pr-review-2.md` (added in `7acca25cf8d713b8698096c7de980df492fdc1c2`, "setlist-controller#402 pre-PR review 2"); fix commits in scope (matching the closure table):
- `ed563608da145ab7d76c2bf22c3007175fbd1c4c` ("setlist-controller#402 pre-PR review 2 finding 1: a song with no title made a coloured show read as new, so the dropped song's colour passed as the template's")
- `3149da6c649b19bd305b525f3c084dbaecd0d5b9` ("setlist-controller#402 pre-PR review 2 finding 2: a run on a set lit before colours were recorded made a dropped song's colour pass as the template's on the next add")
**Reviewed against:** `docs/reviews/setlist-controller-402/pre-pr-review-2.md` (Findings 1 and 2 and its Approach decisions), `nick-vogel/setlist-controller#402`.
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial re-check

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Scope, refs & starting tree | `git merge-base`, `git log --grep "pre-PR review 2 finding"`, `git status --porcelain`, `git cat-file -t` | Clean starting tree; fix list (`ed563608`, `3149da6c`) matches the closure table in `pre-pr-review-2.md`; all cited SHAs verified as commits. |
| Finding 1 preserved repro | `node docs/reviews/setlist-controller-402/repro/review-2-untitled-song-1-fresh.mjs` | **Closed** (exit 0). Cue `1/11` restored `FRONT`/`BACK` (`[[2.5,0,100],...,[50.5,50.75,100]]`) and printed `2. Goodness of God  cue 1/11  template colour`. |
| Finding 2 preserved repro | `node docs/reviews/setlist-controller-402/repro/review-2-legacy-null-template-colours.mjs` | **Closed** (exit 0). Cue `1/22` printed `3. Goodness of God  cue 1/22  colour kept, the template's is not known  no presentation or playlist item of its name in the playlist "November 15, 2026"`. |
| Affected & lights test suites | `pnpm exec vitest run test/set-builder-edit-lights.test.ts test/set-builder-lights-first-run.test.ts test/set-builder-lights-pictures.test.ts test/set-builder-lights-chain.test.ts test/song-cues.test.ts` | 5 test files, 142 tests passed, including both new regression tests added in `ed563608` and `3149da6c`. |
| Typecheck, lint, config & private checks | `pnpm typecheck && pnpm lint && pnpm check:config && pnpm check:private --range origin/main..HEAD` | All 4 exited 0 with no findings. |
| Regression check 1a: 4-song set (with copy cue 23) reopened on new weekly show from updated template | Parent `7acca25c` vs `HEAD` in `mktemp -d` | **Held**. Cue `1/23` picked up the updated template colour `[25, 50, 75]` on both `7acca25c` and `HEAD`. |
| Regression check 1b: Song 1 untitled with titled Songs 2 and 3 reopened on new weekly show from updated template | Parent `7acca25c` vs `HEAD` in `mktemp -d` | **Held**. Cue `1/22` picked up the updated template colour `[25, 50, 75]` on both `7acca25c` and `HEAD`. |
| Regression check 1c: 1-song all-untitled set first run (`recorded === undefined`) | Parent `7acca25c` vs `HEAD` in `mktemp -d` | **Held**. First run classified the show as fresh and recorded `templateColours["1"]` on both `7acca25c` and `HEAD`. |
| Regression check 1d: 2-song set with Song 1 untitled, `edit --drop 2`, then `edit --add goodness` | Parent `7acca25c` vs `HEAD` in `mktemp -d` | **Held**. Failed on `7acca25c` (left dropped song colour `[100, 28, 20]` in cue 11) and passed on `HEAD` (restored `FRONT`/`BACK`). |
| Regression check 2a: 2-song fresh run followed by `edit --add goodness` onto untouched cue `1/22` with chain `1/23` | Parent `ed563608` vs `HEAD` in `mktemp -d` | **Held**. Restored both cue `1/22` and chain cue `1/23` and printed `template colour` on both `ed563608` and `HEAD`. |
| Regression check 2b: `colourChannels` extended `[1,2,3]` -> `[1,2,3,16,17,18]` mid-week on 2-song set, intermediate `--lights`, then `edit --add goodness` | Parent `ed563608` vs `HEAD` in `mktemp -d` | **Held** (matches Approach decision). Both `ed563608` and `HEAD` wrote the exact template colour on cue `1/22`; `HEAD` records `templateColours["22"] = null` once all recorded entries are `null`, matching the recorded Approach decision in `pre-pr-review-2.md`. |
| Code read: omission of `labels.length > 0` in `fresh` (`src/set-builder/lights.ts:307-311`) | Code read of `src/set-builder/built-set.ts:31` and `src/set-builder/song-cues.ts:95-97` | **Cleared**. `readBuiltSet` rejects zero-song sets and `findSongCues` rejects sets where no song has a cue, so `labels.length >= 1` always holds at `writeSongCues`. |

**Overall:** Both MEDIUM merge blockers from `docs/reviews/setlist-controller-402/pre-pr-review-2.md` (Findings 1 and 2) are closed: their preserved repros exit 0, both new regression tests pass, and `src/set-builder/lights.ts` matches the findings' stated intent and Approach decisions. All 142 tests across the five lights and cue suites plus typecheck, lint, config, and private checks pass, and parent-vs-HEAD regression checks found no regressions.

## Prior-review closure

Re-checking `docs/reviews/setlist-controller-402/pre-pr-review-2.md` (4 findings: 2 MEDIUM, 2 LOW):
- **Fully fixed (2):** Finding 1 (MEDIUM, `ed563608`) and Finding 2 (MEDIUM, `3149da6c`).
- **Partially fixed (0):** None.
- **Untouched / deferred (2):** Finding 3 (LOW) and Finding 4 (LOW), intentionally deferred as follow-ups in `pre-pr-review-2.md`.

## Confirmed Issues

None. Both fixed findings from `pre-pr-review-2.md` are closed and no regressions were found.

## Reviewed and Dismissed
- held: Finding 1 preserved repro (`review-2-untitled-song-1-fresh.mjs`) exited 0 on `HEAD` with cue `1/11` restored to template colour `FRONT`/`BACK` and stdout printing `template colour`.
- held: Finding 2 preserved repro (`review-2-legacy-null-template-colours.mjs`) exited 0 on `HEAD` with stdout printing `colour kept, the template's is not known` instead of claiming `template colour`.
- held: 4-song set with copy cue `1/23` reopened on a new weekly show from an updated template (`7acca25c` vs `HEAD`) still detects `fresh = true` and records the new template colour `[25, 50, 75]` onto copy cue `1/23`.
- held: 3-song set with untitled Song 1 and titled Songs 2 and 3 reopened on a new weekly show from an updated template (`7acca25c` vs `HEAD`) still detects `fresh = true` and records `[25, 50, 75]`.
- held: 1-song untitled set on its first run (`recorded === undefined`, `7acca25c` vs `HEAD`) still detects `fresh = true` and persists `templateColours["1"]`.
- held: 2-song set with untitled Song 1 after `edit --drop 2` and `edit --add goodness` failed on `7acca25c` and restored `FRONT`/`BACK` on `HEAD`, confirming the `reset.length === 0` and `titled(song)` guards.
- held: 2-song fresh run followed by `edit --add goodness` onto untouched cue `1/22` with chain `1/23` (`ed563608` vs `HEAD`) still sees `knewOne === true`, restores both cues, and prints `template colour`.
- held: mid-week `colourChannels` expansion from `[1,2,3]` to `[1,2,3,16,17,18]` on a 2-song set followed by an intermediate `--lights` (writing `{"1":null,"11":null}`) and `edit --add goodness` (`ed563608` vs `HEAD`) still writes cue `1/22`'s template colour; recording `null` when every cue in `recorded` is `null` follows the Approach decision in `pre-pr-review-2.md`.
- cleared: `src/set-builder/lights.ts:307-311`, `readBuiltSet` (`src/set-builder/built-set.ts:31`) and `findSongCues` (`src/set-builder/song-cues.ts:95-97`) guarantee `labels.length >= 1`, so omitting `labels.length > 0` from `fresh` cannot misclassify an empty set.

## Verdict
**Ready to merge (no proven break)**: Findings 1 and 2 (MEDIUM) from `docs/reviews/setlist-controller-402/pre-pr-review-2.md` are closed with zero regressions. Deferred LOW Findings 3 and 4 from `pre-pr-review-2.md` remain follow-ups.
