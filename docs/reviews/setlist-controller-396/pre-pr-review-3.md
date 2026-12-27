# Pre-PR review: setlist-controller#396 six shards (adversarial)

**Branch:** `setlist-controller-396-six-shards` vs `origin/main` (merge-base `a9f13b30e9d593c9cdfd0ec3aa45bb6acca4caf7`, "Merge pull request #395 from nick-vogel/setlist-controller-394-compute-wins")
**Reviewed at:** HEAD `4a41010340aa36bfb3b947b9a59d873d0a921eb8` (`setlist-controller#396 Run the suite in six shards, split by the seconds measured on CI today`) + 0 files with uncommitted changes, 0 untracked files at start, 2 files total, +143 / -121
**Reviewed against:** `nick-vogel/setlist-controller#396`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `docs/merge-rules.md`, `~/.claude/rules/measured-claims.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Lint, typecheck, config check, private-terms guard, and shard planner suite | `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm exec vitest run test/shard-plan.test.ts` | Pass (all exited 0; 7/7 tests in `test/shard-plan.test.ts` passed) |
| Attack 1: 6-shard partition completeness and CI artifact verification | Downloaded `shard-timings-1..6` from CI run `52161099381` on `4a410103` and checked exact union/disjointness against all 146 active test files on disk and against `planShards(..., 6)`; also ran `pnpm exec vitest run --shard=1/6..6/6` + `scripts/shard-timings.mjs` end-to-end on 12 fast test files | **Held** |
| Attack 2: `planShards` floating-point tie-break collapse under 6 shards and `test/shard-timings.json` | Executed `node docs/reviews/setlist-controller-396/repro/plan-shards-float-tie.mjs` on `HEAD` (146 files) and on all 156 files in `test/shard-timings.json` (`#397` merged), plus measured real Vitest wall time of the 39 non-macOS zero-second files vs 7 of them | **Broke** (Confirmed Issue 1, LOW) |
| Attack 3: `test/shard-timings.json` JSON integrity, duplicate keys, sort order, value bounds, and `.0` float literals | Raw-line key scan, `JSON.parse`, `ShardSequencer`, and `scripts/shard-timings.mjs` round-trip check across all 156 entries | **Held** |
| Attack 4: Merge-order independence with 10 unmerged `#397` entries and under-weighted unsplit files | Executed `planShards` on `HEAD` (146 files), inspected CI run `52161099381` shard wall times, checked `BaseSequencer.sort()` file-size fallback, and verified 1-to-1 file match against `git merge-tree HEAD origin/setlist-controller-396-split-propresenter-tests` | **Held** |
| Attack 5: Concurrency, cross-runner permutation determinism, 6-shard artifact merge, and sibling-branch mergeability | Executed 100 shuffled file-order permutations of both 146-file (`HEAD`) and 156-file (`#397`) inputs through `planShards(..., 6)`, verified `mergeTimings` across all 6 CI artifacts, and ran `git merge-tree` against sibling `#397`, `#398`, and `#400` branches | **Held** |
| Attack 6: `.github/workflows/ci.yml` YAML validity, `fail-fast: false`, and `check` job failure gate | Parsed `.github/workflows/ci.yml` and the `#398 + #399` merged workflow with `ruby -ryaml`, verified matrix/artifact expressions, and checked the active `main` ruleset check name against `docs/merge-rules.md` | **Held** |
| Attack 7: Repo-wide caller contract for shard count and `test/shard-timings.json` | `git grep` across the repo (excluding `docs/reviews/`) for `shard-timings.json`, `shard-plan`, `shard-sequencer`, `ci.yml`, `matrix.shard`, and hardcoded shard counts | **Held** |
| Attack 8: `#396` acceptance criteria, `ci.yml` comment accuracy, `public-repository.md`, and `measured-claims.md` | Ran `pnpm check:private --range origin/main..HEAD` and `pnpm check:private --stdin` on PR #399 title and body, checked commit author/committer noreply address, checked PR #398 `contract tests` CI timing (~32 s test step), and verified PR #399 measured claims and risk | **Held** |

