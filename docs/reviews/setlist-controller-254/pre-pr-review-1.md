# Pre-PR review: setlist-controller#254, #255, #256 Install secrets writer hardening

**Branch:** `setlist-controller-254-install-secrets-writer` vs `origin/main` (merge-base `23039c55`, "Merge pull request #388 from nick-vogel/setlist-controller-345-saved-in-live")
**Reviewed at:** HEAD `09dc7dca` (setlist-controller#255 A write error in the secrets step replaces no file and says what happened) + 0 files with uncommitted changes, 0 untracked files, 4 files total, +137 / −23. Commits: `b6bba7f4` (setlist-controller#254 The install takes no secret from the shell it runs in) and `09dc7dca` (setlist-controller#255, also closing #256).
**Reviewed against:** issues `nick-vogel/setlist-controller#254`, `#255`, `#256`, and epic `#326`; `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/`, `~/.claude/docs/review/rules/`, and the Approach decisions and findings 2 and 3 of `docs/reviews/setlist-controller-190/pre-pr-review-1.md`. No `CONTEXT.md`, ADRs, plan docs, or prior review docs exist for `#254`. Run with `--fresh`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Dependencies | `ls node_modules/.bin` | present |
| Typecheck | `pnpm typecheck` | pass (exit 0) |
| Lint | `pnpm lint` | pass (exit 0) |
| Private terms and commit metadata | `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `git log --format='%h %ae %ce %s' origin/main..HEAD` | pass (exit 0 both); both commits use the GitHub noreply address |
| Secrets step test suite | `pnpm vitest run test/install-secrets.test.ts` | pass: 26 passed (26) |
| Install launcher script suite | `pnpm vitest run test/install-launcher-scripts.test.ts` | pass: 27 passed (27) |
| Related secret suites | `pnpm vitest run test/seed-secrets.test.ts test/leader-secret.test.ts` | pass: 20 passed (20) |
| Prior #190 repros on HEAD | `bash docs/reviews/setlist-controller-190/repro/inherited-name.sh` and `write-failure.sh` | both fixed: `inherited-name.sh` exits 1 with `PCO_SECRET is missing or empty.` and no token file; `write-failure.sh` exits 1 with one `Could not write` line and 0 stack lines |
| Inner command with no `node_modules` | `git archive HEAD src scripts package.json` into a temp folder, then `node src/install/write-secrets.ts` against a temp `HOME` | pass: exit 0, three files written |
| Tautology audit (base oracle) | `git archive 23039c55` into a temp folder (no `git worktree add`), symlinked `node_modules`, copied HEAD's `test/install-secrets.test.ts`, ran `vitest run test/install-secrets.test.ts` | 7 tests added (4 parameterized for #254, 2 for #255, 1 for #256): all 19 pre-existing tests passed at `$BASE`, and all 7 new tests failed on real assertions at `$BASE`. Green at base: 0. Removal tests: 0. Tautology shapes: 0 |
| Finding 1 repro and fix audit | `bash docs/reviews/setlist-controller-254/repro/false-secret-leftover-alarm.sh`; then applied recommended `open` diff in a scratch copy (`git archive HEAD`), ran `tsc`, `eslint`, `vitest run test/install-secrets.test.ts`, and re-ran the `0600` folder case | current HEAD: `FAIL` (exit 1, 2 stderr lines including false `Could not delete ... which holds a secret`). Patched copy: `exit=1, lines=1`, no `Could not delete`, `tsc` clean, `eslint` clean, 26/26 passed |
| Finding 2 repro | `bash docs/reviews/setlist-controller-254/repro/rm-fallback-untested.sh` (mutates `write-secrets.ts` in a temp copy to remove `.catch(...)` on `rm` and runs `test/install-secrets.test.ts`); also verified `chflags uappend` on `support` triggers `.catch(...)` while still deleting the token temp file | `SURVIVED` (26/26 pass without `.catch(...)`), exit 1 |
| Finding 3 repro and fix check | `bash docs/reviews/setlist-controller-254/repro/ulimit-record-overflow.sh` (129-char temp checkout path); verified `FAKE_SOPS_RECORD=/dev/null` under `ulimit -f 1` | current HEAD: `FAIL` (`expected null to be 1` from `SIGXFSZ` on `FAKE_SOPS_RECORD`), exit 1. Writing 3000 bytes to `/dev/null` under `ulimit -f 1` exits 0 |
| Finding 4 repro | `bash docs/reviews/setlist-controller-254/repro/leader-secret-temp-leftover.sh` | `FAIL` (`files_left=1`, `leader-secret.<pid>.<hex>` left behind), exit 1 |
| Shell env check (presence only) | `for N in LEADER_SECRET PRODUCER_SECRET PCO_CLIENT_ID PCO_SECRET; do printenv "$N" >/dev/null && ...` | all 4 unset |
| Not run: full `pnpm test` and `pnpm test:e2e` | only `scripts/install-secrets.sh`, `src/install/write-secrets.ts`, `test/install-secrets.test.ts`, and `docs/install.md` changed; no server/web/shared code touched | targeted suites (73 tests across 4 files) plus typecheck and lint ran |
| Not run: real `sops`, real install/seed, live devices | strictly off limits for this review; all proofs used made-up values, temp folders, and fake `sops` | verified against fake `sops` and real macOS filesystem semantics |

**Overall:** The branch cleanly fixes the core defects of `#254`, `#255`, and `#256`: shell-exported secret names are stripped before `sops exec-env`, all changed secret files are staged before any rename so a write failure leaves earlier files untouched and prints one structured line, and partial writes no longer leave temp files behind. Two introduced MEDIUM findings block the PR: registering the temporary path in `waiting` before opening it produces a false "which holds a secret ... Delete it by hand" alarm when a secret folder is not searchable (such as `chmod 0600`), and the new cleanup `rm(...).catch(...)` fallback has no test where `rm` itself fails (`test-every-fallback-path`). Two LOW findings (a path-length-sensitive `ulimit -f 1` test and the pre-existing twin of `#256` in `src/server/leader-secret.ts`) can follow or be fixed cheaply.

## Approach decisions
- Stripping the four secret names from the installing shell uses bash's builtin `unset` in `scripts/install-secrets.sh` before `exec sops exec-env` (updating the `#190` review's `env -u` suggestion to remove the external `env` dependency while still rejecting `sops exec-env --pristine`).
- Staging every changed secret file to a temporary file before renaming any target handles `#255` without leaving earlier targets replaced on staging errors, while preserving the per-file `Changed:` / `Not changed:` summary when `rename` fails partway (such as on a `uchg`-locked file).
- A temporary file path enters `waiting` only after `open(temporary, 'wx', 0o600)` creates it, so `rm` cleanup never runs on a file that was never created. Finding 1.
- Cleanup fallback paths (`rm(...).catch(...)`) are exercised in macOS tests using `/usr/bin/chflags uappend` on a target folder, mirroring the adjacent `chflags uchg` test in `test/install-secrets.test.ts:294`. Finding 2.

