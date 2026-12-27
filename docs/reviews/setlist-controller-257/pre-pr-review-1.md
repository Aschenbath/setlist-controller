# Pre-PR review: setlist-controller#257, #258 Seed atomicity and argument guard

**Branch:** `setlist-controller-257-seed-never-overwrites` vs `origin/main` (merge-base `37b47bf0`, "Merge pull request #391 from nick-vogel/setlist-controller-254-install-secrets-writer")
**Reviewed at:** HEAD `5f65146b` (setlist-controller#257 Test the seed's own failures, and say so when its temporary file stays) + 0 files with uncommitted changes, 0 untracked files, 3 files total, +124 / −8. Commits: `c2c0fd68` (setlist-controller#257 The seed never replaces a SOPS file made while it runs), `fbea44b5` (setlist-controller#258 The seed takes no arguments, and --help seeds nothing), and `5f65146b` (setlist-controller#257 Test the seed's own failures, and say so when its temporary file stays).
**Reviewed against:** issues `nick-vogel/setlist-controller#257`, `#258`, and epic `#326`; `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/`, `~/.claude/docs/review/rules/`, and the Approach decisions and finding 4 of `docs/reviews/setlist-controller-190/pre-pr-review-1.md` plus `docs/reviews/setlist-controller-189/pre-pr-review-1.md`. No `CONTEXT.md`, ADRs, plan docs, or prior review docs exist for `#257`. Run with `--fresh`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Dependencies | `ls node_modules/.bin` | present |
| Typecheck | `pnpm typecheck` | pass (exit 0) |
| Lint | `pnpm lint` | pass (exit 0) |
| Config check | `pnpm check:config` | pass (exit 0) |
| Private terms and commit metadata | `pnpm check:private`, `pnpm check:private --range 37b47bf02e45d0c3c1aba2543605e2a6f2330b57..HEAD`, `git log --format='%h %ae %ce %s' 37b47bf0..HEAD` | pass (exit 0 both); all three commits use the GitHub noreply address |
| Seed test suite | `pnpm exec vitest run test/seed-secrets.test.ts` | pass: 22 passed (22) |
| Related secret and script suites | `pnpm exec vitest run test/install-secrets.test.ts test/leader-secret.test.ts test/package-script.test.ts` | pass: 39 passed (39) across 3 files |
| Prior `#190` repro on HEAD | `bash docs/reviews/setlist-controller-190/repro/seed-unknown-option.sh` | fixed: prints `Usage: pnpm secrets:seed`, `exit=0`, `SOPS file: not written` |
| Bare checkout (no `node_modules`) | `git archive HEAD src package.json` into a temp folder, then `node src/install/seed-secrets.ts --help` and full seed against fake `sops` and temp `HOME`/`SOPS_ENV_DIR` | pass: `--help` exit 0; full seed exit 0, writes `local.env` only |
| `pnpm@10.13.1` `--` forwarding | temp `package.json` script printing `process.argv.slice(2)` via `pnpm --silent show` with `--help`, `-h`, `-- --help`, `-- -h`, `--`, `-- --dry-run`, `--dry-run` | confirmed: `pnpm` forwards `["--", "--help"]` on `-- --help` and `["--"]` on bare `--` |
| Real `sops` `--filename-override` + `--output` | web search on `getsops.io` (rung 3, plus `#190` review's `cmd/sops/main.go` check) | confirmed: `--filename-override` matches `.sops.yaml` creation rules while `--output` writes the specified file in the same folder |
| Adversarial probes in `mktemp -d` | 9 probes: `0600` folder, broken symlink target, directory target, directory created during race, two concurrent seeds racing, `sops` failing after partial write in `uappend` folder, lone `--`, `--dry-run --help`, secret positional arg, and real `pnpm --silent secrets:seed -- --help` / `--` | race held (1 exit 0, 1 exit 1 `exists already`, only `local.env` left); broken symlink and directory targets refused safely; `0600` and `uappend` behaviors recorded below |
| Tautology audit (base oracle) | `git archive 37b47bf0` into a temp folder (no `git worktree add`), symlinked `node_modules`, copied HEAD's `test/seed-secrets.test.ts`, ran `vitest run test/seed-secrets.test.ts` | 10 new tests + 1 modified test: all 11 pre-existing untouched tests passed at `$BASE`, and all 11 new/modified tests failed on real assertions at `$BASE`. Green at base: 0. Removal tests: 0 |
| Mutation audit (10 mutations) | `git archive HEAD` in a temp folder, 10 one-line mutations of `src/install/seed-secrets.ts` run against `test/seed-secrets.test.ts` | 8 caught (`M3` rename vs link, `M4` drop `rm`, `M5` drop `rm` `.catch`, `M6` empty `.catch`, `M7` `.catch` calls `fail`, `M8` drop `EEXIST`, `M9` drop generic `linkError`, `M10` drop `--help`). 2 survived: `M1` (echo refused arg on stderr, Finding 1) and `M2` (drop `.filter((arg) => arg !== '--')`, Finding 2) |
| Finding 1 repro and fix audit | `bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh`; then applied Finding 1 diff in a scratch copy (`git archive HEAD`), ran `tsc`, `eslint`, `vitest run test/seed-secrets.test.ts`, and re-ran the mutation | current HEAD: `SURVIVED` (22/22 pass, exit 1). Patched copy: `tsc` clean, `eslint` clean, 23/23 pass, mutation `CAUGHT` |
| Finding 2 fix audit | applied Finding 2 diff in a scratch copy (`git archive HEAD`), ran `tsc`, `eslint`, `vitest run test/seed-secrets.test.ts`, checked rendered test names, and removed the leading `--` strip to verify mutation detection | `tsc` clean, `eslint` clean, 24/24 pass, test names print full arg arrays (`[ '--', '--help' ]`), removing leading `--` strip `CAUGHT` |
| Shell env check (presence only) | `for N in LEADER_SECRET PRODUCER_SECRET PCO_CLIENT_ID PCO_SECRET SOPS_ENV_DIR PCO_ENV; do printenv "$N" >/dev/null && ...` | all 6 unset |
| Not run: full `pnpm test`, `pnpm test:scripts`, `pnpm test:e2e` | only `docs/install.md`, `src/install/seed-secrets.ts`, and `test/seed-secrets.test.ts` changed; no server, web, launcher, or shared code touched | targeted suites (61 tests across 4 files), `typecheck`, `lint`, `check:config`, and `check:private` ran |
| Not run: real `sops`, real install/seed, live devices | strictly off limits for this review; every proof used made-up values, temp folders, and fake `sops` | verified against fake `sops` and real macOS filesystem semantics |

**Overall:** The branch solidly fixes the core defects of `#257` and `#258`: `sops encrypt` writes to a unique temporary file beside `local.env`, POSIX `link` places it atomically so a file created while `sops` runs is never overwritten, partial and cleanup-failure paths are handled and tested, and `--help` / unexpected arguments no longer trigger seeding. One introduced MEDIUM finding blocks the PR: `seed-secrets.ts` deliberately suppresses echoing refused arguments so a mistyped secret never prints to stderr, yet the mutation that echoes `args[0]` passes every test in `test/seed-secrets.test.ts`. One LOW finding (dead `--` filtering alongside `args.includes('--help')`, plus a Vitest `it.for` title bug that prints `"--"` for the `['--', '--help']` test) can be taken cheaply in the same pass or filed as a follow-up.

## Approach decisions
- Atomic non-overwriting placement for `secrets:seed` (`#257`): `sops encrypt` writes to `${RELATIVE}.${process.pid}.${randomBytes(4).toString('hex')}` in the same directory with `--filename-override setlist-controller/local.env`, `link` puts it in place (returning `EEXIST` rather than replacing an existing entry), and `rm(..., { force: true }).catch(...)` cleans up while still reporting success and exit 0 if `local.env` was already linked and only cleanup failed.
- Argument handling for `secrets:seed` (`#258`): deliberately departs from the `#189`/`#190` `parseArgs` + `error.message` precedent (`src/lateness/main.ts:11-26`) for two reasons: `parseArgs` errors echo the unexpected argument (which could be a mistyped secret value), and `parseArgs` rejects `pnpm secrets:seed -- --help` because `pnpm@10.13.1` forwards `--` to the script. `--help` / `-h` print `USAGE` to stdout and exit 0; any other argument fails with exit 2 and prints only the static refusal plus `USAGE`.
- Guarding the no-echo invariant in `test/seed-secrets.test.ts`: include a known secret (`LEADER`) in the refused-argument cases and assert the first stderr line matches `'The seed takes no arguments, so nothing was seeded.'` verbatim. Finding 1.
- Cleanup fallback tests (`rm(...).catch(...)`) on macOS use `/usr/bin/chflags uappend` guarded by `it.skipIf(process.platform !== 'darwin')`, mirroring `test/install-secrets.test.ts:352`.

## Confirmed Issues

### 1. The refused-argument tests never verify that the refused argument is kept out of stderr, leaving the secret-leak guard unproven — MEDIUM
- **Location:** `test/seed-secrets.test.ts:230-239`, guarding `src/install/seed-secrets.ts:35-36`
- **Attribution:** introduced in `fbea44b5` (`setlist-controller#258 The seed takes no arguments, and --help seeds nothing`; `git log --oneline --reverse -S'The seed takes no arguments' 37b47bf0..HEAD` names `fbea44b5` alone, and `git show 37b47bf0:src/install/seed-secrets.ts` read no CLI arguments).
- **Real-world trigger:** none on current HEAD (the production code prints no argument today). The real-world path is a later edit that refactors `seed-secrets.ts` to `parseArgs` printing `error.message` (matching `src/lateness/main.ts` and the `#190` review's Finding 4) or echoes `args[0]` to make the error more specific: every test stays green, and mistyping a secret on `pnpm secrets:seed <secret>` prints that secret to stderr. Rated MEDIUM per `tautology-audit.md` (unproven coverage claim) and Nick's 2026-12-24 rule (secrets leak guard, matching `docs/reviews/setlist-controller-190/pre-pr-review-1.md` Finding 1).

**Evidence** —
```ts
// src/install/seed-secrets.ts:35-36
// The argument itself is not printed, since it could be a value typed by mistake.
if (args.length > 0) fail(`The seed takes no arguments, so nothing was seeded.\n\n${USAGE}`, 2);
```
```ts
// test/seed-secrets.test.ts:230-239
  it.for([['--dry-run'], ['local.env'], ['--help=no']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
    const setup = await setUp(onTestFinished);

    const result = await seed(setup, {}, args);

    expect(await setup.sops.runs()).toEqual([]);
    expect(await readdir(setup.envs)).toEqual([]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Usage: pnpm secrets:seed');
    expect(result.stdout).toBe('');
  });
```
**Failure mode** — `seed()` checks `result.stderr` against `VALUES` and the secret files, while `test/seed-secrets.test.ts:230` only passes `'--dry-run'`, `'local.env'`, and `'--help=no'` and only asserts `result.stderr` contains `'Usage: pnpm secrets:seed'`. Mutating `src/install/seed-secrets.ts:36` to echo `args[0]` (`Unknown argument ${args[0]}. The seed takes no arguments, so nothing was seeded.`) passes all 22 tests. Proved by `bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh`: `Tests 22 passed (22)`, `SURVIVED`, exit 1.

**Recommended fix** — Add `[LEADER]` to the refused-argument cases (so `seed()`'s secret-value scan catches an echoed secret anywhere in stdout or stderr) and assert the first line of stderr is exactly `'The seed takes no arguments, so nothing was seeded.'` (noting that `USAGE` legitimately contains `local.env`, so asserting the exact refusal line avoids a false failure on `['local.env']`). Verified in a scratch copy: `tsc` clean, `eslint` clean, 23/23 pass on HEAD, and `refused-arg-echoed.sh`'s mutation is `CAUGHT`.
```diff
--- a/test/seed-secrets.test.ts
+++ b/test/seed-secrets.test.ts
@@ -227,13 +227,14 @@
     expect(result.stderr).toBe('');
   });
 
-  it.for([['--dry-run'], ['local.env'], ['--help=no']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
+  it.for([['--dry-run'], ['local.env'], ['--help=no'], [LEADER]])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
 
     const result = await seed(setup, {}, args);
 
     expect(await setup.sops.runs()).toEqual([]);
     expect(await readdir(setup.envs)).toEqual([]);
     expect(result.code).toBe(2);
+    expect(result.stderr.split('\n')[0]).toBe('The seed takes no arguments, so nothing was seeded.');
     expect(result.stderr).toContain('Usage: pnpm secrets:seed');
     expect(result.stdout).toBe('');
   });
```

**Remediation brief**
- **Design intent:** `seed-secrets.ts` refuses every argument other than `--help` / `-h` before reading any file, and intentionally never prints the rejected argument because an operator could accidentally pass a secret value on the command line. `test/seed-secrets.test.ts` pins that rule so a future refactor (such as adopting `parseArgs`'s default error message) cannot silently start echoing arguments to stderr.
- **Full surface:** `test/seed-secrets.test.ts:230-239`. If Finding 2 is also taken in the same pass, combine this `[LEADER]` case and first-line assertion into Finding 2's `{ args: [...] }` table so both fixes share one `it.for` structure.
- **Must preserve:** `seed()`'s `VALUES` + `held` output check (`test/seed-secrets.test.ts:47-54`), exit code 2, empty stdout, no `sops` runs, empty `envs`, and `Usage: pnpm secrets:seed` in stderr for every refused argument (`test/seed-secrets.test.ts:230-239`).
- **Do not touch:** `src/install/seed-secrets.ts:35-36` (its runtime behavior already obeys the rule and deliberately avoids `parseArgs`; see Approach decisions and Reviewed and Dismissed).
- **Proof:** `bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh` prints `SURVIVED` and exits 1 now, and must print `CAUGHT` and exit 0 after. Then `pnpm exec vitest run test/seed-secrets.test.ts` and `pnpm typecheck && pnpm lint` must pass.

### 2. `.filter((arg) => arg !== '--')` is dead for `-- --help` because `args.includes('--help')` ignores extra arguments, and `it.for` prints `"--"` as the test name for `['--', '--help']` — LOW
- **Location:** `src/install/seed-secrets.ts:31-32` and `test/seed-secrets.test.ts:218-239`
- **Attribution:** introduced in `fbea44b5` (`setlist-controller#258 The seed takes no arguments, and --help seeds nothing`; `git log --oneline --reverse -S"filter((arg) => arg !== '--')" 37b47bf0..HEAD` names `fbea44b5` alone).
- **Real-world trigger:** running `pnpm secrets:seed --dry-run --help` exits 0 with usage instead of refusing the unknown flag with exit 2 (still seeding nothing), running `pnpm secrets:seed -- --` silently strips both `--` tokens and seeds, and Vitest's output reports `prints what it does for "--", runs no sops and writes nothing` for the `['--', '--help']` case even though passing bare `"--"` actually seeds. Rated LOW: `--dry-run --help` seeds nothing, lone `--` is the standard pnpm/POSIX empty-arguments separator, and `-- --` is a manufactured input.

**Evidence** —
```ts
// src/install/seed-secrets.ts:30-34
// pnpm hands on the -- that separates its own arguments from the script's.
const args = process.argv.slice(2).filter((arg) => arg !== '--');
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}
```
```ts
// test/seed-secrets.test.ts:218
  it.for([['--help'], ['-h'], ['--', '--help']])('prints what it does for %j, runs no sops and writes nothing', async (args, { onTestFinished }) => {
```
**Failure mode** — Because `args.includes('--help')` checks anywhere in `args`, deleting `.filter((arg) => arg !== '--')` on `src/install/seed-secrets.ts:31` still passes all 22 tests (proved by mutation `M2`: `SURVIVED`). Meanwhile, `node src/install/seed-secrets.ts --dry-run --help` prints `USAGE` and exits 0 (contradicting `docs/install.md:432`: "`--help` prints what it does, and any other argument is refused"), and Vitest formats `%j` on an array row by indexing into the first element, rendering the third test title as `prints what it does for "--", runs no sops and writes nothing`.

**Recommended fix** — Strip only a single leading `--` (the separator `pnpm` forwards) and require `args.length === 1` for `--help` / `-h`; pass object rows `{ args }` to `it.for` with `$args` in the title and cover `['--dry-run', '--help']` and `['--', '--']`. Verified in a scratch copy: `tsc` clean, `eslint` clean, 24/24 tests pass with full arg lists in test names (`[ '--', '--help' ]`), and removing the leading `--` strip is `CAUGHT`.
```diff
--- a/src/install/seed-secrets.ts
+++ b/src/install/seed-secrets.ts
@@ -28,8 +28,9 @@
 }
 
 // pnpm hands on the -- that separates its own arguments from the script's.
-const args = process.argv.slice(2).filter((arg) => arg !== '--');
-if (args.includes('--help') || args.includes('-h')) {
+const raw = process.argv.slice(2);
+const args = raw[0] === '--' ? raw.slice(1) : raw;
+if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
   console.log(USAGE);
   process.exit(0);
 }
--- a/test/seed-secrets.test.ts
+++ b/test/seed-secrets.test.ts
@@ -215,7 +215,7 @@
     expect(result.code).toBe(0);
   });
 
-  it.for([['--help'], ['-h'], ['--', '--help']])('prints what it does for %j, runs no sops and writes nothing', async (args, { onTestFinished }) => {
+  it.for([{ args: ['--help'] }, { args: ['-h'] }, { args: ['--', '--help'] }])('prints what it does for $args, runs no sops and writes nothing', async ({ args }, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
 
     const result = await seed(setup, {}, args);
@@ -227,7 +227,7 @@
     expect(result.stderr).toBe('');
   });
 
-  it.for([['--dry-run'], ['local.env'], ['--help=no']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
+  it.for([{ args: ['--dry-run'] }, { args: ['local.env'] }, { args: ['--help=no'] }, { args: ['--dry-run', '--help'] }, { args: ['--', '--'] }])('refuses $args with its usage, runs no sops and writes nothing', async ({ args }, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
 
     const result = await seed(setup, {}, args);
```

**Remediation brief**
- **Design intent:** `pnpm@10.13.1` forwards a single leading `--` separator when invoked as `pnpm secrets:seed -- <arg>`. Stripping only a leading `--` and matching `--help` / `-h` only when it is the sole remaining argument ensures `-- --help` works, makes the `--` strip load-bearing, and refuses mixed arguments like `--dry-run --help` or repeated `-- --` with exit 2.
- **Full surface:** `src/install/seed-secrets.ts:31-33` and `test/seed-secrets.test.ts:218-239`. Keep Finding 1's `{ args: [LEADER] }` case and first-line stderr assertion when applying both.
- **Must preserve:** `--help`, `-h`, and `-- --help` print `USAGE` to stdout and exit 0 with no `sops` run and empty `envs`; empty args (and `pnpm secrets:seed --`) still run the seed; all refused arguments exit 2 without echoing the argument (`test/seed-secrets.test.ts:218-239`).
- **Do not touch:** the comment at `src/install/seed-secrets.ts:30` (it accurately explains why a leading `--` is stripped) and `docs/install.md:432` (already matches this stricter behavior).
- **Proof:** `pnpm exec vitest run test/seed-secrets.test.ts` shows `[ '--', '--help' ]`, `[ '--dry-run', '--help' ]`, and `[ '--', '--' ]` all passing, and `pnpm typecheck && pnpm lint` exit 0.

## Needs Further Investigation
None. (Running the real `sops` binary against the real secrets repo and its `.sops.yaml` creation rule was off limits for this review, as in `#190`.)

## Reviewed and Dismissed
- `src/install/seed-secrets.ts:86-88` (`0600` unsearchable `setlist-controller/` directory causes `rm` to print `Could not delete ..., a second encrypted copy: EACCES ... Delete it by hand.` when `sops` fails without creating the file) — unlike `~/.config/setlist-controller` (where `docs/install.md` documents `chmod 600`), no doc or command sets `0600` on a directory inside the SOPS git repo (manufactured input), and because `sops` is an external binary, `seed-secrets.ts` must attempt `rm` on `code !== 0` to clean up partial writes.
- `src/install/seed-secrets.ts:44,85` (broken symlink at `setlist-controller/local.env`) — verified by execution: `existsSync` returns `false`, `sops` runs, POSIX `link(2)` fails with `EEXIST` without replacing the broken symlink, `rm` deletes the temp file, and the seed exits 1 with the `exists already` message.
- `src/install/seed-secrets.ts:44,85` (directory at `setlist-controller/local.env`, either pre-existing or created while `sops` runs) — verified by execution in both cases: exits 1 with `exists already`, preserves the directory, and leaves zero temp files.
- `src/install/seed-secrets.ts:71,85` (two concurrent `secrets:seed` runs racing) — verified by execution with a delayed fake `sops`: one exits 0 writing `local.env`, the other exits 1 with `exists already`, and only `local.env` remains.
- `src/install/seed-secrets.ts:31-36` (departing from `parseArgs` recorded in `#189`/`#190` Approach decisions) — justified because `parseArgs` echoes the rejected argument in its error message (risking leaking a mistyped secret) and rejects `pnpm secrets:seed -- --help` when `pnpm` forwards `--`; recorded in Approach decisions above.
- `test/seed-secrets.test.ts:200-204` (`onTestFinished` order for `/usr/bin/chflags nouappend`) — Vitest runs `onTestFinished` callbacks LIFO, so `nouappend` runs before `fakeRig`'s `rm`; verified zero leftover `seed-secrets-*` directories under `dist/`.
- `src/install/seed-secrets.ts:71-72` (real `sops` `--filename-override` + `--output` with same-directory `link`) — confirmed via getsops.io docs and `#190`'s source check; both paths sit in `dirname(target)` so `link(2)` never crosses filesystems.

## Minor / nits
- `src/install/seed-secrets.ts:87`: if `sops` fails partway (`code !== 0`) in an unremovable folder such as `uappend`, stderr calls the leftover file `"a second encrypted copy"` even though `local.env` was never written; calling it `"a temporary file"` when `code !== 0` would be slightly more accurate.
- `test/seed-secrets.test.ts:127,156,171`: `racing-sops` (added in `c2c0fd68`) and pre-existing `failing-sops` repeat the temporary `sops` bin wrapper that `sopsThat` factors out right below them (`leave-the-code-better`).

## Test quality
tests added: 10 (plus 1 modified) · green against `$BASE` (assert nothing new): 0 · removal tests: 0 · tautology / mutation gaps found: 2 (Finding 1: `M1` echoing the refused argument survives all 22 tests; Finding 2: `M2` removing `.filter((arg) => arg !== '--')` survives all 22 tests, and `it.for` renders `['--', '--help']` as `"--"`). All other 8 mutations (`rename` vs `link`, missing `rm`, missing `.catch`, empty `.catch`, `.catch` calling `fail`, missing `EEXIST`, missing generic `linkError`, missing `--help`) are caught by tests that state the broken rule.

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private` (tree and range), and `pnpm exec vitest run test/seed-secrets.test.ts test/install-secrets.test.ts test/leader-secret.test.ts test/package-script.test.ts` all pass. Note that the `uappend` test is properly guarded with `it.skipIf(process.platform !== 'darwin')` for `ubuntu-latest` CI.
- **Commit hygiene:** all three commits use the GitHub noreply address and pass `pnpm check:private --range 37b47bf0..HEAD`. Fix Finding 1 (and optionally Finding 2) before opening the PR; decide whether to commit this review doc and its `repro/` script or keep them untracked until ready.
- **Likely reviewer asks:** pin the no-echo invariant on refused CLI arguments (Finding 1), and tighten the `--` / `--help` check and `it.for` title (Finding 2).

## Verdict
**Not ready.** Fix **Finding 1 (MEDIUM)** before opening the PR so `test/seed-secrets.test.ts` pins the rule that a refused CLI argument is never echoed to stderr (verified by `bash docs/reviews/setlist-controller-257/repro/refused-arg-echoed.sh`). **Finding 2 (LOW)** is small and can either be folded into the same remediation pass or tracked as a follow-up.

## Remediation: 2026-12-27
| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `e5989fed` a test that a refused argument is never printed | `repro/refused-arg-echoed.sh` printed SURVIVED before and CAUGHT after | 0 | fixed, proved by execution |
| 2 (LOW) | not worked | | | deferred, listed in the pull request |
