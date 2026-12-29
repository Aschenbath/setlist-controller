# Pre-PR review: setlist-controller#411 Hold the gap between two songs in the set manifest

**Branch:** `setlist-controller-411-gap-time` vs `origin/main` (merge-base `8d8bc5178e0598cc9185cf1918304a2bde7b4c33`, "Merge pull request #433 from nick-vogel/tool-call-wins-library-clone")
**Reviewed at:** HEAD `d06e7caaa1b241b8d2dcdd1ce34a9b5926a008a6` (`setlist-controller#411 Hold the gap between two songs in the set manifest`) + 0 files with uncommitted changes, 0 untracked files at start, 1 file total (`test/set-manifest.test.ts`), +11 / -3
**Reviewed against:** `nick-vogel/setlist-controller#411` (closed; follow-up restoring coverage lost in `ae660dc3ec45ecdb469f5d092568ada410fce042`, "Merge pull request #426 from nick-vogel/setlist-controller-411-playback-tests"), `docs/reviews/setlist-controller-411/pre-pr-review-2.md` (Approach decisions), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `leave-the-code-better`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`). Run with `--fresh`.
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck, lint, config, and public-repo guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | Pass (all five exited 0) |
| Targeted manifest and timing suites | `pnpm exec vitest run test/set-manifest.test.ts test/song-timings.test.ts test/set-builder-charts.test.ts` | Pass (3 files, 77 passed, 0 failed) |
| Full default unit/integration suite | `pnpm test` | Pass (155 files, 3751 passed, 6 skipped, 0 failed) |
| Executed fault-injection verification (`$BASE` vs `HEAD`) | Temporary Node/Vitest harness in `mktemp -d` using an in-memory Vite `enforce: 'pre'` transform plugin (`fsModuleCache: false`, live worktree untouched) injecting 5 targeted faults (`F1` `parseSetManifest` forcing `gap: null`, `F2` `isDurations` rejecting non-null `gap`, `F3` `builtTiming` forcing `gap: null`, `F4` `createSongTimer` gating `builtTiming` on `playing`, `F5` `parseSetManifest` returning raw `durations.gap` without `span()`) | Pass on all regression targets: `F1` passed 60/60 at `$BASE` (`8d8bc517`) and failed 1/60 at `HEAD` (`test/set-manifest.test.ts` modified durations row); `F2` failed both `test/song-timings.test.ts` and `test/set-manifest.test.ts` at `HEAD` (vs `test/song-timings.test.ts` only at `$BASE`); `F3` failed 1/11 and `F4` failed 2/11 in `test/song-timings.test.ts`; `F5` passed 49/49 (pre-existing, no span extra-key case before or after) |
| Whole-surface and data-flow trace | Read `src/shared/set-manifest.ts`, `src/server/set-manifest.ts`, `src/server/song-timings.ts`, `src/server/server.ts:360-368`, `test/set-manifest.test.ts`, `test/song-timings.test.ts`, `test/set-builder-charts.test.ts`, `test/set-builder-durations.test.ts`, and `git diff ae660dc3^1 ae660dc3 -- test/song-timings.test.ts` | Pass: confirms no remaining coverage gap from the removed `test/song-timings.test.ts` test and no transformation of `durations.gap` between `parseSetManifest` and `createSongTimer` |
| Commit hygiene and public-repo check | Inspected `git show --format=fuller d06e7caa` and scanned the diff and commit message for em-dashes and private terms | Pass (GitHub noreply author/committer, synthetic song titles/keys, zero em-dashes, clean working tree) |
| Tautology audit: base-checkout execution oracle | Running modified tests in a `git worktree add` at `8d8bc517` | Not run (`git worktree add` is excluded by non-Claude reviewer rules); audited analytically and verified red via fault injection (`F1`, `F2`) since `src/` is unchanged between `$BASE` and `HEAD` |
| Extra suites (`test:contract`, `test:e2e`, `test:skill`, `test:scripts`) | Out of scope for a single pure unit test edit in `test/set-manifest.test.ts` with zero `src/` changes | Not run |

**Overall:** Commit `d06e7caa` cleanly closes the manifest `gap`-parsing coverage gap left when `ae660dc3` (`setlist-controller#411`) removed the first `startRig` test from `test/song-timings.test.ts`. Following the Approach decision recorded in `pre-pr-review-2.md`, it extends the existing durations row in `test/set-manifest.test.ts` to cover both a non-null gap and a trailing `null` gap while keeping `extra: 1` stripping intact, and executed fault injection proves the gap-always-null fault now turns red where `$BASE` passed green. All checks (`pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private`, and the full 155-file `pnpm test` suite) are green, with zero confirmed issues.

