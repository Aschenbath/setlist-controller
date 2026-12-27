# Pre-PR review: setlist-controller#396 shard tie rounding

**Branch:** `setlist-controller-396-shard-tie-rounding` vs `origin/main` (merge-base `b54883f764c683a5b37708a9c2eda238d49fa65a`, "Merge pull request #399 from nick-vogel/setlist-controller-396-six-shards")
**Reviewed at:** HEAD `62c6352c020c2aa17ff01c86daa2c91ba89d5737` (`setlist-controller#396 Add up shard times in whole milliseconds, so files recorded at 0 seconds spread over the shards`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total (`test/shard-plan.ts`, `test/shard-plan.test.ts`), +14 / -4
**Reviewed against:** `nick-vogel/setlist-controller#396`, `docs/reviews/setlist-controller-396/pre-pr-review-3.md` (Finding 1), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, and global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Static checks, config check, build, and private-terms guard | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build` | Pass (all five exited 0) |
| Shard planner unit suite | `pnpm exec vitest run test/shard-plan.test.ts` | Pass (1 file, 8/8 tests passed) |
| Prior review 3 repro proof (`Finding 1`) | `node docs/reviews/setlist-controller-396/repro/plan-shards-float-tie.mjs` | Pass (exit 0; all 156 active test files split `S1:20f(0z,105.5s) S2:28f(9z,105.4s) S3:27f(8z,105.4s) S4:27f(8z,105.4s) S5:27f(8z,105.4s) S6:27f(8z,105.4s)`, spread 1 across tied shards vs 41 on `$BASE`) |
| Phase 4.5 tautology audit (red at `$BASE`) | Extracted `git show b54883f7:test/shard-plan.ts` into a `mktemp -d` folder beside HEAD's `test/shard-plan.test.ts` and ran `pnpm exec vitest run shard-plan.test.ts --root "$TMP" --config "$TMP/vitest.config.mjs"` | Pass (7/8 passed, 1/8 failed: new test failed red at `$BASE` with `expected [ 5, 2 ] to deeply equal [ 4, 3 ]`; 0 tautology shapes, 0 removal tests) |
| Differential harness (`$BASE` vs `HEAD`) | Node harness importing `git show b54883f7:test/shard-plan.ts` and `HEAD`'s `test/shard-plan.ts` across 11 unaffected input cases (integer weights, median fallback, zeros, empty seconds, empty files, 1 shard, more shards than files, exact binary halves), all 100,001 tenth-of-a-second values (`0.0` to `10000.0`), and 100 random permutations of all 156 files in `test/shard-timings.json` | Pass (11/11 byte-identical, 0 rounding errors across `0.0..10000.0` s, 0/100 permutation mismatches; 156-file split improves from `60/20/19/19/19/19` on `$BASE` to `20/28/27/27/27/27` on `HEAD`) |
| `ShardSequencer` 6-shard integration | `pnpm exec vitest run --shard=1/6..6/6` across 6 fast zero-second test files (`test/advertise.test.ts`, `test/atem-switcher.test.ts`, `test/bar-grid.test.ts`, `test/battery.test.ts`, `test/chart-blocks.test.ts`, `test/chart-capo.test.ts`) | Pass (all 6 shards exited 0, 1 file per shard, 8/42/8/5/18/29 tests passed) |
| Whole-surface caller and rule audit | `git grep` for `shard-timings`, `planShards`, `ShardSequencer`, `timingsFromReport`, `mergeTimings`, plus line-by-line review of both changed files against global and repo rules | Pass (no missed call sites, comments load-bearing, noreply commit author/committer) |
| Full repo test suites (`pnpm test`, `test:contract`, `test:skill`, `test:scripts`, `test:e2e`) and full `$BASE` worktree checkout | Not run | Not run: diff touches only `test/shard-plan.ts` and `test/shard-plan.test.ts` (covered directly by unit, differential, and 6-shard sequencer runs), and non-Claude review runs avoid `git worktree add` (using `git show "$BASE":<path>` in `mktemp -d` instead). |

**Overall:** Commit `62c6352c` cleanly resolves Finding 1 from `pre-pr-review-3.md` by converting each file weight in `planShards` to integer milliseconds (`Math.round((seconds[file] ?? fallback) * 1000)`) and adding a targeted Vitest regression test (`0.3` vs `0.2 + 0.1` plus four `0`-second files) that fails red against `$BASE` (`[5, 2]` vs `[4, 3]`) and passes on `HEAD`. Differential checks confirm byte-identical behaviour on all unaffected inputs, zero rounding drift across every tenth from `0.0` to `10000.0` seconds, and even spread of all 41 zero-second files across the five 105.4 s CI shards (`20/28/27/27/27/27` files vs `60/20/19/19/19/19` on `$BASE`). No defects were found; the branch is ready to open a PR as-is.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `Math.round((seconds[file] ?? fallback) * 1000)` precision and overflow (`test/shard-plan.ts:16`) - `timingsFromReport` rounds every timing to a tenth of a second (`0.1` s = `100` ms), `test/shard-timings.json` has 0 non-tenth entries across all 156 files, all 100,001 tenths from `0.0` to `10000.0` s round to exact `k * 100` ms with 0 errors, and totals stay many orders of magnitude below `Number.MAX_SAFE_INTEGER`; sub-millisecond ties (< 0.5 ms) fall back to `byPath` and file count as documented in `pre-pr-review-3.md`.
- Fallback weight consistency (`test/shard-plan.ts:14,16`) - `fallback` is chosen from `recorded` (or `0`) in seconds and goes through the same `weight(file)` conversion as recorded entries, so unrecorded files accumulate exact integer milliseconds identically to recorded files.
- Comment hygiene (`test/shard-plan.ts:15,20` and `test/shard-plan.test.ts:50`) - `test/shard-plan.ts:15` is load-bearing under `comments-must-be-load-bearing` (deleting it invites a later reader to remove `* 1000` because inputs are seconds), `test/shard-plan.ts:20` remains accurate, and `test/shard-plan.test.ts:50` explains why `0.3`, `0.2`, `0.1` specifically trigger IEEE-754 float drift.
- Whole-surface callers (`test/shard-sequencer.ts:14`, `scripts/shard-timings.mjs:18`, `vitest.config.ts:10`) - `git grep` confirmed `planShards` is the sole shard packer and its signature/return shape is unchanged; `timingsFromReport` and `mergeTimings` do not accumulate sums and require no change.
- Stale label `"HEAD (146 files):"` in `docs/reviews/setlist-controller-396/repro/plan-shards-float-tie.mjs:29` - untouched historical repro script from `pre-pr-review-3.md` (before PR #397 merged the 10 split files); the script still runs cleanly and proves spread `<= 1` across all 156 active files on `HEAD`.
- Public-repository and commit hygiene (`62c6352c`) - author and committer use `139508085+nick-vogel@users.noreply.github.com`, `pnpm check:private --range origin/main..HEAD` exited 0, and commit message and comments contain no private terms or em-dashes.

## Minor / nits

None.

## Test quality

tests added: 1 · green against `$BASE` (assert nothing new): 0 · tautology shapes found: 0

- `test/shard-plan.test.ts:49` (`spreads files recorded at 0 seconds over shards whose tenths add up to the same total`) - Verified red against `$BASE` (`b54883f7`) in Vitest (`expected [ 5, 2 ] to deeply equal [ 4, 3 ]`) and green on `HEAD` (`62c6352c`). States a clear rule (`tests-state-a-rule`), asserts on a literal expected output rather than recomputing via production helpers, mocks nothing, is not call-shaped, is not a removal test, and covers decimal tenth drift that the prior all-zero test (`test/shard-plan.test.ts:43`) could not catch.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build`, and `pnpm exec vitest run test/shard-plan.test.ts` all passed. CI will run all 6 shards of the full suite plus `static` and `extra`.
- **Commit hygiene:** Single clean commit `62c6352c` on `setlist-controller-396-shard-tie-rounding` with noreply author/committer and zero stray files.
- **Likely reviewer asks:** Reference `pre-pr-review-3.md` Finding 1 in the PR body and scope any shard-balance numbers to the current 156-file `test/shard-timings.json` set (`20/28/27/27/27/27` files across shards 1-6 vs `60/20/19/19/19/19` on `origin/main`).

## Verdict

**Ready to open PR as-is: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW.**

- **Prior-review closure (`pre-pr-review-3.md`):** 1 of 1 finding fully fixed (Finding 1, `test/shard-plan.ts` floating-point tie-break drift), 0 left open, 0 resolved by comment/doc edit only.
