# Pre-PR review: setlist-controller#396 shard tie rounding (adversarial)

**Branch:** `setlist-controller-396-shard-tie-rounding` vs `origin/main` (merge-base `b54883f764c683a5b37708a9c2eda238d49fa65a`, "Merge pull request #399 from nick-vogel/setlist-controller-396-six-shards")
**Reviewed at:** HEAD `62c6352c020c2aa17ff01c86daa2c91ba89d5737` (`setlist-controller#396 Add up shard times in whole milliseconds, so files recorded at 0 seconds spread over the shards`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total (`test/shard-plan.ts`, `test/shard-plan.test.ts`), +14 / -4
**Reviewed against:** `nick-vogel/setlist-controller#396`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/tests-can-go-red.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Shard plan unit suite | `pnpm exec vitest run test/shard-plan.test.ts` | Pass (1 file, 8 tests passed) |
| Static checks, build, and private-terms guard | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm build`, `pnpm check:private --range origin/main..HEAD` | Pass (all five exited 0) |
| Attack 1: Real 156-file suite 6-shard balance on `HEAD` vs `BASE` | Executed `planShards` on all 156 `pnpm test` files listed by `vitest list --filesOnly` with `test/shard-timings.json` against `BASE` (`b54883f7`) and `HEAD` (`62c6352c`) | **Held** |
| Attack 2: Exactness of `Math.round(x * 1000)` across tenths and necessity of `Math.round` | Exhaustive Node sweep over all 1,000,001 tenths (`0.0` to `100000.0`) checking `Math.round((t / 10) * 1000) === t * 100`, plus unrounded `(t / 10) * 1000` and `(t / 100) * 1000` checks | **Held** |
| Attack 3: Edge inputs (`planShards` boundary, non-finite, immutability, and Unicode values) | Node harness driving `HEAD` and `BASE` `planShards` with empty `files`, `count = 1`, `count > files.length`, `count = 0`, `-0`, negative weights, `NaN`, `Infinity`, `1e12 s`, sub-ms weights, duplicate paths, `Object.freeze` inputs, and Unicode paths | **Held** |
| Attack 4: Concurrency and cross-runner permutation determinism | 200 shuffled input-order permutations of all 156 real test files through `planShards(..., 6)`, plus direct `ShardSequencer.shard()` calls across `1/6..6/6` (156 main files) and `1/2..2/2` (3 skill files) | **Held** |
| Attack 5: Failure paths (unrecorded median fallback, empty timings, opposite-direction float drift) | Node harness testing `0.7 + 0.1 < 0.8` with zero-second files on `BASE` vs `HEAD`, unrecorded files inheriting median `0.2` alongside `0.1`/`0.3`, and empty `{}` timings | **Held** |
| Attack 6: Caller contracts and Vitest CLI 6-shard integration | `git grep` for all `planShards` / `shard-plan` callers plus real `pnpm exec vitest run --shard=1/6..6/6` and `node scripts/shard-timings.mjs` across 12 fast test files | **Held** |
| Attack 7: Differential parity against `BASE` across binary-exact and tenth-second matrices | Differential Node harness comparing `BASE` (`b54883f7`) and `HEAD` (`62c6352c`) across 200 random trials of binary-exact `0.25 s` weights and 200 random trials of tenth-second weights with zero-second files | **Held** |
| Attack 8: Ticket promises, red-to-green audit of the new test, comment hygiene, and public-repo rules | Executed `test/shard-plan.test.ts:49-56`'s scenario against `BASE` (`b54883f7`) vs `HEAD` (`62c6352c`), audited comments against `comments-must-be-load-bearing`, and verified noreply commit metadata and `pnpm check:private` | **Held** |

**Overall:** Commit `62c6352c` (`test/shard-plan.ts:15-25`, `test/shard-plan.test.ts:49-56`) held under all eight executed attacks. Switching `planShards` to accumulate exact integer milliseconds via `Math.round((seconds[file] ?? fallback) * 1000)` eliminates IEEE-754 tenth-second drift on all 156 real test files (spreading all 41 zero-second files `9/8/8/8/8` across the five `105.4 s` shards instead of piling all 41 onto Shard 1), preserves byte-for-byte parity with `BASE` on binary-exact weights and the unrecorded skill suite, passes real Vitest 5 6-shard execution, and adds a non-tautological regression test proved red on `BASE` (`[5, 2]`) and green on `HEAD` (`[4, 3]`). No breaks were proved.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (real 156-file suite 6-shard balance on `HEAD` vs `BASE`) - `vitest list --filesOnly` matched `test/shard-timings.json` 156-for-156 (0 missing, 0 extra); on `BASE` (`b54883f7`), float drift dumped all 41 zero-second files onto Shard 1 (`S1:60f(41z,105.4s) S2:20f(0z,105.5s) S3:19f(0z,105.4s) S4:19f(0z,105.4s) S5:19f(0z,105.4s) S6:19f(0z,105.4s)`), while `HEAD` (`62c6352c`) partitions all 156 files disjointly and spreads the 41 zero-second files evenly across the five tied `105.4 s` shards (`S1:20f(0z,105.5s) S2:28f(9z,105.4s) S3:27f(8z,105.4s) S4:27f(8z,105.4s) S5:27f(8z,105.4s) S6:27f(8z,105.4s)`).
- held: Attack 2 (exactness of `Math.round(x * 1000)` across tenths) - all 1,000,001 tenths from `0.0` to `100000.0` satisfied `Math.round((t / 10) * 1000) === t * 100` with 0 mismatches; dropping `Math.round` fails on 1,569 tenths in `0.0..10000.0` and 1,175 hundredths in `0.00..1000.00`, confirming `Math.round` is load-bearing.
- held: Attack 3 (edge inputs, immutability, and Unicode sorting) - `planShards` handled `files = []` (6 empty shards), `count = 1`, `count > files.length` (trailing empty shards), `-0`, `1e12 s` weights, duplicate paths, frozen `files` and `seconds` (no mutation), and Unicode paths (`Array.prototype.sort()` matched `byPath` UTF-16 order); `count = 0` with non-empty `files` throws `Reduce of empty array with no initial value` identically to `BASE` and is unreachable through Vitest's `--shard` option; `NaN`, `Infinity`, and negative weights behave identically to `BASE` and cannot arise from `timingsFromReport` / `test/shard-timings.json`; sub-millisecond differences (`0.0001..0.0004`) collapse to `0 ms` as expected because `timingsFromReport` records tenths (`100 ms` steps).
- held: Attack 4 (concurrency and cross-runner permutation determinism) - 200/200 random shuffles of all 156 real test files produced the exact same 6-shard partition; direct `ShardSequencer.shard()` calls across `1/6..6/6` partitioned all 156 main files disjointly (156 total, 156 unique) matching `planShards`, and `ShardSequencer.shard()` across `1/2..2/2` on the 3 `test/build-set-skill*.test.ts` files matched `BASE` identically (`[["test/build-set-skill-examples.test.ts","test/build-set-skill.test.ts"],["test/build-set-skill-quotes.test.ts"]]`).
- held: Attack 5 (failure paths: fallback weights, empty timings, opposite-direction float drift) - under opposite-direction drift (`0.7 + 0.1 = 0.7999999999999999 < 0.8` plus 4 zero-second files), `BASE` skewed `[1, 6]` whereas `HEAD` spread `[4, 3]`; unrecorded files inheriting median `0.2` alongside `0.1` and `0.3` and empty `{}` timings both converted cleanly to whole milliseconds with no float drift.
- held: Attack 6 (caller contracts and Vitest CLI 6-shard integration) - `git grep` confirmed `test/shard-sequencer.ts:14` and `test/shard-plan.test.ts` are the sole callers of `planShards`; the signature and sorted `string[][]` return shape are unchanged, and running `pnpm exec vitest run --shard=1/6..6/6` plus `node scripts/shard-timings.mjs` over 12 fast test files passed all 6 shards with disjoint counts `[1, 1, 1, 1, 4, 4]` (12 total, 12 unique).
- held: Attack 7 (differential parity against `BASE`) - across 200 random trials with binary-exact `0.25 s` weights (including 15% unrecorded files), `HEAD` matched `BASE` in 200/200 trials (0 mismatches); across 200 random trials with tenth-second weights and 35% zero-second files, `HEAD` reduced tied-shard file-count spread in 73/200 trials and worsened it in 0/200 trials.
- held: Attack 8 (ticket promises, red-to-green test audit, comment hygiene, public-repo rules) - the new test at `test/shard-plan.test.ts:49-56` fails against `BASE` (`[5, 2]` vs expected `[4, 3]`) and passes on `HEAD` (`[4, 3]`), runs in `0 ms` with no filesystem churn or mocks, its comment and `test/shard-plan.ts:15` both state why rather than what, commit `62c6352c` uses Nick's GitHub noreply address, and `pnpm check:private --range origin/main..HEAD` exited 0.

## Verdict

**No proven break (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).** Ready to merge.
