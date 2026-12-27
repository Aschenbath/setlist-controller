# Pre-PR review: setlist-controller#326 range fixes (adversarial)

**Branch:** `setlist-controller-326-range-fixes` vs `origin/main` (merge-base `ee92e7b837065817aae1b17f468ea00fa50c0476`, "Merge pull request #392 from nick-vogel/setlist-controller-257-seed-never-overwrites")
**Reviewed at:** HEAD `8634f928d051647251bc1c414f58ee1a84258355` (`setlist-controller#326 pre-PR review 1`) + 0 files with uncommitted changes, 0 untracked files at start, 5 files total, +189 / −6 (4 code/test files +39 / −6 excluding `pre-pr-review-1.md`)
**Reviewed against:** `nick-vogel/setlist-controller#326` (and sub-issues `#255`, `#256`, `#257`, `#258`), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Targeted secrets suites | `pnpm exec vitest run test/install-secrets.test.ts test/seed-secrets.test.ts` | Pass (2 files, 54 tests passed in 14.89s) |
| Typecheck, lint, private-terms guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD` | Pass (all three exited 0) |
| Attack 1: Real `pnpm@10.13.1` `--` forwarding and `#258` BASE vs HEAD check | Temp package probed with `pnpm <script>` and `pnpm run <script>` across `--help`, `-h`, `--`, `-- --help`, `-- --`, `-- --dry-run`; `git show` BASE vs HEAD run on `['--', '--']` | **Held** |
| Attack 2: `seed-secrets.ts` edge arguments and secret non-echo | Temp rig with fake `sops` running `src/install/seed-secrets.ts` across `['--']`, `['--', '--']`, `['--', '--', '--']`, `['']`, `[' ']`, `['--', '']`, `['--', '-h']`, `['--', '--dry-run', '--help']`, `['--', '--help', '--dry-run']`, and `['--', '<secret>']` | **Held** |
| Attack 3: Concurrent `seed-secrets.ts` writers | Two simultaneous `src/install/seed-secrets.ts` processes in a temp rig with a delayed fake `sops` | **Held** |
| Attack 4: `seed-secrets.ts` failure and cleanup message paths (`#257`) | Temp rig executing `EEXIST` + `uappend` (`rm` `EPERM`), `SIGKILL` during `sops`, dangling symlink at `target`, `sops` exit 0 without output + `chmod 600` (`EACCES`), plus BASE vs HEAD on `chmod 600` failed seed | **Held** |
| Attack 5: `write-secrets.ts` partial-install outcome matrix (`#255`) | Temp rig executing 5 changed/unchanged/failure combinations with `chflags uchg`/`uappend` and mode `0o644` rewrite, plus BASE vs HEAD comparison | **Held** |
| Attack 6: `write-secrets.ts` edge filesystem states | Temp rig executing `src/install/write-secrets.ts` with a broken symlink at `pco.env` and with a regular file blocking `~/.config/setlist-controller` | **Held** |
| Attack 7: `write-secrets.ts` duplicate target path or empty `Not changed` list in `catch` | Static trace of `src/install/secrets.ts:18-21` and `src/install/write-secrets.ts:44-58` | **Cleared** |
| Attack 8: Full-disk test on a 272-character path and mutation check (`#256`) | `ulimit -f 1` `/dev/null` vs regular file probe; `scripts/install-secrets.sh` + `limited-sops` (`FAKE_SOPS_RECORD=/dev/null`) at a 272-char temp path, plus temp-copy mutation moving `waiting.set` after `file.writeFile` | **Held** |
| Attack 9: Public-repository and test-isolation rules | Diff inspection of all 4 changed code/test files plus `pnpm check:private --range origin/main..HEAD` | **Held** |

