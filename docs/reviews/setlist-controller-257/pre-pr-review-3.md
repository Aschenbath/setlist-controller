# Pre-PR review: setlist-controller#257 The seed never replaces a SOPS file made while it runs (adversarial)

**Branch:** `setlist-controller-257-seed-never-overwrites` vs `origin/main` (merge-base `37b47bf02e45d0c3c1aba2543605e2a6f2330b57`, Merge pull request #391 from nick-vogel/setlist-controller-254-install-secrets-writer)
**Reviewed at:** HEAD `f5d4ee6f5c7573da1a332bebca4611f87a8e5310` (setlist-controller#257 pre-PR review 2), working tree clean; 6 files total (+426 / -8), surface files: `src/install/seed-secrets.ts`, `test/seed-secrets.test.ts`, `docs/install.md` (plus 3 prior review artifacts under `docs/reviews/setlist-controller-257/`)
**Reviewed against:** `nick-vogel/setlist-controller#257`, `nick-vogel/setlist-controller#258`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Seed test suite | `pnpm exec vitest run test/seed-secrets.test.ts` | Passed (23/23) |
| Typecheck | `pnpm typecheck` | Passed |
| Lint | `pnpm lint` | Passed |
| Stage config check | `pnpm check:config` | Passed |
| Public repository check | `pnpm check:private --range origin/main..HEAD` | Passed |
| Attack 1: Real `pnpm secrets:seed --help`, `-h`, and `-- --help` | Executed via `pnpm` in an isolated `mktemp -d` rig with fake `HOME`, fake `SOPS_ENV_DIR`, and fake `sops` first on `PATH` | Held: `pnpm` 10.13.1 forwards all three to `seed-secrets.ts`, which prints `USAGE`, exits 0, runs no `sops`, and writes nothing |
| Attack 2: Real `pnpm secrets:seed` with `--dry-run`, `--version`, `-v`, `-- <fake-secret>`, and `<fake-secret>` | Executed via `pnpm` in an isolated temp rig with fake `sops` | Held: all five exit 2, refuse with usage, run no `sops`, write nothing, and `seed-secrets.ts` prints no argument to stdout or stderr |
| Attack 3: Bare `--` and repeated `-- --` (`pnpm secrets:seed --`, `node src/install/seed-secrets.ts --`, `node src/install/seed-secrets.ts -- --`) | Executed in an isolated temp rig with fake `sops` | Held (with note on manufactured `-- --`): `pnpm secrets:seed --` is pnpm's zero-argument separator and seeds as expected; `-- --` is also stripped by `.filter((arg) => arg !== '--')`, which has no plausible user path |
| Attack 4: Mixed unknown arguments with `--help` or `-h` (`--dry-run --help`, `--help extra`, `<fake-secret> -h`) | Executed via `node src/install/seed-secrets.ts` in an isolated temp rig | Held: all three print `USAGE`, exit 0, run no `sops`, write nothing, and never echo the argument |
| Attack 5: Two concurrent `seed-secrets` processes racing against an empty `SOPS_ENV_DIR` | Spawned two parallel `node src/install/seed-secrets.ts` processes with a fake `sops` that sleeps 0.2s after writing `--output` | Held: one process exited 0 (`Wrote ...`), the other exited 1 with the `exists already` error, `local.env` held the winner's intact content, and zero temporary files remained |
| Attack 6: Dangling symlink at `setlist-controller/local.env` | Created `local.env -> nonexistent-target` before running `seed-secrets` in an isolated temp rig | Held: `existsSync` misses the dangling symlink and runs `sops` once, then `link()` fails with `EEXIST`, deletes the temp file, exits 1 with `exists already`, and preserves the symlink untouched |
| Attack 7: `SIGINT` sent to `seed-secrets` while `sops` holds an open `--output` temp file | Spawned `seed-secrets` with a fake `sops` that creates `$OUT` and sleeps, then sent `SIGINT` to the `seed-secrets` PID | Held (cleared against real `sops` behavior): synthetic slow-write fake leaves `local.env.<pid>.<hex>`, but real `sops` opens `--output` only after encryption completes in memory (`cmd/sops/main.go`), leaving only a sub-millisecond window containing ciphertext with `local.env` untouched |
| Attack 8: `sops` killed by `SIGKILL` after writing partial `--output` | Fake `sops` wrote partial bytes to `$OUT` and sent `kill -9 $$` | Held: `close` resolved `exit ?? 1` to 1, `rm` deleted the temp file, stderr printed `sops encrypt failed, so ... was not written.`, exit 1, directory left empty |
| Attack 9: `sops` exits 7 after writing partial `--output` and `rm` fails on an append-only (`uappend`) folder | Fake `sops` wrote partial bytes to `$OUT`, ran `/usr/bin/chflags uappend` on `setlist-controller/`, and exited 7 | Held on behavior (wording nit only under compound fault): exit 7, `local.env` not written, leftover temp path printed with "Delete it by hand."; stderr calls it "a second encrypted copy" even though `local.env` was not written, reachable only under compound `uappend` plus `sops` write failure |
| Attack 10: `SOPS_ENV_DIR` path containing spaces (`my envs`) | Executed `seed-secrets` with `SOPS_ENV_DIR="$TMP/a10/my envs"` and fake `sops` | Held: exit 0, `local.env` written cleanly, no temporary files left |
| Attack 11: Non-executable `sops` (`EACCES`) and `setlist-controller` pre-existing as a regular file | Tested `chmod 644` fake `sops` on `PATH` and a regular file at `envs/setlist-controller` | Held / pre-existing: non-executable `sops` fails cleanly with exit 1 (`Could not run sops: spawn sops EACCES. Nothing was seeded.`); regular file at `setlist-controller` throws an unhandled `mkdir` `EEXIST` from pre-existing line 69 (`37b47bf0`) with no user path |
| Attack 12: Edge argument forms (`""`, `"-help"`, `"--no-help"`) | Executed via `node src/install/seed-secrets.ts` in an isolated temp rig | Held: all three exit 2 with `The seed takes no arguments, so nothing was seeded.`, run no `sops`, and write nothing |

**Overall:** All twelve adversarial attacks against `src/install/seed-secrets.ts`, its `pnpm secrets:seed` wrapper, its concurrency and failure paths, and `docs/install.md` held without producing a proven break. Atomic placement via `link()` with a per-run temp file prevents overwriting an existing or concurrently created `setlist-controller/local.env` and cleans up after failed or killed `sops` runs. Argument handling via real `pnpm` and direct `node` reliably prints usage on `--help`/`-h` and refuses every other argument without running `sops` or echoing values.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (`pnpm secrets:seed --help`, `-h`, `-- --help` via real `pnpm` 10.13.1 in temp rig) all forwarded to `seed-secrets.ts`, printed `USAGE`, exited 0, ran no `sops`, and wrote nothing.
- held: Attack 2 (`pnpm secrets:seed --dry-run`, `--version`, `-v`, `-- <fake-secret>`, `<fake-secret>` via real `pnpm` in temp rig) all exited 2 with usage, ran no `sops`, wrote nothing, and `seed-secrets.ts` printed none of the passed arguments.
- held: Attack 3 (`pnpm secrets:seed --` and `node src/install/seed-secrets.ts -- --`) treats `--` as pnpm's empty argument separator (`src/install/seed-secrets.ts:31`); while `.filter((arg) => arg !== '--')` also drops a repeated `-- --`, that input is manufactured with no plausible user path.
- held: Attack 4 (`--dry-run --help`, `--help extra`, `<fake-secret> -h` via `node src/install/seed-secrets.ts`) printed `USAGE`, exited 0, seeded nothing, and echoed no argument.
- held: Attack 5 (two parallel `node src/install/seed-secrets.ts` processes racing on the same empty `SOPS_ENV_DIR` with a 0.2s fake `sops`) produced one exit 0, one exit 1 (`exists already`), intact `local.env`, and zero leftover temporary files.
- held: Attack 6 (dangling symlink at `setlist-controller/local.env`) preserved the symlink untouched, removed the temporary file, and exited 1 with `exists already` via `link()` returning `EEXIST`, even though `existsSync` (`src/install/seed-secrets.ts:45`) ran `sops` once first on that manufactured state.
- cleared: Attack 7 (`src/install/seed-secrets.ts:72-88`, `SIGINT` while `sops` holds an open `--output` file) left a temporary file only because the synthetic fake `sops` created `$OUT` before sleeping; real `sops` (`cmd/sops/main.go`) opens `--output` only after encryption completes in memory, leaving a sub-millisecond ciphertext-only window with `local.env` untouched, which is strictly safer than `$BASE` (`37b47bf0`) writing directly to `local.env`.
- held: Attack 8 (fake `sops` writing partial bytes to `$OUT` then killing itself with `SIGKILL`) exited 1, printed `sops encrypt failed, so ... was not written.`, and deleted the temporary file.
- held: Attack 9 (fake `sops` writing partial bytes, setting `chflags uappend` on `setlist-controller/`, and exiting 7) exited 7, left `local.env` unwritten, and named the leftover temporary file to delete by hand; the phrase "a second encrypted copy" on `src/install/seed-secrets.ts:88` is a cosmetic wording inaccuracy reachable only under a manufactured compound `uappend` plus `sops` write failure.
- held: Attack 10 (`SOPS_ENV_DIR` containing spaces) exited 0, wrote `local.env`, and left no temporary files.
- held: Attack 11 (non-executable `sops` on `PATH` failed cleanly with exit 1 and `Could not run sops: spawn sops EACCES. Nothing was seeded.`; a pre-existing regular file at `envs/setlist-controller` hit untouched `mkdir` on `src/install/seed-secrets.ts:69` from `$BASE` `37b47bf0`, a manufactured state).
- held: Attack 12 (empty string `""`, `"-help"`, and `"--no-help"` arguments) all exited 2 with `The seed takes no arguments, so nothing was seeded.`, ran no `sops`, and wrote nothing.

## Verdict

No proven break. Ready to merge (0 merge blockers, 0 follow-ups).