## Confirmed Issues

### 1. `stage` records the temporary path before `writeFile` creates it, printing a false secret-leftover alarm when `open` fails in an unsearchable folder — MEDIUM
- **Location:** `src/install/write-secrets.ts:81-84` (cleanup at `src/install/write-secrets.ts:59-63`, comment at `src/install/write-secrets.ts:74-76`)
- **Attribution:** introduced in `09dc7dca` (`setlist-controller#255 A write error in the secrets step replaces no file and says what happened`; `git log --oneline --reverse -S'waiting.set' 23039c55..HEAD` names `09dc7dca` alone, and `git show 23039c55:src/install/write-secrets.ts` only entered its `finally` cleanup after `writeFile` succeeded).
- **Real-world trigger:** An operator runs `chmod 600 ~/.config/setlist-controller` (the exact `0600` mode documented in `docs/install.md` and printed by `readToken` for `pco.env`) or `chmod -R 600` on the folder, removing its search (`+x`) bit. Rated MEDIUM because it touches secrets and install error reporting on a real operator path (Nick, 2026-12-24: confirmed findings touching secrets with a real path are never LOW).

**Evidence** —
```ts
// src/install/write-secrets.ts:78-85
async function stage(target: Target): Promise<void> {
  const { path, text } = target;
  // A rename onto a folder fails, and by then an earlier file may be in place.
  if ((await lstat(path).catch(() => undefined))?.isDirectory()) throw new Error('it is a folder');
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.${randomBytes(4).toString('hex')}`;
  waiting.set(target, temporary);
  await writeFile(temporary, text, { mode: 0o600, flag: 'wx' });
}
```
**Failure mode** — When `~/.config/setlist-controller` has mode `0600` (or `0444` or `0000`), `mkdir(dirname(path), { recursive: true })` succeeds because the folder exists, `waiting.set(target, temporary)` records the path, and `writeFile` fails on `open` with `EACCES` before creating any file. The cleanup loop then calls `rm(temporary, { force: true })`, whose `lstat` fails with `EACCES` and prints a second stderr line: `Could not delete <path>.<pid>.<hex>, which holds a secret: EACCES: permission denied, lstat '...'. Delete it by hand.`, even though the file was never created, holds no secret, and stderr is documented to report a single line on error. Proved by `bash docs/reviews/setlist-controller-254/repro/false-secret-leftover-alarm.sh`: `exit=1 stderr_lines=2 files_in_token_dir=0`.

**Recommended fix** — Open the temporary file with `open(temporary, 'wx', 0o600)` first and record it in `waiting` only after `open` succeeds. Verified in a scratch copy: `0600` folder prints 1 stderr line (`Could not write ...: EACCES... No secret was written.`), `tsc` and `eslint` pass, and all 26 tests in `test/install-secrets.test.ts` pass.
```diff
--- a/src/install/write-secrets.ts
+++ b/src/install/write-secrets.ts
-import { lstat, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
+import { lstat, mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
@@
   const temporary = `${path}.${process.pid}.${randomBytes(4).toString('hex')}`;
-  waiting.set(target, temporary);
-  await writeFile(temporary, text, { mode: 0o600, flag: 'wx' });
+  const handle = await open(temporary, 'wx', 0o600);
+  waiting.set(target, temporary);
+  try {
+    await handle.writeFile(text);
+  } catch (error) {
+    await handle.close().catch(() => {});
+    throw error;
+  }
+  await handle.close();
 }
```
Add a regression test in `test/install-secrets.test.ts` that sets `chmod 0o600` on `dirname(tokenFile(setup.rig))` (restoring `0o755` in `onTestFinished`), runs `step(setup)`, and asserts `status === 1`, `stderr` has 1 line containing `Could not write ${tokenFile(setup.rig)}: EACCES` and `No secret was written.`, `stderr` does not contain `Could not delete`, and `before` files remain unchanged.

**Remediation brief**
- **Design intent:** `write-secrets.ts` stages every changed secret file in loop 1 before renaming any target in loop 2. `waiting` maps each staged `Target` to the temporary file on disk that this process created, so the cleanup loop deletes every created temporary file on error (including one left behind by a partial write such as `EFBIG`/`ENOSPC`) and never claims a non-existent file holds a secret. Closing the handle inside `catch` ignores a close error so the original write error surfaces intact, while a `close()` failure after a successful `writeFile` still throws with `temporary` in `waiting` so the incomplete file is removed.
- **Full surface:** `src/install/write-secrets.ts:2` (replace `writeFile` import with `open`), `src/install/write-secrets.ts:74-76` (update the existing comment above `stage` from "before it is made" to "as soon as it is opened" per `comments-must-be-load-bearing`), `src/install/write-secrets.ts:82-84` (`open` + `waiting.set` + `handle.writeFile` + `handle.close`), and a new regression test in `test/install-secrets.test.ts`.
- **Must preserve:** Mode `0o600` and exclusive creation (`'wx'`) on every staged file (`test/install-secrets.test.ts:106-108`); partial-write cleanup on `EFBIG` (`test/install-secrets.test.ts:306-327`); single-line error reporting and unchanged earlier files on staging failures (`test/install-secrets.test.ts:270-286`); `Changed:` / `Not changed:` accounting on rename failures (`test/install-secrets.test.ts:288-304`).
- **Do not touch:** `lstat(path).isDirectory()` in `stage` (Reviewed and Dismissed), `unchanged` (Reviewed and Dismissed), and the `rm` cleanup loop's `.catch(...)` handler (covered by Finding 2).
- **Proof:** `bash docs/reviews/setlist-controller-254/repro/false-secret-leftover-alarm.sh` prints `FAIL` and exits 1 now, and must print `PASS` and exit 0 after. Then `pnpm exec vitest run test/install-secrets.test.ts` and `pnpm typecheck && pnpm lint` must pass.

### 2. The cleanup `rm(...).catch(...)` fallback has no test in which `rm` itself fails — MEDIUM
- **Location:** `src/install/write-secrets.ts:59-63`, with `test/install-secrets.test.ts:270-327`
- **Attribution:** introduced in `09dc7dca` (`git log --oneline --reverse -S'Could not delete' 23039c55..HEAD` names `09dc7dca` alone; at `$BASE` `23039c55`, `place()` had `finally { await rm(written, { force: true }); }` with no `.catch(...)`).
- **Real-world trigger:** A folder allows creating temporary files but forbids renaming or unlinking them (such as `chflags uappend`, an ACL denying unlink, or a filesystem remounting read-only after staging). Today, deleting the `.catch(...)` handler passes every test, leaving the fallback unproven on the path that warns the operator about a secret-holding temp file left on disk and keeps cleanup running for the remaining files. Rated MEDIUM per `test-every-fallback-path` and Nick's 2026-12-24 rule (secrets cleanup path with a real operator path).

**Evidence** —
```ts
// src/install/write-secrets.ts:59-63
for (const temporary of waiting.values()) {
  await rm(temporary, { force: true }).catch((error: unknown) => {
    console.error(`Could not delete ${temporary}, which holds a secret: ${messageOf(error)}. Delete it by hand.`);
  });
}
```
`git grep -n "Could not delete" test/` returns no matches.

**Failure mode** — Removing `.catch(...)` from `src/install/write-secrets.ts:60-62` lets a failed `rm` throw an unhandled rejection, printing a stack trace and aborting the loop before later temporary files in other folders (such as `pco.env.<pid>.<hex>`) are deleted. Proved by `bash docs/reviews/setlist-controller-254/repro/rm-fallback-untested.sh`: all 26 tests pass with the `.catch(...)` removed (`SURVIVED`, exit 1).

**Recommended fix** — Add a test in `test/install-secrets.test.ts` that sets `chflags uappend` on `support(setup.rig)` (restoring `nouappend` in `onTestFinished`, mirroring the `chflags uchg` test at line 294). Because an append-only folder lets `stage()` create temp files for `leader-secret` and `producer-secret` while refusing both `rename` and `unlink`, the test drives the real fallback end to end and asserts all three `test-every-fallback-path` properties: the original error still surfaces (`Could not write <leaderFile>: EPERM... No secret was written.`), the fallback prints `Could not delete <support>/leader-secret...` and `Could not delete <support>/producer-secret...` naming `which holds a secret` and `Delete it by hand.`, and the loop continues past those failures to delete the staged `pco.env.<pid>.<hex>` file in `.config/setlist-controller` (leaving only the original `pco.env` there), with exit status 1 and no secret value in stdout or stderr.
```diff
--- a/test/install-secrets.test.ts
+++ b/test/install-secrets.test.ts
@@
+  it('reports each temporary file it cannot delete and still removes the rest when cleanup fails', async ({ onTestFinished }) => {
+    const setup = await setUp(onTestFinished);
+    await writeSopsFile(setup.envs);
+    expect(step(setup).status).toBe(0);
+    expect(spawnSync('/usr/bin/chflags', ['uappend', support(setup.rig)]).status).toBe(0);
+    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouappend', support(setup.rig)]));
+    await writeSopsFile(setup.envs, newText('pco-secret-new-1'));
+
+    const result = step(setup);
+
+    expect(result.status).toBe(1);
+    expect(result.stdout).toBe('');
+    expect(result.stderr).toContain(`Could not write ${leaderFile(setup.rig)}: EPERM`);
+    expect(result.stderr).toContain('No secret was written.');
+    expect(result.stderr).toMatch(/Could not delete .*leader-secret\.\d+\.[0-9a-f]+, which holds a secret: EPERM.*Delete it by hand\./);
+    expect(result.stderr).toMatch(/Could not delete .*producer-secret\.\d+\.[0-9a-f]+, which holds a secret: EPERM.*Delete it by hand\./);
+    expect(await readdir(dirname(tokenFile(setup.rig)))).toEqual(['pco.env']);
+  });
 });