**Overall:** All four fixes (`07061feb`, `a2cf91c2`, `383d6911`, `a0f006d8`) held under every executed attack across edge inputs, concurrency, failure paths, caller contracts, and ticket promises, and each fix proved red on `BASE` (`ee92e7b8`) and green on `HEAD`. No breaks were proved.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Attack 1 (real `pnpm@10.13.1` `--` forwarding) — both `pnpm <script>` and `pnpm run <script>` pass `--` verbatim to Node (`pnpm probe --` -> `["--"]`, `pnpm probe -- --` -> `["--","--"]`, `pnpm probe -- --help` -> `["--","--help"]`, `pnpm probe --help` -> `["--help"]`); against `BASE`, `['--', '--']` seeded with exit 0, whereas `HEAD` refuses it with exit 2.
- held: Attack 2 (`seed-secrets.ts` edge arguments and secret non-echo) — `['--', '--']`, `['--', '--', '--']`, `['']`, `[' ']`, `['--', '']`, and `['--', '<secret>']` all exit 2 with no files written and no echoed argument; `['--', '-h']` and mixed `--help` flags (`-- --dry-run --help`, `-- --help --dry-run`) print usage, exit 0, write nothing, and echo no argument; lone `['--']` corresponds to `pnpm secrets:seed --` (zero script arguments) and seeds as intended.
- held: Attack 3 (concurrent `seed-secrets.ts` writers) — two parallel runs against a delayed fake `sops` finished with exit codes `[0, 1]`, the loser printed `exists already`, the winner's `local.env` was preserved, and no temp file remained.
- held: Attack 4 (`seed-secrets.ts` failure and cleanup message paths) — `"a second encrypted copy"` is emitted only when `code === 0 && !linkError`; failed `sops` with `chmod 600` (`EACCES`), `EEXIST` + `uappend` (`EPERM`), and `sops` exit 0 without output + `chmod 600` (`EACCES`) all emit `"which sops may have left ... Delete it by hand if it is there."` (while `BASE` falsely claimed `"a second encrypted copy"` on the `chmod 600` failed seed); `SIGKILL` cleans up partial temp output and exits 1; a dangling symlink at `target` is refused with `EEXIST` and leaves no temp file.
- held: Attack 5 (`write-secrets.ts` partial-install outcome matrix) — across all 5 combinations (unchanged leader + placed producer + failing token, placed leader + unchanged producer + failing token, unchanged leader + failing producer + staged token, placed leader and producer + `uappend` token folder failing both rename and unlink, and mode `0o644` leader rewrite + failing producer + unchanged token), `Changed:` and `Not changed:` partitioned all three targets accurately whenever `placed.length > 0`, `No secret was written.` was printed when `placed.length === 0`, staged temp files were removed (or explicitly named on unlink `EPERM`), and `BASE` omitted the unchanged token file where `HEAD` names it.
- held: Attack 6 (`write-secrets.ts` edge filesystem states) — a broken symlink at `pco.env` was atomically replaced with a `0o600` regular file (exit 0), and a regular file blocking `~/.config/setlist-controller` failed cleanly in staging (`EEXIST` from `mkdir`) with `No secret was written.` and zero temp files left in app support.
- cleared: Attack 7 (`src/install/secrets.ts:18-21`, `src/install/write-secrets.ts:44-58`) — `secretPaths()` always yields three distinct paths (`leader-secret`, `producer-secret`, `pco.env`) and `placed.push(current.path)` runs only after `await rename(...)` resolves, so `targets.filter((path) => !placed.includes(path))` is guaranteed non-empty and disjoint from `placed` whenever `catch` runs.
- held: Attack 8 (full-disk test on a 272-character path and mutation check) — on macOS, `ulimit -f 1` allows writing 2000 bytes to `/dev/null` (exit 0) while killing a regular-file write with status 153 (`SIGXFSZ`); running `scripts/install-secrets.sh` with `limited-sops` and `FAKE_SOPS_RECORD=/dev/null` from a 272-character temp path exited 1 with `EFBIG`, `No secret was written.`, and zero leftover temp files, and mutating a temp copy of `write-secrets.ts` to register `waiting.set` after `file.writeFile` left 1 temp file behind.
- held: Attack 9 (public-repository and test-isolation rules) — `pnpm check:private --range origin/main..HEAD` exited 0 and the diff uses only made-up secret values, fake rigs under `dist/`, and fake `sops`.

## Verdict

**Ready to merge — no proven break (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW).**