**Overall:** The 6-shard CI matrix in `.github/workflows/ci.yml` and the refreshed timings in `test/shard-timings.json` partition all 146 current test files (and all 156 files once `#397` merges) disjointly with no dropped tests, merge cleanly with the three sibling `#396` branches, and preserve the required `Lint, type check, test and build` gate. One pre-existing floating-point tie-break bug in `test/shard-plan.ts` is widened by the move to 6 shards and the new timings: decimal tenth accumulation prevents `shard.seconds === best.seconds` from firing on equal-duration shards, dumping all 41 zero-second files onto Shard 1 (60 files vs 19-20) once `#397` merges and skewing `HEAD` into 17/17 vs 32/31/31 across five shards tied at 81.3 s. No tests fail or are skipped, and the branch still beats `#396`'s speed target, so this is a LOW follow-up rather than a merge blocker.

## Confirmed Issues

### 1. Floating-point drift in `planShards` defeats equal-seconds tie-breaking and piles all 41 zero-second files onto one shard - LOW
- **Location:** `test/shard-plan.ts:17-24` (exposed by `.github/workflows/ci.yml:40` and `test/shard-timings.json:1-158`)
- **Attribution:** Pre-existing, exposed. `git show origin/main:test/shard-plan.ts` shows `shard.seconds < best.seconds || (shard.seconds === best.seconds && shard.files.length < best.files.length)` and `lightest.seconds += weight(file)` were already on `origin/main` (0 matches in `git log -S'shard.seconds === best.seconds' origin/main..HEAD`). On `origin/main` (2 shards), Shard 1 already absorbed all 41 zero-second files (90 vs 56 files, 1.61x ratio) behind the 130 s `test/propresenter.test.ts` floor. Switching to 6 shards with the refreshed `test/shard-timings.json` widens the file-count skew on the target 156-file suite to 60 vs 19-20 files (3.16x ratio) right on Shard 1, which already holds the slowest remaining file (`test/set-builder-plan.test.ts`, 33.2 s) once `#397` merges.
- **Real-world trigger:** Deterministic on every CI push. On `HEAD` (146 files, 6 shards), Shards 1, 2, 3, 4, and 6 all sum to exact `81.3 s`, yet float drift gives Shards 1 and 2 `81.300000000000011` (0 zero-second files, 17 files each) while Shards 3, 4, and 6 get `81.299999999999997` (15, 13, and 13 zero-second files, 31-32 files each). Once `#397` merges (all 156 files in `test/shard-timings.json`), Shards 1, 3, 4, 5, and 6 all sum to exact `105.4 s`, yet Shard 1 lands at `105.39999999999999` vs `105.40000000000001`/`105.40000000000002` and absorbs all 41 zero-second files (60 files total vs 19-20 on Shards 2-6). Rated LOW because no test is dropped or misreported and CI already meets `#396`'s speed target (73 s median < 87 s); the impact is unnecessary Vitest file startup/transform overhead on Shard 1 (+5.64 s measured locally for 39 vs 7 non-macOS zero-second files, or +51.5 s if sharded on macOS where `test/install-secrets.test.ts` and `test/install-config.test.ts` are not skipped).

**Evidence** - `test/shard-plan.ts:14-25`:
```ts
  const fallback = recorded[Math.floor(recorded.length / 2)] ?? 0;
  const weight = (file: string) => seconds[file] ?? fallback;
  const order = [...files].sort((a, b) => weight(b) - weight(a) || byPath(a, b));
  const shards = Array.from({ length: count }, () => ({ seconds: 0, files: [] as string[] }));
  for (const file of order) {
    // At equal seconds the shard with fewer files takes it, so files recorded at 0 seconds still spread.
    const lightest = shards.reduce((best, shard) =>
      shard.seconds < best.seconds || (shard.seconds === best.seconds && shard.files.length < best.files.length) ? shard : best,
    );
    lightest.files.push(file);
    lightest.seconds += weight(file);
  }
```