```

**Remediation brief**
- **Design intent:** Every catch/compensation path added by a change must have a test in which that path itself fails (`test-every-fallback-path`), asserting that the original error still surfaces, committed state is intact, and the backstop still runs (here, warning about each unremovable secret temp file and continuing the loop to delete the remaining temp files in other directories).
- **Full surface:** `test/install-secrets.test.ts` (append one test inside the `describe` block). No production code changes needed; the production `.catch(...)` at `src/install/write-secrets.ts:59-63` already satisfies all three invariants (verified directly against `chflags uappend` on `support`).
- **Must preserve:** Cleanup of `uappend` via `onTestFinished` BEFORE `fakeRig`'s own `onTestFinished` removes the temp folder — note Vitest runs `onTestFinished` hooks in LIFO (reverse registration) order, so registering `nouappend` after `setUp(onTestFinished)` ensures `nouappend` runs before `rm(folder, { recursive: true })` (matching the `nouchg` test at line 295). `step()` continues checking that no secret value leaks into stdout or stderr.
- **Do not touch:** `src/install/write-secrets.ts:59-63` (already correct).
- **Proof:** `bash docs/reviews/setlist-controller-254/repro/rm-fallback-untested.sh` prints `SURVIVED` and exits 1 now, and must print `CAUGHT` and exit 0 after. Then `pnpm exec vitest run test/install-secrets.test.ts` must pass on the real code.

### 3. The partial-write test applies `ulimit -f 1` to `fake-sops`, breaking on any checkout path ~22 characters longer — LOW
- **Location:** `test/install-secrets.test.ts:316-319`, with `test/fake-sops.ts:10`
- **Attribution:** introduced in `09dc7dca` (`git log --oneline --reverse -S'ulimit -f 1' 23039c55..HEAD` names `09dc7dca` alone).
- **Real-world trigger:** Running `pnpm test` on macOS in a worktree or checkout folder ~22+ characters longer than this worktree (for example, a T3 worktree whose folder name carries a full branch slug). In this 84-character worktree, `FAKE_SOPS_RECORD` already reaches 894 of the 1024 bytes allowed by bash's `ulimit -f 1` after the test's two `step(setup)` calls.

**Evidence** —
```ts
// test/install-secrets.test.ts:314-319
    const limited = join(dirname(setup.rig.home), 'limited-sops');
    await mkdir(limited);
    await writeFile(join(limited, 'sops'), `#!/bin/bash\nulimit -f 1\nexec '${join(setup.sops.bin, 'sops')}' "$@"\n`, { mode: 0o755 });
    await writeSopsFile(setup.envs, newText('s'.repeat(2000)));

    const result = step(setup, { PATH: `${limited}:${setup.env.PATH ?? ''}` });
