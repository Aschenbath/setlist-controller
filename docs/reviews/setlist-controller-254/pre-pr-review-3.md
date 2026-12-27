# Pre-PR review: setlist-controller#254 install secrets writer (adversarial)

**Branch:** `setlist-controller-254-install-secrets-writer` vs `origin/main` (merge-base `23039c55`, Merge pull request #388 from nick-vogel/setlist-controller-345-saved-in-live)
**Reviewed at:** HEAD `74e68b15` (setlist-controller#254 pre-PR review 2), 0 uncommitted changes, 10 files total (4 code/doc/test files plus 6 prior review files), +667 / −21
**Reviewed against:** `nick-vogel/setlist-controller#254`, `nick-vogel/setlist-controller#255`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Secrets step test suite | `pnpm exec vitest run test/install-secrets.test.ts` | 28/28 passed |
| Install launcher script suite | `pnpm exec vitest run test/install-launcher-scripts.test.ts` | 27/27 passed |
| Typecheck and lint | `pnpm typecheck && pnpm lint` | 0 errors |
| Public repository guard | `node scripts/check-private-terms.mjs --range 23039c558f5c206f788872f53032540dc34f971b..HEAD` | Passed |
| Attack 1: unreadable `0o600` secret file (macOS deny-read ACL) vs `0o000` file | Executed scratch script against `scripts/install-secrets.sh` with fake `sops` and `chmod +a "<user> deny read"` then `chmod 0o000` | Held (fails cleanly with one `EACCES` line and writes nothing; `0o000` replaced cleanly) |
| Attack 2: target `pco.env` is a symlink to a directory | Executed scratch script with `pco.env` symlinked to a temp directory | Held (exit 0; symlink atomically replaced by `0o600` regular file, target directory untouched) |
| Attack 3: broken symlink at `pco.env` and symlink at `leader-secret` to another `0o600` file | Executed scratch script with both symlinks present | Held (exit 0; both symlinks replaced with `0o600` files, symlink target untouched) |
| Attack 4: parent folder `~/.config/setlist-controller` is a regular file | Executed scratch script after initial install and replacing parent folder with a file | Held (exit 1, stdout empty, stderr names `pco.env` with `EEXIST` and `No secret was written.`, earlier secrets intact, 0 temp files left) |
| Attack 5: parent folder `~/.config/setlist-controller` is read-only (`0o500`) | Executed scratch script after `chmod 0o500` on token directory while app support directory is writable | Held (exit 1, stdout empty, stderr names `pco.env` with `EACCES` and `No secret was written.`, earlier secrets intact, 0 temp files left) |
| Attack 6: mixed unchanged, changed, and `uchg`-locked targets | Executed scratch script in two subcases: (a) leader unchanged, producer changed + `uchg`, token changed; (b) leader changed, producer unchanged, token changed + `uchg` | Held (exit 1; accurate `Kept`/`Wrote` stdout and `No secret was written.` vs `Changed: ... Not changed: ...` stderr, 0 temp files left) |
| Attack 7: `uappend` on `~/.config/setlist-controller` after earlier files already renamed | Executed scratch script with `chflags uappend` on token directory after initial install | Held (exit 1; stderr line 1 lists `Changed` and `Not changed`, stderr line 2 names the undeletable temp file with `EPERM` and `Delete it by hand.`) |
| Attack 8: `EFBIG` on first file (`ulimit -f 0`) and `test/install-secrets.test.ts` `ulimit -f 1` under a 125-char root path | Executed `write-secrets.ts` under `ulimit -f 0` and ran `install-secrets.sh` under `ulimit -f 1` with a 125-char checkout path | Held (`ulimit -f 0` failed on `leader-secret` with `EFBIG`, `No secret was written.`, 0 temp files left; 125-char path hit `EFBIG` on `pco.env` with record at 748 bytes) |
| Attack 9: special characters in checkout path (spaces, `'`, `$var`, `café`) with conflicting shell-exported secrets | Executed scratch script from a checkout folder named `path with 'quote' $var café` while exporting different valid values for all four secret names | Held (exit 0; `printf '%q %q'` ran `write-secrets.ts` cleanly and `unset` ensured SOPS values won) |
| Attack 10: 4 concurrent `install-secrets.sh` runs racing on the same `HOME` | Executed 4 parallel spawns on both a fresh `HOME` and an update run | Held (all 8 runs exited 0 with empty stderr, final files exact, 0 temp files left) |
| Attack 11: permissive `umask 0000` in the installing shell | Executed `install-secrets.sh` under `umask 0000` | Held (exit 0; all 3 secret files created with mode `0600`) |
| Attack 12: first target (`leader-secret`) is a directory, with secret-leak check | Executed scratch script with `leader-secret` replaced by a directory and scanned stdout/stderr for all 8 old/new secret values | Held (exit 1, stdout empty, stderr names `leader-secret: it is a folder` and `No secret was written.`, `producer-secret` untouched, 0 temp files, no secret leaked) |
| Attack 13: `scripts/install-secrets.sh` missing SOPS file or missing `sops` binary | Code inspection of `scripts/install-secrets.sh:18-25` | Cleared (exits 0/1 before `unset` and `exec`, unchanged from `$BASE`, pinned by `test/install-secrets.test.ts`) |
| Attack 14: contract between `scripts/install-secrets.sh`, `src/install/secrets.ts`, and `scripts/install-launcher.sh` | Code inspection of `scripts/install-secrets.sh:29,33`, `src/install/secrets.ts:9`, and `scripts/install-launcher.sh:85` | Cleared (`unset` covers all 4 names in `SECRET_NAMES`; non-zero exit propagates through `exec` and `set -euo pipefail` to halt `install-launcher.sh` before `stop_job`) |
| Attack 15: contract between `src/install/write-secrets.ts` and secret readers (`leader-secret.ts`, `plan-reader.ts`) | Code inspection of `src/install/write-secrets.ts:24-35,69-73`, `src/server/leader-secret.ts:31,66-72`, and `src/set-builder/plan-reader.ts:26-53` | Cleared (exact `.trim()` and `tokenValues` semantics, and `0o600` is strictly tighter than `readToken`'s `(mode & 0o044) !== 0` check) |
| Attack 16: unhandled rejections or secret values in error formatting | Code inspection of `src/install/write-secrets.ts:43-65,94-96` | Cleared (all async filesystem calls sit inside `try/catch` or `rm(...).catch(...)`, and `messageOf` formats only OS errors containing paths and errnos, never secret contents) |
| Attack 17: `docs/install.md` accuracy and public-repository rules | Code inspection of `docs/install.md:116-127` against implementation and `.claude/rules/public-repository.md` | Cleared (every documented guarantee matches the code; no real names, hosts, or secret paths appear) |

**Overall:** Every executed attack and static contract check held or cleared across `scripts/install-secrets.sh`, `src/install/write-secrets.ts`, `test/install-secrets.test.ts`, and `docs/install.md`. Both the shell-environment stripping (#254) and the two-phase stage-then-rename writer with cleanup and partial-write reporting (#255) behaved accurately under edge inputs, concurrency, permission faults, disk limits, and macOS file/directory flags. There are no proven breaks.

## Confirmed Issues
None.

## Reviewed and Dismissed
- held: Attack 1 (`src/install/write-secrets.ts:69-73`): an existing `0o600` `leader-secret` with a macOS deny-read ACL fails cleanly with exit 1, one `EACCES` line naming the file, `No secret was written.`, and zero temp files (while a `0o000` file is replaced cleanly); `unchanged()` is pre-existing on `$BASE` and a deny-read ACL on a `0o600` secret file is a manufactured input with no real user path.
- held: Attack 2 (`src/install/write-secrets.ts:80,50`): a symlink to a directory at `pco.env` is atomically replaced by a `0o600` regular file without modifying or deleting the target directory.
- held: Attack 3 (`src/install/write-secrets.ts:69-91`): a broken symlink at `pco.env` and a symlink at `leader-secret` pointing to another `0o600` file are both replaced cleanly with `0o600` regular files without modifying the symlink target.
- held: Attack 4 (`src/install/write-secrets.ts:81`): when `~/.config/setlist-controller` is a regular file, `mkdir` fails with `EEXIST`, stdout stays empty, stderr reports `pco.env` and `No secret was written.`, earlier secrets remain unchanged, and staged temp files are removed.
- held: Attack 5 (`src/install/write-secrets.ts:83`): when `~/.config/setlist-controller` is read-only (`0o500`) while app support is writable, `open` fails with `EACCES`, stdout stays empty, stderr reports `pco.env` and `No secret was written.`, earlier secrets remain unchanged, and staged temp files are removed.
- held: Attack 6 (`src/install/write-secrets.ts:44-60`): mixed unchanged, changed, and `uchg`-locked targets report `Kept`/`Wrote` accurately on stdout and `No secret was written.` or `Changed: ... Not changed: ...` accurately on stderr, with all remaining temp files removed.
- held: Attack 7 (`src/install/write-secrets.ts:50-65`): `uappend` on `~/.config/setlist-controller` after `leader-secret` and `producer-secret` are renamed reports both the partial rename (`Changed` and `Not changed`) and the undeletable temporary file (`Could not delete ..., which holds a secret: EPERM... Delete it by hand.`).
- held: Attack 8 (`src/install/write-secrets.ts:83-91`, `test/install-secrets.test.ts:320`): `ulimit -f 0` on `write-secrets.ts` fails on the first file (`leader-secret`) with `EFBIG`, `No secret was written.`, and zero leftover temp files; `ulimit -f 1` under a 125-char checkout path reaches `EFBIG` on `pco.env` as expected.
- held: Attack 9 (`scripts/install-secrets.sh:29,33`): a checkout path containing spaces, single quotes, `$var`, and Unicode (`café`) executes `write-secrets.ts` cleanly via `printf '%q %q'`, and `unset` strips conflicting shell-exported values for all four secret names so the SOPS values are written.
- held: Attack 10 (`src/install/write-secrets.ts:82-84,50`): 4 parallel `install-secrets.sh` runs racing on fresh and existing secret files all exit 0 with exact final contents and zero leftover temp files.
- held: Attack 11 (`src/install/write-secrets.ts:83`): running `install-secrets.sh` under `umask 0000` still creates all three secret files with mode `0600`.
- held: Attack 12 (`src/install/write-secrets.ts:80,55-59`): when `leader-secret` is a directory, the script exits 1 with empty stdout, names `leader-secret: it is a folder` and `No secret was written.`, leaves `producer-secret` untouched and zero temp files behind, and emits no secret values on stdout or stderr.
- cleared: Attack 13 (`scripts/install-secrets.sh:18-25`): missing SOPS file and missing `sops` binary exit 0/1 before `unset` or `exec`, untouched from `$BASE` and covered by `test/install-secrets.test.ts`.
- cleared: Attack 14 (`scripts/install-secrets.sh:29,33`, `src/install/secrets.ts:9`, `scripts/install-launcher.sh:85`): `unset` names all four entries of `SECRET_NAMES` verbatim, and non-zero exits propagate through `exec` to halt `install-launcher.sh` before `stop_job`, verified by `test/install-launcher-scripts.test.ts` (27/27).
- cleared: Attack 15 (`src/install/write-secrets.ts:24-35,69-73`, `src/server/leader-secret.ts:31,66-72`, `src/set-builder/plan-reader.ts:26-53`): `unchanged()` and written formats match both downstream readers exactly, and `0o600` satisfies `readToken`'s mode check.
- cleared: Attack 16 (`src/install/write-secrets.ts:43-65,94-96`): every async filesystem call is inside `try/catch` or `.catch(...)`, and `messageOf(error)` only formats OS error messages, never secret values.
- cleared: Attack 17 (`docs/install.md:116-127`, `.claude/rules/public-repository.md`): added documentation matches the implemented write-failure, shell-env, and locked-file behaviours and passes `pnpm check:private`.

## Verdict
No proven break. Zero CRITICAL, HIGH, MEDIUM, or LOW breaks found; no merge blockers and no follow-ups.