## Approach decisions

- Carried forward from `docs/reviews/setlist-controller-411/pre-pr-review-2.md`: a case that alone puts two inputs together comes back as a row of its table, or inside the staying test that already holds the same moment, as in the review of `setlist-controller#409`. This branch conforms by extending the existing durations row in `test/set-manifest.test.ts:94-105` instead of adding a new `startRig` test.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `test/set-manifest.test.ts:94-105` (extending the durations table row to two songs, the first with `gap: { beats: 8, seconds: 4.25 }` and the second with `gap: null` and `extra: 1`) - cleared: executed fault `F1` (`gap: null` in `src/shared/set-manifest.ts:61`) passed 60/60 at `$BASE` (`8d8bc517`) and failed 1/60 at `HEAD` (`d06e7caa`) on this exact row; fault `F2` (`value.gap === null` in `isDurations`) is now also caught directly by this row; `extra: 1` stripping and `gap: null` on the last song are preserved.
- Remaining behaviours of the `test/song-timings.test.ts` case removed in `ae660dc3` (`takes every song the set manifest times from the build, before Live plays in it`) - cleared: executed faults `F3` (`builtTiming` forcing `gap: null` in `src/server/song-timings.ts:76`) and `F4` (`createSongTimer` gating `builtTiming` on `playing` in `src/server/song-timings.ts:37`) both failed staying tests in `test/song-timings.test.ts` (`the song timer` unit test and the rig test at line 38); `src/server/set-manifest.ts:94,123-124` and `src/server/server.ts:368` pass `parsed.manifest.songs` straight to `timeSongs` without transforming `durations.gap`.
- `src/shared/set-manifest.ts:61` (`span(durations.gap)` stripping unknown properties on a `Span`, probed by `F5`) - cleared: pre-existing and unaffected by `#411` (neither `$BASE`'s `test/set-manifest.test.ts` nor the removed `test/song-timings.test.ts` test included unknown keys inside a `Span`), and `span()` is a two-field helper `{ beats, seconds }` already shared with `sections.map(span)`.
- Pre-existing untouched lines in `test/set-manifest.test.ts` (file header comment at line 69 omitting `durations`, and duplicate `parseBeatsPerBar` test block at lines 155-160 left behind by `911a419c`) - cleared as outside this commit's path under `leave-the-code-better`, since `d06e7caa` is a minimal single-row follow-up fix inside `describe('reading the set manifest')`.

## Minor / nits

- Pre-existing, untouched: `test/set-manifest.test.ts:155-160` (`returns null from parseBeatsPerBar when a meter is missing or unreadable`) duplicates rows already covered by the `it.each` table directly above it at lines 143-153 (left behind when `911a419c` replaced `beatsPerBar` with `parseBeatsPerBar`), and the comment at line 69 predates `durations`.

## Test quality

Tests added or modified: 1 modified table row in `test/set-manifest.test.ts:94-105` (0 new test blocks). Base-checkout execution oracle: not run (`git worktree add` excluded by non-Claude reviewer rules). Tautology shapes found: 0. Removal tests found: 0.

Analytically and by fault injection against `8d8bc517`:
- Because `d06e7caa` edits only `test/set-manifest.test.ts` with zero `src/` changes, the modified row passes against `$BASE`'s `src/shared/set-manifest.ts` as expected for a coverage-restoration commit. Under fault injection, it turns red when `parseSetManifest` drops non-null gaps to `null` (`F1`) or when `isDurations` rejects non-null gaps (`F2`), asserting literal expected objects against real production code with no mocks, no self-fulfilling expectations, and no removal assertions.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, and `pnpm test` (155/155 files, 3751 passed, 6 skipped) are all green.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; commit `d06e7caa` is single-purpose, scoped to `setlist-controller#411`, uses the GitHub noreply address, and contains no private terms or em-dashes.
- **Likely reviewer asks:** None.

## Verdict

**Ready to open a PR as-is (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** Zero merge blockers and zero follow-up defects introduced by this branch.