```
**Failure mode** — `fake-sops` appends `PWD`, `exec-env`, the SOPS file path, and the full `node ... write-secrets.ts` command to `$FAKE_SOPS_RECORD` on every run (`test/fake-sops.ts:10`). Because `limited/sops` sets `ulimit -f 1` (1024 bytes on macOS bash) before `exec`ing `fake-sops`, any checkout path where two runs push `FAKE_SOPS_RECORD` past 1024 bytes kills `fake-sops` with `SIGXFSZ` (`result.status === null`) before `write-secrets.ts` runs. Proved by `bash docs/reviews/setlist-controller-254/repro/ulimit-record-overflow.sh`: on a 129-character checkout path the test fails with `AssertionError: expected null to be 1`.

**Recommended fix** — Point `FAKE_SOPS_RECORD` at `/dev/null` on the limited run (this test never calls `setup.sops.runs()`, and `/dev/null` is a character device unaffected by `RLIMIT_FSIZE`).
```diff
--- a/test/install-secrets.test.ts
+++ b/test/install-secrets.test.ts
-    const result = step(setup, { PATH: `${limited}:${setup.env.PATH ?? ''}` });
+    const result = step(setup, { PATH: `${limited}:${setup.env.PATH ?? ''}`, FAKE_SOPS_RECORD: '/dev/null' });
```

**Remediation brief**
- **Design intent:** The `ulimit -f 1` wrapper exists solely to make `write-secrets.ts`'s write of the 2 KB token file fail partway with `EFBIG`, not to cap the test harness's own record log.
- **Full surface:** `test/install-secrets.test.ts:319` only. No other test uses `ulimit`.
- **Must preserve:** The `EFBIG` partial-write failure of `tokenFile`, the temp-file cleanup assertion, and the `step()` no-secret-in-output check (`test/install-secrets.test.ts:321-326`).
- **Do not touch:** `test/fake-sops.ts` (other tests assert on `setup.sops.runs()`).
- **Proof:** `bash docs/reviews/setlist-controller-254/repro/ulimit-record-overflow.sh` prints `FAIL` and exits 1 now, and must print `PASS` and exit 0 after.

### 4. `placeSecret` in `src/server/leader-secret.ts` leaves a temp file behind when `writeFile` fails — LOW
- **Location:** `src/server/leader-secret.ts:56-61`
- **Attribution:** pre-existing, untouched (`git show 23039c55:src/server/leader-secret.ts` lines 56-61 are identical; this branch does not touch `src/server/`).
- **Real-world trigger:** The playback Mac's disk fills during first server start or when replacing a corrupt `leader-secret` or `producer-secret`. Rated LOW because it is pre-existing and untouched by this branch, and because the server writes only 33 bytes (within one filesystem block), so a full disk leaves an empty 0-byte temp file (`leader-secret.<pid>.<hex>`) rather than secret bytes. Suitable for a follow-up ticket rather than a merge gate here.

**Evidence** —
```ts
// src/server/leader-secret.ts:52-63
async function placeSecret(path: string, place: (written: string) => Promise<void>): Promise<string> {
  const secret = randomBytes(16).toString('hex');
  const written = `${path}.${process.pid}.${randomBytes(4).toString('hex')}`;
  await writeFile(written, `${secret}\n`, { mode: 0o600, flag: 'wx' });
  try {
    await place(written);
  } finally {
    await rm(written, { force: true });
  }
  return secret;
}
```
**Failure mode** — This is the same `writeFile`-outside-`try/finally` pattern that `#256` fixed in `src/install/write-secrets.ts` (`whole-surface-of-a-change`). When `writeFile` creates `written` and fails on `write` (`ENOSPC`/`EFBIG`), execution never reaches `finally { await rm(written, { force: true }); }`, leaving an orphaned `leader-secret.<pid>.<hex>` file behind. Proved by `bash docs/reviews/setlist-controller-254/repro/leader-secret-temp-leftover.sh`: `files_left=1 (leader-secret.<pid>.<hex>)`.

