# Pre-PR review: setlist-controller#412 cut repeated tests of the lights connection

**Branch:** `setlist-controller-412-lights-connection-tests` vs `origin/main` (merge-base `966e76fe288f464c1783e5abf03baed00d547b57`, "Merge pull request #419 from nick-vogel/setlist-controller-404-page-effects")
**Reviewed at:** HEAD `2fe181a33db6a673e26a715608f94e795228f40e` (`setlist-controller#412 Put back the lights checks that only a removed test made`) + 0 files with uncommitted changes, 0 untracked files at start, 3 files total, +236 / -1362
**Reviewed against:** `nick-vogel/setlist-controller#412`, parent epic `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `leave-the-code-better`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`)
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck, lint, config, and public-repo guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | Pass (all five exited 0) |
| Targeted lights suites | `npx vitest run test/eos.test.ts test/fake-eos.test.ts` | Pass (2 files, 270 passed: 249 in `test/eos.test.ts`, 21 in `test/fake-eos.test.ts`) |
| Full default unit/integration suite | `pnpm test` | Pass (156 files, 4111 passed, 7 skipped, 0 failed) |
| Playwright specs importing `test/fake-eos.ts` | `pnpm build && npx playwright test e2e/eos.spec.ts e2e/lights.spec.ts e2e/lights-failover.spec.ts` (both `webkit-ipad` and `chromium-android`) | Pass (44 passed, 0 failed) |
| Coverage audit of every removed test and assertion | Inspected all 46 removed `it`/`it.each` blocks in `test/eos.test.ts`, the 1 removed test and all removed duplicate/fixture assertions in `test/fake-eos.test.ts`, and both removals (`answered`, `FIRE_REPLIES`) in `test/fake-eos.ts` against `src/server/eos.ts`, `src/server/connections.ts`, `src/server/cues.ts`, `test/connections.test.ts`, `test/count-in-cues.test.ts`, `test/cue-causes.test.ts`, `test/manual-controls.test.ts`, `test/now-playing.test.ts`, `test/pause-rules.test.ts`, `test/pre-service-check.test.ts`, and `test/setup-screen.test.ts` | Pass (every remaining cut is covered by a staying test in `test/eos.test.ts` or in the owning server-layer suite, or was dead fake code / a fixture self-assertion) |
| Whole-surface consumer check for `test/fake-eos.ts` | `git grep` for `fake-eos`, `.answered`, `FIRE_REPLIES`, and `fire-decimal` across `src/`, `test/`, `e2e/`, and `scripts/` | Pass (no consumer reads `.answered` or depends on `FIRE_REPLIES`; all 9 `test/` and 3 `e2e/` consumers pass) |
| Commit hygiene and public-repo check | Inspected commit authors/committers on all 5 commits (`d3bd9983`..`2fe181a3`) and scanned added lines for em-dashes and non-load-bearing comments | Pass (all 5 commits use GitHub noreply address; zero em-dashes in added lines; all added comments are load-bearing) |
| Tautology audit: base-checkout execution oracle | Running modified/new tests in a `git worktree add` at `966e76fe` | Not run (`git worktree add` is excluded by non-Claude reviewer rules); audited analytically across all added and modified tests against `966e76fe` and `src/server/eos.ts` |
| Extra suites (`test:contract`, `test:skill`, `test:scripts`) | Out of scope for `test/eos.test.ts`, `test/fake-eos.test.ts`, and `test/fake-eos.ts` | Not run (none of those suites import `test/fake-eos.ts` or touch the changed files) |