**Failure mode** - Decimal tenth weights from `test/shard-timings.json` (produced by `timingsFromReport` as `Math.round(ms / 100) / 10`) accumulate binary IEEE-754 rounding error (`+/- 1e-14`), so mathematically tied shards compare unequal (`<` instead of `===`) and `shard.files.length < best.files.length` never fires. Running `node docs/reviews/setlist-controller-396/repro/plan-shards-float-tie.mjs` prints:
- `HEAD (146 files): S1:17f(0z,81.3s) S2:17f(0z,81.3s) S3:32f(15z,81.3s) S4:31f(13z,81.3s) S5:18f(0z,81.4s) S6:31f(13z,81.3s)` (spread 15 across shards tied at 81.3 s)
- `All timings keys (156 files, with #397): S1:60f(41z,105.4s) S2:20f(0z,105.5s) S3:19f(0z,105.4s) S4:19f(0z,105.4s) S5:19f(0z,105.4s) S6:19f(0z,105.4s)` (spread 41 across shards tied at 105.4 s)

**Recommended fix** - Accumulate shard totals in exact integer milliseconds (`Math.round((seconds[file] ?? fallback) * 1000)`) in `test/shard-plan.ts`:
```diff
-  const weight = (file: string) => seconds[file] ?? fallback;
+  const weight = (file: string) => Math.round((seconds[file] ?? fallback) * 1000);
   const order = [...files].sort((a, b) => weight(b) - weight(a) || byPath(a, b));
-  const shards = Array.from({ length: count }, () => ({ seconds: 0, files: [] as string[] }));
+  const shards = Array.from({ length: count }, () => ({ ms: 0, files: [] as string[] }));
   for (const file of order) {
-    // At equal seconds the shard with fewer files takes it, so files recorded at 0 seconds still spread.
     const lightest = shards.reduce((best, shard) =>
-      shard.seconds < best.seconds || (shard.seconds === best.seconds && shard.files.length < best.files.length) ? shard : best,
+      shard.ms < best.ms || (shard.ms === best.ms && shard.files.length < best.files.length) ? shard : best,
     );
     lightest.files.push(file);
-    lightest.seconds += weight(file);
+    lightest.ms += weight(file);
   }
```
(Keep the existing comment line above `const lightest` in `test/shard-plan.ts:19` as-is; it is omitted from the diff only to follow zero-comment diff hygiene.)

**Remediation brief**
- **Design intent:** `planShards` partitions test file paths deterministically across `count` shards using longest-processing-time-first greedy bin packing over recorded seconds from `test/shard-timings.json` (which `timingsFromReport` rounds to tenths of a second). Every CI shard computes the same split independently, so exact integer accumulation preserves deterministic tie-breaking by file count when two shards have equal total seconds (especially once all 0.0 s files are placed). Known limit of integer-millisecond scaling: synthetic timings differing by less than 0.5 ms collapse into a tie and fall back to `byPath` / file-count order, which is harmless for shard planning, and totals stay many orders of magnitude below `Number.MAX_SAFE_INTEGER`.
- **Full surface:** `test/shard-plan.ts:14-25` (the sole greedy packer), `test/shard-plan.test.ts:44-48` (add a regression test with decimal tenths such as `0.1`/`0.2`/`0.3` plus zero-second files so floating-point tie-break drift stays covered). `test/shard-sequencer.ts:14` calls `planShards` directly and needs no change.
- **Must preserve:** All 7 existing tests in `test/shard-plan.test.ts` (longest-first assignment, disjoint complete partition for counts `[1, 2, 3, 6, 23]`, input-order invariance, median fallback for unrecorded files, equal-seconds spread by file count, `timingsFromReport`, and `mergeTimings`), the `planShards(files, seconds, count)` signature and sorted-per-shard return shape, and Vitest 5 `ShardSequencer` partitioning across `--shard=1/6..6/6`.
- **Do not touch:** `.github/workflows/ci.yml` (verified in Attacks 1, 5, 6, 7, 8) and `test/shard-timings.json` (verified in Attacks 3 and 4; its 10 `#397` entries and `.0` float literals are harmless and intentional).
- **Proof:** `node docs/reviews/setlist-controller-396/repro/plan-shards-float-tie.mjs` fails on `HEAD` with exit code 1 (`spread=15` on `HEAD`, `spread=41` on the 156-file set) and must exit 0 after the fix (`HEAD`: `S1:18f(0z,81.4s) S2:26f(9z,81.3s) S3:26f(9z,81.3s) S4:26f(9z,81.3s) S5:25f(7z,81.3s) S6:25f(7z,81.3s)`; 156 files: `S1:20f(0z,105.5s) S2:28f(9z,105.4s) S3:27f(8z,105.4s) S4:27f(8z,105.4s) S5:27f(8z,105.4s) S6:27f(8z,105.4s)`), alongside `pnpm exec vitest run test/shard-plan.test.ts`.