**Recommended fix** — Mirror Finding 1's `open` + `try/finally` pattern in `placeSecret`:
```diff
--- a/src/server/leader-secret.ts
+++ b/src/server/leader-secret.ts
-import { link, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
+import { link, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
@@
 async function placeSecret(path: string, place: (written: string) => Promise<void>): Promise<string> {
   const secret = randomBytes(16).toString('hex');
   const written = `${path}.${process.pid}.${randomBytes(4).toString('hex')}`;
-  await writeFile(written, `${secret}\n`, { mode: 0o600, flag: 'wx' });
+  const handle = await open(written, 'wx', 0o600);
   try {
+    try {
+      await handle.writeFile(`${secret}\n`);
+    } catch (error) {
+      await handle.close().catch(() => {});
+      throw error;
+    }
+    await handle.close();
     await place(written);
   } finally {
     await rm(written, { force: true });
   }
   return secret;
 }
```

**Remediation brief**
- **Design intent:** `placeSecret` writes a new 32-hex-character secret atomically to a mode-`0600` temp file before linking or renaming it into place, and must leave no temp file behind on any failure after the temp file is opened.
- **Full surface:** `src/server/leader-secret.ts:2` and `:52-63`, plus a regression test in `test/leader-secret.test.ts`.
- **Must preserve:** Exclusive temp-file creation (`'wx'`, mode `0o600`), `link`-based first-start race protection (`EEXIST` retry in `readSecretFile`), and all 8 tests in `test/leader-secret.test.ts`.
- **Do not touch:** `readSecretFile` and `readSecret` in `src/server/leader-secret.ts`.
- **Proof:** `bash docs/reviews/setlist-controller-254/repro/leader-secret-temp-leftover.sh` prints `FAIL` (`files_left=1`) and exits 1 now, and must print `PASS` (`files_left=0`) and exit 0 after. Then `pnpm exec vitest run test/leader-secret.test.ts` must pass.

