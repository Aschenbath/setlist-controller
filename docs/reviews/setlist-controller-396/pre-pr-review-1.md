# Pre-PR review: setlist-controller#396 split ProPresenter and set-builder edit tests (adversarial)

**Branch:** `setlist-controller-396-split-propresenter-tests` vs `origin/main` (merge-base `a9f13b30e9d593c9cdfd0ec3aa45bb6acca4caf7`, "Merge pull request #395 from nick-vogel/setlist-controller-394-compute-wins")
**Reviewed at:** HEAD `3426aea9867f0e52513e08dcf3e6aa91ad1dfa2e` (`setlist-controller#396 Split the set edit tests into three files, the longest file left after the ProPresenter split`) + 0 files with uncommitted changes, 0 untracked files at start, 14 files total, +8701 / -8583
**Reviewed against:** `nick-vogel/setlist-controller#396`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Static checks and guards | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` | Pass (all four exited 0) |
| All 12 split test files in parallel | `pnpm exec vitest run` on all 9 `test/propresenter*.test.ts` (excluding `propresenter-adapter.test.ts`) and 3 `test/set-builder-edit{,-failures,-lights}.test.ts` files with JSON timing report | Pass (12 files, 488 passed, 0 failed, 0 skipped, 72.55 s wall time) |
| Related suites | `pnpm exec vitest run test/shard-plan.test.ts test/propresenter-adapter.test.ts test/set-builder-edit-cues.test.ts test/set-builder-edit-key.test.ts` | Pass (4 files, 65 passed, 0 failed, 40.82 s) |
| Attack 1: Exact test and helper preservation against `BASE` | Scripted comparison of all top-level `describe` blocks, `it` titles, and helper/constant lines between `git show a9f13b30:test/propresenter.test.ts` / `test/set-builder-edit.test.ts` and all 14 files at `HEAD` | **Held** |
| Attack 2: Parallel worker concurrency, critical-path reduction, and temp-folder leaks | Parallel Vitest run of all 12 split files (`maxWorkers: 4`), per-file timing measurement, and post-run inspection of `dist/` | **Held** |
| Attack 3: Harness module reuse under `--no-isolate` | `pnpm exec vitest run --no-isolate` on `test/propresenter-check.test.ts test/propresenter-buttons.test.ts` (76 tests) and `test/set-builder-edit-lights.test.ts test/set-builder-edit-failures.test.ts` (19 tests) | **Held** |
| Attack 4: Failure-path cleanup through `closeAfterEach` in both harnesses | Dedicated Vitest probe exercising `propresenter-harness.ts` (`setPro`, `newFolder`, `vi.spyOn`) and `set-builder-edit-harness.ts` (`createWorkspace`, `fakes`, `setRig`) cleanup between tests, plus grep verification that all 12 files call `closeAfterEach()` | **Held** |
| Attack 5: `rig.close()` rejection short-circuiting `closeAfterEach` | Source comparison of `test/propresenter-harness.ts:29-37` and `test/set-builder-edit-harness.ts:16-21` against `BASE` (`a9f13b30`) | **Cleared** |
| Attack 6: Vitest discovery, `pnpm test` excludes, and `ShardSequencer` partitioning | `pnpm exec vitest list` with `pnpm test`'s four `--exclude` patterns, plus direct execution of `ShardSequencer.shard()` across all 156 `pnpm test` files for 1, 2, and 6 shards | **Held** |
| Attack 7: Stale `test/shard-timings.json` weights after splitting | Executed `planShards()` on all 156 `pnpm test` files with `HEAD`'s `test/shard-timings.json` and compared planned vs CI-scaled real load on 2 and 6 shards, cross-checked against `scripts/shard-timings.mjs` and prior splits | **Held** |
| Attack 8: Cross-worker filesystem/port/binding edges (`chmod`, shared library, multi-calls, skip/only flags) | Grep and AST-like scan across all 14 changed files for `sharedLibrary`, `chmod`, `rename`, `newFolder`, `setPro`, `setRig`, variable shadowing, and `.only`/`.skip`/`.todo`/`.concurrent` | **Held** |
| Attack 9: Repo rules, public-repository guard, and commit hygiene | Verified `pnpm check:private --range origin/main..HEAD`, commit author/committer noreply addresses on `5f9b1e1c` and `3426aea9`, em-dash scan across added lines, and `.claude/rules/testing.md` | **Held** |

**Overall:** Both commits (`5f9b1e1c` splitting `test/propresenter.test.ts` into 9 files + `test/propresenter-harness.ts`, and `3426aea9` splitting `test/set-builder-edit.test.ts` into 3 files + `test/set-builder-edit-harness.ts`) held under every executed attack. Every `describe` block (18 ProPresenter, 9 set-builder-edit) and helper definition matches `BASE` (`a9f13b30`) modulo `closeAfterEach()`, `setRig`/`setPro`, and `rig!`/`pro!`; all 488 tests pass in parallel with zero leaked temp directories and pass under `--no-isolate`; and `ShardSequencer` partitions all 156 test files with zero drops or duplicates. No breaks were proved.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (exact test and helper preservation against `BASE`) - all 18 top-level ProPresenter `describe` blocks (387 `it`/`it.each` declarations) and all 9 top-level set-builder-edit `describe` blocks (35 `it` declarations) are 100% byte-identical to `a9f13b30` modulo `setRig`/`setPro` and `rig!`/`pro!`, zero top-level tests existed outside `describe`, and the only helper-line changes across both harnesses are wrapping `afterEach` in `closeAfterEach` and exporting `setRig`/`setPro`.
- held: Attack 2 (parallel worker concurrency, critical-path reduction, and temp-folder leaks) - all 12 split files passed concurrently under `maxWorkers: 4` (488 passed, 0 failed, 0 skipped in 72.55 s), leaving zero `dist/propresenter-*` or `dist/set-builder-*` folders behind; local timings show ProPresenter's longest file (`test/propresenter-lead.test.ts`, 27.2 s) is 5.5x shorter than the 9-file sum (148.3 s), and set-builder-edit's longest file (`test/set-builder-edit.test.ts`, 44.7 s) is 2.2x shorter than the 3-file sum (99.3 s).
- held: Attack 3 (harness reuse under `--no-isolate`) - `test/propresenter-check.test.ts` + `test/propresenter-buttons.test.ts` (2 files, 76 passed) and `test/set-builder-edit-lights.test.ts` + `test/set-builder-edit-failures.test.ts` (2 files, 19 passed) passed cleanly with shared harness module instances and no cross-file state bleed.
- held: Attack 4 (failure-path cleanup via `closeAfterEach`) - all 9 ProPresenter test files and all 3 set-builder-edit test files call `closeAfterEach()` at top level, and an executed 4-test Vitest probe confirmed `closeAfterEach()` closes fake servers (subsequent `fetch` to the closed port rejects), closes rigs, resets `rig`/`pro`/`folder`/`fakes`, restores `vi` mocks, and deletes temp directories in `dist/` before the next test runs.
- cleared: Attack 5 (`test/propresenter-harness.ts:29-37`, `test/set-builder-edit-harness.ts:16-21`) - a rejection from `rig.close()` would skip subsequent cleanup lines in `afterEach`, which is unchanged from `BASE` (`a9f13b30:test/propresenter.test.ts` and `a9f13b30:test/set-builder-edit.test.ts`) and not introduced or widened by the split.
- held: Attack 6 (Vitest discovery, `pnpm test` excludes, and `ShardSequencer` partitioning) - `vitest list` with `pnpm test`'s four `--exclude` flags discovered all 12 split test files and neither harness file; `ShardSequencer.shard()` partitioned all 156 `pnpm test` files with 0 missing and 0 duplicates across 1, 2, and 6 shards; and the 4 related suites (`shard-plan`, `propresenter-adapter`, `set-builder-edit-cues`, `set-builder-edit-key`) passed (65/65).
- held: Attack 7 (stale `test/shard-timings.json` weights after splitting) - `test/shard-timings.json` still lists `test/propresenter.test.ts` at 94.8 s and `test/set-builder-edit.test.ts` at 20.4 s while omitting the 10 new split files (which fall back to the 0.8 s median), causing `planShards` on 2 shards to place ~171.5 s vs ~232.8 s CI-scaled load instead of 202.2 s / 202.1 s; however, `ShardSequencer` runs all 156 files with zero drops, both shards still clear the 94.8 s single-file floor, and per `scripts/shard-timings.mjs:11-13`, prior splits (`6c4648e5`/`f6b67aa6`, `524f69fe`/`e83a6093`), and `#396` cause 4, `test/shard-timings.json` is refreshed from CI shard artifacts after a split runs on CI.
- held: Attack 8 (cross-worker filesystem/port/binding edges) - zero `sharedLibrary` usages exist in the 3 set-builder-edit files (every test copies from the read-only `SETLIST_GOLDEN_LIBRARY` into its own `mkdtemp` directory), every `chmod` restores permissions inside `.finally(...)`, every `startFakeProPresenter()` in `test/set-builder-edit-lights.test.ts` is pushed to `fakes`, no test calls `newFolder()` or `setPro()` twice without cleanup, and zero `.only`/`.skip`/`.todo`/`.concurrent` flags were introduced.
- held: Attack 9 (repo rules, public-repository guard, and commit hygiene) - `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, and `pnpm check:private --range origin/main..HEAD` all exited 0, both commits (`5f9b1e1c`, `3426aea9`) use the GitHub noreply address, no em-dashes appear in added lines, and the split complies with `.claude/rules/testing.md`.

## Verdict

**Ready to merge: no proven break (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).**