## Reviewed and Dismissed

- held: Attack 1 (6-shard partition completeness and CI artifact verification) - CI run `52161099381` on `4a410103` ran all 146 active test files across Shards 1..6 (`17, 17, 32, 31, 18, 31`; total 146, unique 146, 0 missing, 0 duplicated, every shard matched `planShards`), and local Vitest 5 `--shard=1/6..6/6` + `scripts/shard-timings.mjs` partitioned 12 fast test files cleanly (`[2, 2, 2, 2, 2, 2]`, merged unique 12).
- held: Attack 3 (`test/shard-timings.json` JSON integrity and `.0` float literals) - 156 raw key lines, 0 duplicate keys, 0 negative/non-finite values, lexicographically sorted by `byPath`, trailing newline present; the 50 integer-valued entries written as `.0` (such as `0.0` and `10.0`) parse identically via `JSON.parse` (`Object.is(JSON.parse("0.0"), 0) === true`), pass `eslint` and `tsc`, and round-trip cleanly through `scripts/shard-timings.mjs`.
- held: Attack 4 (merge-order independence with 10 unmerged `#397` entries and under-weighted unsplit files) - `planShards` iterates `files` rather than `Object.keys(seconds)`, so the 10 `#397` keys are ignored on `HEAD` and match the merged `HEAD + origin/setlist-controller-396-split-propresenter-tests` test tree 156-for-156 (0 missing, 0 extra); `BaseSequencer.sort()` schedules uncached files by file size descending so `test/propresenter.test.ts` still starts first on Shard 1, and CI run `52161099381` finished Shard 1 in 150 s total (135 s test step, vs 152 s on `extra` and 174 s baseline median).
- held: Attack 5 (concurrency, permutation determinism, 6-shard artifact merge, and sibling-branch mergeability) - 0/200 permutation mismatches across 100 shuffles each of the 146-file and 156-file lists, distinct artifact names `shard-timings-1..6` merged cleanly via `mergeTimings`, and `git merge-tree` merged cleanly with sibling `#397`, `#398`, and `#400` with valid YAML on the `#398 + #399` merged workflow.
- held: Attack 6 (`.github/workflows/ci.yml` YAML validity, `fail-fast: false`, and `check` job failure gate) - `ruby -ryaml` parsed `.github/workflows/ci.yml` cleanly with `matrix.shard = [1, 2, 3, 4, 5, 6]`, `fail-fast: false`, `check.needs = ["test", "static", "extra"]`, and `check.name = "Lint, type check, test and build"` matching `docs/merge-rules.md` and the active `main` ruleset; `check` runs under `always()` and fails unless `needs.test.result == "success"`.
- held: Attack 7 (repo-wide caller contract for shard count and `test/shard-timings.json`) - `git grep` confirmed `test/shard-sequencer.ts` and `scripts/shard-timings.mjs` are the sole consumers of `test/shard-timings.json`, no script or doc hardcodes 2 shards, and `vitest.config.ts` stays consistent.
- held: Attack 8 (`#396` promises, `ci.yml` comment accuracy, `public-repository.md`, and `measured-claims.md`) - `pnpm check:private --range origin/main..HEAD` and `pnpm check:private --stdin` on PR #399's title and body exited 0, commit `4a410103` author/committer use the GitHub noreply email, PR #398's `contract tests` CI job ran in 44 s total (~32 s test step, matching `ci.yml:23`), and PR #399 states its measured savings, scope, and risk per `#396` and `measured-claims.md`.

## Verdict

**Ready to merge with follow-ups: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW.** No merge blockers; Finding 1 (`test/shard-plan.ts` floating-point tie-break drift) is a pre-existing, exposed LOW follow-up.