## Needs Further Investigation
None. Every candidate was proved or dismissed by execution.

## Reviewed and Dismissed
- `unset LEADER_SECRET PRODUCER_SECRET PCO_CLIENT_ID PCO_SECRET` vs `exec env -u ...` (`scripts/install-secrets.sh:29`) — strips the four names in the shell before `exec sops exec-env` with bash's builtin instead of an external `env` binary, works under `set -euo pipefail` when variables are unset, and passes all four `#254` tests plus `docs/reviews/setlist-controller-190/repro/inherited-name.sh`. Do not change to `env -u` or `--pristine`.
- `lstat(path).isDirectory()` vs `stat(path)` (`src/install/write-secrets.ts:79`) — verified on macOS that `rename(tmp, symlinkToDir)` replaces the symlink itself cleanly rather than failing with `EISDIR`, so `lstat` is the exact right check.
- `unchanged` throwing `EACCES` on `readFile` for an unreadable mode-`0600` file (`src/install/write-secrets.ts:70`) — caught by the top-level `try/catch`, prints one line naming the file with `No secret was written.`, cleans up staged temp files, and avoids silently overwriting a root-owned file.
- `placed` / `waiting` accounting across mixed changed and unchanged targets (`src/install/write-secrets.ts:43-58`) — loop 1 stages only changed targets and loop 2 deletes each target from `waiting` immediately after `rename`, so `Changed:` and `Not changed:` remain exact even when unchanged targets sit between changed ones.
- `process.exitCode = 1` vs `process.exit(1)` (`src/install/write-secrets.ts:58`) — intentional so the cleanup loop at lines 59-63 always executes before exit.
- Secret leakage through `messageOf(error)` or `temporary` (`src/install/write-secrets.ts:57,61`) — errors come only from `fs` syscalls or `'it is a folder'`, `temporary` holds `${path}.${pid}.${hex}`, and `tokenValues` is pure string splitting that never throws.
- `docs/install.md:116-125` — all claims match the implementation, and zero em-dashes appear in added lines.
- Comment hygiene across all changed files — every added comment is load-bearing and accurate (updating `src/install/write-secrets.ts:74-76` is tracked in Finding 1's Full surface).

## Minor / nits
- `test/install-secrets.test.ts:254` hardcodes `['LEADER_SECRET', 'PRODUCER_SECRET', 'PCO_CLIENT_ID', 'PCO_SECRET']` instead of importing `SECRET_NAMES` from `../src/install/secrets.ts`; using `SECRET_NAMES` would automatically catch forgetting a future fifth secret in `scripts/install-secrets.sh`'s `unset` line.
- `test/install-secrets.test.ts:56-60` (`step`) checks stdout/stderr against `VALUES` and the SOPS file's values, not values passed via `extra` (such as the shell-exported value in the `#254` test).

## Test quality
Tests added: 7 (4 parameterized for `#254`, 2 for `#255`, 1 for `#256` in `test/install-secrets.test.ts`) · green against `23039c55` (assert nothing new): 0 (all 7 fail on real assertions at `$BASE`, while all 19 pre-existing tests pass) · removal tests: 0 · tautology shapes found: 0. Gaps: the new `rm(...).catch(...)` cleanup fallback has no failing-path test (Finding 2), and the `ulimit -f 1` test also caps `FAKE_SOPS_RECORD` (Finding 3).

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `test/install-secrets.test.ts` (26/26), `test/install-launcher-scripts.test.ts` (27/27), `test/seed-secrets.test.ts` (12/12), and `test/leader-secret.test.ts` (8/8) all pass locally. Run the full `pnpm test` before final merge per repo rules.
- **Commit hygiene:** Working tree was clean at review time. This review doc and `docs/reviews/setlist-controller-254/repro/` are untracked; commit them with the subject `setlist-controller#254 pre-PR review 1` if keeping the review trail.
- **Likely reviewer asks:** Fixing Findings 1 and 2 (both introduced MEDIUMs on the secrets writer's error and cleanup paths), and optionally tightening Finding 3 in the same pass.

## Verdict
**Not ready.** Zero CRITICAL or HIGH findings, and the branch resolves the core defects of `#254`, `#255`, and `#256`, but two introduced MEDIUM findings gate the PR:
1. Fix **Finding 1** (`open` before `waiting.set` in `src/install/write-secrets.ts`, plus a `chmod 0600` folder regression test) so an unsearchable folder does not print a false secret-leftover alarm.
2. Fix **Finding 2** (add a `chflags uappend` test in `test/install-secrets.test.ts` exercising the `rm(...).catch(...)` cleanup fallback per `test-every-fallback-path`).

**Finding 3** (LOW, one-line test fix) is cheap to include in the same remediation pass, and **Finding 4** (LOW, pre-existing and untouched in `src/server/leader-secret.ts`) can ship as a follow-up ticket.

## Remediation: 2026-12-27
| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `d348fc9b` a folder that cannot be entered no longer reports a temporary file that was never made | red to green: `pnpm vitest run test/install-secrets.test.ts -t "cannot be entered"`, and `repro/false-secret-leftover-alarm.sh` prints PASS | 0 (one reworded) | fixed, proved by execution |
| 2 (MEDIUM) | `8c6ae8ff` a test where the cleanup itself fails | `repro/rm-fallback-untested.sh` printed SURVIVED before and CAUGHT after | 0 | fixed, proved by execution |
| 3 (LOW) | not worked | | | deferred, listed in the pull request |
| 4 (LOW) | not worked | | | deferred, listed in the pull request |