**Overall:** All five commits (`d3bd9983`, `3dde7077`, `1b9537b7`, `c04aa417`, `2fe181a3`) cleanly deliver `setlist-controller#412`, removing 1,126 net lines of duplicated tests, redundant decoded-packet assertions, fixture self-assertions, and unused fake-Eos plumbing across `test/eos.test.ts`, `test/fake-eos.test.ts`, and `test/fake-eos.ts`. Commit `2fe181a3` restored the eight checks that fault injection showed only a removed test caught, and our audit of all remaining cuts confirms a staying test fails for every covered mistake while typecheck, lint, `pnpm check:private`, the full 156-file Vitest suite, and all three Playwright specs importing `test/fake-eos.ts` pass. The branch is ready to open a PR as-is.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `test/fake-eos.ts:51-54,271-278,710` (removing `answered` and `FIRE_REPLIES`) - cleared: `git grep` confirms no test or Playwright spec reads `fake.answered`, and no test or spec fires cue `3` or `3.5` by number on the unmodified `RECORDED_SHOW` (which carries section labels rather than song titles); all 156 Vitest suites and all 44 tests in `e2e/eos.spec.ts`, `e2e/lights.spec.ts`, and `e2e/lights-failover.spec.ts` pass.
- `test/fake-eos.test.ts:128-142` (removing the string-link `args[19]` unit test on the fake) - cleared: that test checked hardcoded values rather than loading `link-to-another-list.json`, and the entire `a cue linked to a cue in another list` block in `test/eos.test.ts` (18 tests) fails if `test/fake-eos.ts` stops encoding string links as OSC strings in argument 19.
- `test/fake-eos.test.ts:204-466` (removing `readable(...)` assertions, fixture self-assertions, and consolidating `exchange`) - cleared: every removed `readable(...)` assertion sat next to a byte-for-byte hex comparison (`expect(answers).toEqual(...)`) that strictly implies it, every removed fixture assertion checked only the recording JSON rather than fake-Eos output, and `exchange` preserves exact ordering because `/eos/ping` is answered synchronously after earlier packets.
- `test/eos.test.ts` (removing `count-in` to section after Count Off, `fire-again` between songs, re-arm after `fade-out` on next Count Off, `fade-out` turned into `by-hand`, `fireByHand` while disarmed, offline `state`/`list` clearing, check on coming online, setup screen check parity, and Go/Back disarmed or offline) - cleared: each is a server-layer rule owned by `src/server/connections.ts` or `src/server/cues.ts` and pinned directly by `test/count-in-cues.test.ts:321`, `test/manual-controls.test.ts:83,156,238`, `test/now-playing.test.ts:54`, `test/pause-rules.test.ts:165,214,256`, `test/connections.test.ts:302,346,391`, `test/pre-service-check.test.ts:86`, and `test/setup-screen.test.ts:173`, while `eosTarget`'s wiring (`pausesOnFade: true`, `changedByHand`, `check`, `runButton`) remains exercised by the staying tests in `test/eos.test.ts`.
- `test/eos.test.ts:1585-1625` (removing `pauses on a fire by hand that skips a follow cue of a cue fired by hand while the lights were disarmed`) - cleared: mutating `firesNext(...) === number` to transitive `firedAfter(...).has(number)` at `src/server/eos.ts:593` is still caught by `never pauses again on a chase that loops back to a cue fired by hand` at `test/eos.test.ts:1621` (where cue `3.1` follows to `3.2` and `3.2` links back to `3`, so `firedAfter('3.1')` contains `3` while `firesNext('3.1')` is `3.2`), and setting `live` while disarmed is pinned by `armedOnCue2`, `armedOnFirstCue`, and `armedOnCue4`.
- `test/eos.test.ts:2131-2134` (replacing `const paused = next(...); ...; await paused;` with `pausedByHand`) - cleared: checked every call site; each one starts from an `armed` (never already `by-hand`) state before triggering the console fire, so polling `latest()` cannot resolve early on stale state.
- `test/eos.test.ts:3647-3658` (replacing `measure a lateness log line after the move against the new Mac's fire event` with `measure a cue against the new Mac's fire event after a pick`) - cleared: the concise test still proves `moveTo` preserves `reporter` / `actedOn` measurement against the new Mac's fire event (`acted: 250` instead of `null`), while delayed `actedMs` and `latenessLog` serialization remain pinned by `test/eos.test.ts:3161` and non-firing on the old Mac remains pinned by `test/eos.test.ts:3608`.
- `test/eos.test.ts:150-264,3333-3340,3538-3579` (consolidating `lightsRig`, `macsRig`, and `pickRig` onto `rigOn`) - cleared: `rigOn` preserves `eos`, `rig`, `other`, and `third` lifecycle cleanup in `afterEach`, and the `next` callback signature change for `pickRig` was updated at its single caller (`test/eos.test.ts:3615`).

## Minor / nits

- `test/fake-eos.ts:461,710,726`: now that `FIRE_REPLIES` is removed, two of the three callers of `fired(number, recorded)` pass `new Map()`; defaulting `recorded = new Map<string, Buffer[]>()` would avoid constructing an empty map on each fire, Go, and Back.
- `test/eos.test.ts:2675,2715,2746`: three inline `vi.waitFor(... pause: 'by-hand' ...)` waits remain beside the sites migrated to `pausedByHand(rig)` (lines 2715 and 2746 use a 3000 ms timeout and line 2675 matches `{ pause: 'by-hand' }` without `arm: 'paused'`).

## Test quality

Tests added or modified: 1 new concise replacement test (`test/eos.test.ts:3647`, `measure a cue against the new Mac's fire event after a pick`), 1 folded assertion (`listCurrent: null` at `test/eos.test.ts:779`), 6 tests restored from `966e76fe` in commit `2fe181a3` (with shared helpers), and 46 redundant/out-of-layer test blocks removed from `test/eos.test.ts` plus 1 removed from `test/fake-eos.test.ts`. Base-checkout execution oracle: not run (`git worktree add` excluded by non-Claude reviewer rules). Tautology shapes found: 0. Removal tests found: 0.

Analytically against `966e76fe`:
- Because `#412` / `#401` is a pure test-deduplication refactor with zero changes under `src/`, the newly written replacement test at `test/eos.test.ts:3647` passes at `966e76fe` by design while going red if `moveTo` in `src/server/eos.ts` breaks cue acknowledgement or lateness reporting on the newly picked Mac. None of the added or modified tests are tautologies or removal tests.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (156/156 files, 4111 passed, 7 skipped), and `npx playwright test e2e/eos.spec.ts e2e/lights.spec.ts e2e/lights-failover.spec.ts` (44 passed across WebKit and Chromium) are all green.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review start; all 5 commits are scoped to `setlist-controller#412`, use the GitHub noreply address, and carry clear single-purpose diffs.
- **Likely reviewer asks:** None beyond confirming the review doc itself if committed.

## Verdict

**Ready to open a PR as-is (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** No blockers or follow-up tickets required.
