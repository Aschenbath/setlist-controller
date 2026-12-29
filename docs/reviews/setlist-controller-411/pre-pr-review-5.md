# Pre-PR review: setlist-controller#411 Hold the gap between two songs in the set manifest (adversarial)

**Branch:** `setlist-controller-411-gap-time` vs `origin/main` (merge-base `8d8bc5178e0598cc9185cf1918304a2bde7b4c33`, Merge pull request #433 from nick-vogel/tool-call-wins-library-clone)
**Reviewed at:** HEAD `a8593f83e93ddfe39f540043c3449b551d0d5df0` (setlist-controller#411 pre-PR review 4), working tree clean, 2 files total (`test/set-manifest.test.ts`, `docs/reviews/setlist-controller-411/pre-pr-review-4.md`), +73 / -3 (+11 / -3 in `test/set-manifest.test.ts`)
**Reviewed against:** nick-vogel/setlist-controller#411 ("Cut repeated tests of playback"), commit `d06e7caaa1b241b8d2dcdd1ce34a9b5926a008a6` (setlist-controller#411 Hold the gap between two songs in the set manifest), `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, global rules `tests-can-go-red`, `tests-state-a-rule`, and `whole-surface-of-a-change`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck on branch HEAD | `pnpm typecheck` | Pass |
| Lint on branch HEAD | `pnpm lint` | Pass |
| Stage config check on branch HEAD | `pnpm check:config` | Pass |
| Public-repo private terms and IP check | `pnpm check:private --range origin/main..HEAD` | Pass |
| Full default test suite on branch HEAD | `pnpm test` | Pass (155 files, 3751 passed, 6 skipped, 0 failed) |
| Attack 1: `parseSetManifest` always returns `gap: null` (`tests-can-go-red` promise) | Scratch Node script mutating a temp copy of `src/shared/set-manifest.ts` to emit `gap: null`, running both `$BASE` and `HEAD` `durations` cases from `test/set-manifest.test.ts` | Held (`$BASE` row stayed green; `HEAD` row went red on the mutation and passed on real `HEAD`) |
| Attack 2: `isDurations` rejects non-null `gap` spans | Scratch Node script mutating `isDurations` in a temp copy of `src/shared/set-manifest.ts` to `(value.gap === null)`, running `$BASE` and `HEAD` cases | Held (`$BASE` row stayed green; `HEAD` row went red) |
| Attack 3: `span(durations.gap)` corrupts gap values (swapped `beats`/`seconds`, truncated fractional `seconds`, zeroed `beats`, zeroed `seconds`) | Scratch Node script running 4 gap-value mutations of `src/shared/set-manifest.ts` against the `HEAD` `durations` case | Held (all 4 mutations turned the `HEAD` row red) |
| Attack 4: Preservation of `$BASE` coverage in the edited row (`gap: null` on the last song, stripping unknown song key `extra: 1`, reading `sections`) | Scratch Node script running 3 mutations of `src/shared/set-manifest.ts` (rejecting `gap: null`, leaking unknown song keys, returning `sections: []`) against the `HEAD` row | Held (all 3 mutations turned the `HEAD` row red) |
| Attack 5: Remaining #411 coverage for the test removed in `ae660dc3ec45ecdb469f5d092568ada410fce042` (Merge pull request #426 from nick-vogel/setlist-controller-411-playback-tests) | Scratch Node script feeding `parseSetManifest` output into `createSongTimer()` and running 4 mutations of a temp copy of `src/server/song-timings.ts` (`builtTiming` gap null, skipped while `!playing`, wrong `source`, missing title fallback) against the staying test in `test/song-timings.test.ts:122-127` | Held (all 4 mutations turned the staying unit test red; parsed manifest + timer matched exact `BUILT` timings) |
| Attack 6: Edge inputs on `parseSetManifest` `durations.gap` | Scratch Node script testing `{ beats: 0, seconds: 0 }`, extra keys on `gap` and `sections`, `__proto__` JSON property, `1e309` overflow (`Infinity`), negative `beats`/`seconds`, missing `seconds`, and `gap: []` | Held (zero gap preserved, extra and `__proto__` keys stripped without prototype pollution, all 5 invalid gap inputs dropped `durations` cleanly) |
| Attack 7: Failure path and error isolation when song 1 has a malformed `gap` and song 2 has a valid non-null `gap` | Scratch Node script passing 5 malformed `gap` shapes on song 1 followed by song 2 with `gap: { beats: 4, seconds: 2.5 }` | Held (no throw; song 1 kept `meter: '6/8'` with `durations` dropped, and song 2 kept its full `durations` and non-null `gap`) |
| Attack 8: Server manifest reload transition from `gap: null` to a non-null `gap` span | Scratch Node script driving `startSetManifest` in a temp dir from `gap: null` to `gap: { beats: 8, seconds: 4.25 }`, calling `reload()`, and feeding `charts().songs` into `createSongTimer()` | Held (revision bumped to 2, `onChange` fired once, `charts().songs[0].durations.gap` updated to `{ beats: 8, seconds: 4.25 }`, and `createSongTimer()` returned `gap: 4.25`) |
| Attack 9: Targeted suite stability and speed on `test/set-manifest.test.ts` and `test/song-timings.test.ts` | `pnpm exec vitest run test/set-manifest.test.ts test/song-timings.test.ts` | Held (2 files, 60 passed, 0 failed in 735 ms; no sleeps or filesystem churn added) |
| Attack 10: Pre-existing test scope check for `span(durations.gap)` extra-key stripping and `isSpan(value.gap)` vs `isObject(value.gap)` | Scratch Node script mutating `span(durations.gap)` to `durations.gap` and `isSpan(value.gap)` to `isObject(value.gap)` against the `HEAD` row, cross-checked against Attack 6 and the removed test in `ae660dc3` | Held (both mutations survive the `HEAD` row, but Attack 6 proved `parseSetManifest` itself strips extra keys and rejects invalid gap objects, and neither mutation would have failed the removed test in `ae660dc3` or `$BASE`) |
| Static clearance: Caller contract and server wiring | `git grep` on `test/set-manifest.test.ts` and `songTimings`, plus code inspection of `src/server/server.ts:368` and `src/server/set-manifest.ts` | Cleared |
| Static clearance: Public repository and testing rules | `git log --format` author/committer check on `8d8bc517..HEAD`, diff inspection of `test/set-manifest.test.ts:91-106`, and `pnpm check:private --range origin/main..HEAD` | Cleared |

**Overall:** All 10 executed attacks held against the branch at HEAD `a8593f83e93ddfe39f540043c3449b551d0d5df0`, and `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, and `pnpm test` (155 files, 3751 passed, 6 skipped, 0 failed) all pass. The updated `durations` case in `test/set-manifest.test.ts` closes the gap-parsing coverage hole left by the `test/song-timings.test.ts` cut in #411, fails red under every tested gap-parsing mutation while keeping all prior `$BASE` assertions, and violates no repo or global rule. The branch has no proven break and is ready to merge.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (`test/set-manifest.test.ts:94-105`, `tests-can-go-red` promise): mutating `src/shared/set-manifest.ts:60` so `gap` is always `null` left the `$BASE` row green and turned the `HEAD` row red, while real `HEAD` `parseSetManifest` passes.
- held: Attack 2 (`test/set-manifest.test.ts:94-105`, non-null gap acceptance): mutating `isDurations` (`src/shared/set-manifest.ts:100-102`) to `(value.gap === null)` left `$BASE` green and turned `HEAD` red.
- held: Attack 3 (`test/set-manifest.test.ts:97,102`, gap value fidelity): swapping `beats` and `seconds`, truncating `4.25` to `4`, zeroing `beats`, and zeroing `seconds` each turned the `HEAD` row red because `beats: 8` and `seconds: 4.25` are distinct non-zero values with a fractional part.
- held: Attack 4 (`test/set-manifest.test.ts:98,103`, `whole-surface-of-a-change` preservation): rejecting `gap: null` on the last song, leaking the unknown song key `extra: 1`, and returning `sections: []` each turned the `HEAD` row red, confirming no `$BASE` assertion was lost when expanding the row to two songs.
- held: Attack 5 (`test/song-timings.test.ts:122-127`, #411 coverage closure for `ae660dc3`): mutating `src/server/song-timings.ts` to drop `gap` to `null`, skip `builtTiming` while `!playing`, return `source: 'tempo'`, or drop the out-of-order title fallback each turned the staying unit test red, and feeding `parseSetManifest` JSON output into `createSongTimer()` produced `{ 1: { sections: [4, 9.5], gap: 4.25, source: 'build' }, 2: { sections: [8, 8], gap: null, source: 'build' } }`.
- held: Attack 6 (`src/shared/set-manifest.ts:53-62,100-118`, edge inputs): `parseSetManifest` preserves `{ beats: 0, seconds: 0 }`, strips extra keys on `gap` and `sections` and `__proto__` keys without polluting `Object.prototype`, and drops `durations` cleanly for `1e309` (`Infinity`), negative `beats`/`seconds`, missing `seconds`, and `gap: []`.
- held: Attack 7 (`src/shared/set-manifest.ts:53-62`, failure-path isolation): across 5 malformed `gap` shapes on song 1, `parseSetManifest` never throws, preserves song 1's `title`, `stemsKey`, and `meter`, drops only song 1's `durations`, and keeps song 2's valid non-null `gap`.
- held: Attack 8 (`src/server/set-manifest.ts:44-63,111-123`, server reload path): rewriting a manifest file from `gap: null` to `gap: { beats: 8, seconds: 4.25 }` and calling `reload()` bumped `revision` to 2, invoked `onChange`, served the parsed `gap`, and produced `gap: 4.25` from `createSongTimer()`.
- held: Attack 9 (`test/set-manifest.test.ts` and `test/song-timings.test.ts`, suite speed and stability): targeted Vitest execution passed 60/60 tests in 735 ms and the full default suite passed 155/155 files (3751 passed, 6 skipped).
- held: Attack 10 (`test/set-manifest.test.ts:94-105,112-117`, pre-existing scope of `span()` and `isSpan()` gap checks): removing `span()` around `durations.gap` or weakening `isSpan(value.gap)` to `isObject(value.gap)` still passes the `HEAD` row, because neither `gap` in the valid row carries an extra key nor does the invalid table include a malformed gap object; however, Attack 6 proved `parseSetManifest` itself enforces both invariants, and neither mutation would have been caught at `$BASE` or by the test cut in `ae660dc3`, so no promise of #411 is broken.
- cleared: `test/set-manifest.test.ts` caller contract and server wiring (`src/server/server.ts:368`, `src/server/set-manifest.ts:121`): `git grep` confirmed no module imports `test/set-manifest.test.ts`, and `server.ts` passes `manifest.charts().songs` straight into `timeSongs` and `snapshot.songTimings` with no gap-stripping transformation.
- cleared: `.claude/rules/public-repository.md` and `.claude/rules/testing.md` (`test/set-manifest.test.ts:91-106`, commits `d06e7caa` and `a8593f83`): both commits use a GitHub noreply author and committer address, `pnpm check:private --range origin/main..HEAD` passed, the added test data uses only made-up song names (`Another Song`, `Made Up Song`), and the change adds zero sleeps, timers, or filesystem churn.

## Verdict

No proven break. Zero blockers and zero follow-ups.
