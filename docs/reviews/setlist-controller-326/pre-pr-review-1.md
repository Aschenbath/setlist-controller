# Pre-PR review: setlist-controller#326 Epic range fixes (#255, #256, #257, #258)

**Branch:** `setlist-controller-326-range-fixes` vs `origin/main` (merge-base `ee92e7b837065817aae1b17f468ea00fa50c0476`, "Merge pull request #392 from nick-vogel/setlist-controller-257-seed-never-overwrites")
**Reviewed at:** HEAD `07061feb5833fbcf7d6c312a78262da99e1b2a0d` (`setlist-controller#257 A failed seed no longer claims a second encrypted copy`) + 0 files with uncommitted changes, 0 untracked files, 4 files total, +39 / −6 (`src/install/seed-secrets.ts`, `src/install/write-secrets.ts`, `test/install-secrets.test.ts`, `test/seed-secrets.test.ts`)
**Reviewed against:** epic `nick-vogel/setlist-controller#326` (including its epic-range review and adversarial attack comments at `ee92e7b8`), sub-issues `#255`, `#256`, `#257`, `#258`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/`, `~/.claude/docs/review/rules/`, `docs/install.md` (sections 4 and 8), and the Approach decisions of `docs/reviews/setlist-controller-254/pre-pr-review-2.md` and `docs/reviews/setlist-controller-257/pre-pr-review-2.md`. Run with `--fresh`.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Working surface, SHAs, commit metadata, and em-dash scan | Local-ref `git merge-base origin/main HEAD` (`ee92e7b8`), `git diff --stat`, `git status --porcelain`, `git cat-file -t` on all cited SHAs, `git log --format='%h %ae %ce %s'`, and added-line em-dash grep | Clean tree; 4 commits (`a0f006d8`, `383d6911`, `a2cf91c2`, `07061feb`), 4 files (+39 / −6); all cited SHAs resolve as commits; all commits use the GitHub noreply address; zero em-dashes in added lines |
| Dependencies | `ls node_modules/.bin` | Present (`eslint`, `playwright`, `tsc`, `tsserver`, `vite`, `vitest`) |
| Typecheck | `pnpm typecheck` | Pass (exit 0) |
| Lint | `pnpm lint` | Pass (exit 0) |
| Stage config check | `pnpm check:config` | Pass (exit 0) |
| Public repository guard (tree and commit range) | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` | Pass (exit 0 on both) |
| Secrets and seed suites (this 86-char checkout) | `pnpm exec vitest run --reporter=verbose test/install-secrets.test.ts test/seed-secrets.test.ts` | Pass: 54/54 (29 in `test/install-secrets.test.ts`, 25 in `test/seed-secrets.test.ts`); verbose output confirmed `['--', '--']` renders as `refuses the argument "--"` (Finding 1) |
| Install and recording script suites | `pnpm test:scripts` (`test/eos-recording-scripts.test.ts`, `test/install-launcher-scripts.test.ts`) | Pass: 94/94 across 2 files |
| Long-path `#256` repro and 194-char checkout run | `bash docs/reviews/setlist-controller-254/repro/ulimit-record-overflow.sh` plus `git archive HEAD` into a 194-char `mktemp -d` checkout running `vitest run test/install-secrets.test.ts` | Repro prints `PASS` (exit 0); 194-char checkout passes 29/29 |
| `#256` mutation check on 194-char checkout | Moved `waiting.set(target, temporary)` after `file.writeFile(text)` in the 194-char temp copy and ran the partial-write test | Caught (`AssertionError: expected [ …(4) ] to deeply equal [ …(3) ]`, naming leftover `pco.env.<pid>.<hex>`) |
| Tautology audit (base oracle at `ee92e7b8`) | `git archive ee92e7b8` into a 63-char `mktemp -d` folder (no `git worktree add`), symlinked `node_modules`, copied HEAD's `test/install-secrets.test.ts` and `test/seed-secrets.test.ts`, ran Vitest | 3 failed, 51 passed: all 3 new test cases (`counts a file that already held its value`, `does not claim a second copy`, and `['--', '--']`) failed on real assertions at `$BASE`; the modified `ulimit` test passed on the 63-char path because the overflow triggers at ≥ 107 chars (proved red at `$BASE` in the epic-range review). Removal tests: 0 |
| Mutation checks on `seed-secrets.ts` | In a `mktemp -d` `git archive HEAD` copy: (A) replaced `process.argv.slice(process.argv[2] === '--' ? 3 : 2)` with `process.argv.slice(2)`; (B) replaced `code === 0 && !linkError` with `false` | Both mutations survived 25/25 in `test/seed-secrets.test.ts`: Mutation A confirms the single-`--` branch is uncovered (Finding 1); Mutation B is noted under Minor / nits |
| Real `pnpm` `--` forwarding probe | Ran a harmless `node echo-argv.mjs` script via `pnpm --silent` in `mktemp -d` with no args, `--`, `-- --`, `-- --help`, `--help`, and `-- -- --` | Confirmed `pnpm@10.13.1` forwards `[]`, `["--"]`, `["--","--"]`, `["--","--help"]`, `["--help"]`, and `["--","--","--"]` |
| Direct edge-case proofs in `mktemp -d` rigs (fake `sops`, made-up values) | (1) `seed-secrets.ts --` (single separator); (2) `seed-secrets.ts` when `link` returns `EEXIST` and `rm` fails on `chflags uappend`; (3) `write-secrets.ts` with unchanged leader, changed producer, and `chflags uchg` token | (1) Exit 0, wrote `local.env`; (2) Exit 1 with `exists already`, `local.env` kept intact, stderr said `which sops may have left` and `Delete it by hand if it is there.`; (3) Exit 1, stderr reported `Changed: .../producer-secret. Not changed: .../leader-secret, .../pco.env.` |
| Not run: full `pnpm test` and `pnpm test:e2e` | Only `src/install/seed-secrets.ts`, `src/install/write-secrets.ts`, `test/install-secrets.test.ts`, and `test/seed-secrets.test.ts` changed; no server, web, or shared code touched | Targeted suites (148 tests across 4 files), `typecheck`, `lint`, `check:config`, and `check:private` ran |
| Not run: real `sops`, real install/seed, installed app support copy, live devices | Strictly off limits for this review; all proofs used made-up values, temp folders, and fake `sops` | Verified against fake `sops` and real macOS filesystem semantics |

**Overall:** All four commits cleanly fix the four MEDIUM blockers found by the epic `#326` range review and adversarial pass (`#256` long-path `ulimit` overflow, `#258` repeated `-- --`, `#255` partial-install unchanged-file omission, and `#257` false "second encrypted copy" warning on a failed seed), with every fix proved by execution and zero regressions across 148 tests, typecheck, lint, config, and private checks. Only one **LOW** test-quality finding remains: adding `['--', '--']` to the array-of-arrays `it.for` in `test/seed-secrets.test.ts` causes Vitest to render its title as `refuses the argument "--"` (the opposite of how bare `--` behaves), and no test exercises the single-`--` path so deleting the leading-`--` strip leaves all 25 tests green. Zero CRITICAL, HIGH, or MEDIUM findings remain, so the branch is ready to open a PR.

## Approach decisions

- Stripping the four secret names from the installing shell uses bash's builtin `unset` in `scripts/install-secrets.sh` before `exec sops exec-env`. Carried from `#254` review 2.
- Staging every changed secret file to a temporary file before renaming any target handles `#255`; on a partial rename failure, the `Not changed:` list is derived from all `targets` in order excluding `placed` (`a2cf91c2`), keeping `waiting` strictly for pending renames and cleanup. Carried from `#254` review 2 and `#326` epic-range attack finding 2.
- Isolating the `ulimit -f 1` partial-write test from `fake-sops`'s record file uses `FAKE_SOPS_RECORD: '/dev/null'` on that `step()` call (`a0f006d8`). Carried from `#326` epic-range review 1 finding 1.
- Atomic non-overwriting placement for `secrets:seed` (`#257`) distinguishes `code === 0 && !linkError` ("a second encrypted copy") from encryption or link failures ("which sops may have left") in the `rm(...).catch(...)` warning (`07061feb`). Carried from `#257` review 2 and `#326` epic-range attack finding 3.
- Argument handling for `secrets:seed` (`#258`) strips at most one leading `--` (`process.argv[2] === '--' ? 3 : 2`, `383d6911`) without using `parseArgs` + `error.message` so refused arguments are never echoed. Carried from `#257` review 2 and `#326` epic-range attack finding 1.

## Prior-review closure

Epic `#326`'s range review (`pre-pr-review-1.md`) and adversarial pass (`pre-pr-review-2.md`) at `ee92e7b8` confirmed 4 MEDIUM findings and 1 LOW finding:

- **Fully fixed (4 of 5):**
  - Epic review 1, Finding 1 (MEDIUM, `#256`, `a0f006d8`) — closed. `ulimit-record-overflow.sh` prints `PASS`, a 194-char temp checkout passes 29/29 in `test/install-secrets.test.ts`, and moving `waiting.set` after `file.writeFile` is still caught on the 194-char path.
  - Epic attack, Finding 1 (MEDIUM, `#258`, `383d6911`) — closed. `['--', '--']` fails at `$BASE` (`ee92e7b8`) and passes at `HEAD` with exit 2, zero `sops` runs, and empty `envs`; single `--` still runs the seed (`rc=0`).
  - Epic attack, Finding 2 (MEDIUM, `#255`, `a2cf91c2`) — closed. Partial rename failure with a matching token now lists all three files across `Changed:` and `Not changed:`, verified both by the new test (red at `$BASE`, green at `HEAD`) and on the unchanged-leader + locked-token permutation.
  - Epic attack, Finding 3 (MEDIUM, `#257`, `07061feb`) — closed. An inaccessible `0600` folder where `sops` writes nothing now warns `which sops may have left ... Delete it by hand if it is there.` instead of claiming `a second encrypted copy` (red at `$BASE`, green at `HEAD`), and a link `EEXIST` + `uappend` failure likewise avoids the false claim.
- **Partially fixed:** 0.
- **Untouched / deferred (1 of 5):**
  - Epic review 1, Finding 2 (LOW, `#258`: `pnpm secrets:seed --dry-run --help` prints help instead of refusing `--dry-run`, and line 235's `it.for` renders `"--"` for `['--', '--help']`) — explicitly recorded as deferred LOW on `#326`, with its second-`--` part fixed in `383d6911`.

## Confirmed Issues

### 1. The new `['--', '--']` test renders its title as `refuses the argument "--"`, and the single-`--` branch in `seed-secrets.ts` is uncovered by the suite — LOW

- **Location:** `test/seed-secrets.test.ts:247` (alongside pre-existing `test/seed-secrets.test.ts:235`) and `src/install/seed-secrets.ts:31`
- **Attribution:** introduced for the `['--', '--']` title (`383d6911`, `setlist-controller#258 The seed refuses a second -- like any other argument`; `git show ee92e7b8:test/seed-secrets.test.ts` has no `['--', '--']` entry) and pre-existing, exposed for the uncovered leading-`--` strip (`git show ee92e7b8:src/install/seed-secrets.ts | grep -n -A2 'const args'` shows the prior `.filter((arg) => arg !== '--')`, which `383d6911` rewrote to `process.argv.slice(process.argv[2] === '--' ? 3 : 2)` while still leaving no test that fails if the strip is deleted).
- **Real-world trigger:** Reading verbose Vitest output or a failure log for `test/seed-secrets.test.ts` shows two contradictory titles for bare `"--"` (`prints what it does for "--"` and `refuses the argument "--"`), while bare `"--"` actually runs the seed; and a later edit that simplifies `src/install/seed-secrets.ts:31` to `process.argv.slice(2)` breaks `pnpm secrets:seed --` while all 25 tests stay green. Rated **LOW** because runtime behavior on `HEAD` is correct for `[]`, `['--']`, `['--', '--']`, and `['--', '--help']` (verified by execution), removing the strip would fail closed with exit 2 rather than leaking or overwriting secrets, and the sibling `--dry-run --help` / line 235 `%j` issue was already deferred as LOW on `#326`.

**Evidence** —
```ts
// src/install/seed-secrets.ts:30-35
// pnpm hands on the -- that separates its own arguments from the script's.
const args = process.argv.slice(process.argv[2] === '--' ? 3 : 2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}
```
```ts
// test/seed-secrets.test.ts:247
  it.for([['--dry-run'], ['local.env'], ['--help=no'], [LEADER], ['--', '--']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
```

**Failure mode** — In Vitest `it.for` with an array-of-arrays table, `%j` formats only the first element of each row, so `['--', '--']` runs with `args = ['--', '--']` but reports `✓ test/seed-secrets.test.ts > the seed command > refuses the argument "--" with its usage, runs no sops and writes nothing` (observed in `vitest run --reporter=verbose`), contradicting `tests-state-a-rule` because a single `--` is accepted rather than refused. Separately, mutating `src/install/seed-secrets.ts:31` to `const args = process.argv.slice(2);` in a `mktemp -d` copy of `HEAD` passed 25/25 tests in `test/seed-secrets.test.ts` because `['--', '--help']` still matches `args.includes('--help')` and no test runs `seed(setup, {}, ['--'])`.

**Recommended fix** — Use object rows with `$args` in both `it.for` tables so Vitest prints the full argument array, and add a test that a single leading `'--'` runs the seed cleanly (which kills the `process.argv.slice(2)` mutation).
```diff
--- a/test/seed-secrets.test.ts
+++ b/test/seed-secrets.test.ts
@@ -232,7 +232,17 @@
     expect(result.stderr).not.toContain('a second encrypted copy');
   });
 
-  it.for([['--help'], ['-h'], ['--', '--help']])('prints what it does for %j, runs no sops and writes nothing', async (args, { onTestFinished }) => {
+  it('runs the seed when pnpm forwards a single -- with no arguments', async ({ onTestFinished }) => {
+    const setup = await setUp(onTestFinished);
+
+    const result = await seed(setup, {}, ['--']);
+
+    expect(result.stderr).toBe('');
+    expect(result.code).toBe(0);
+    expect(await setup.sops.runs()).toHaveLength(1);
+    expect(await readdir(dirname(sopsFile(setup.envs)))).toEqual(['local.env']);
+  });
+
+  it.for([{ args: ['--help'] }, { args: ['-h'] }, { args: ['--', '--help'] }])('prints what it does for $args, runs no sops and writes nothing', async ({ args }, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
 
     const result = await seed(setup, {}, args);
@@ -244,7 +254,7 @@
     expect(result.stderr).toBe('');
   });
 
-  it.for([['--dry-run'], ['local.env'], ['--help=no'], [LEADER], ['--', '--']])('refuses the argument %j with its usage, runs no sops and writes nothing', async (args, { onTestFinished }) => {
+  it.for([{ args: ['--dry-run'] }, { args: ['local.env'] }, { args: ['--help=no'] }, { args: [LEADER] }, { args: ['--', '--'] }])('refuses the arguments $args with its usage, runs no sops and writes nothing', async ({ args }, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
 
     const result = await seed(setup, {}, args);
```

**Remediation brief**
- **Design intent:** `pnpm@10.13.1` forwards a single leading `--` separator into `process.argv[2]` when a script is invoked with `--`. `seed-secrets.ts` strips only that first `--`, so `['--']` runs the seed, `['--', '--help']` prints usage, and `['--', '--']` is refused with exit 2 without echoing any argument. The test titles must state the exact argument tuple under test, and the suite must fail if the single-`--` strip is removed.
- **Full surface:** `test/seed-secrets.test.ts:235-258`. `src/install/seed-secrets.ts:31` already implements the correct single-`--` behavior and needs no change unless also folding in deferred `#326` review 1 Finding 2 (`--dry-run --help`).
- **Must preserve:** All 25 existing tests in `test/seed-secrets.test.ts`, including exact line-1 refusal (`'The seed takes no arguments, so nothing was seeded.'`), no secret or argument echoed on stderr/stdout (`seed()` scans `VALUES`), and exit codes `0` (help and single-`--` seed) and `2` (refused args).
- **Do not touch:** `src/install/seed-secrets.ts:30-37` (runtime argument handling verified in Reviewed and Dismissed) and `src/install/seed-secrets.ts:86-93` (atomic placement and cleanup warning).
- **Proof:** Run `pnpm exec vitest run --reporter=verbose test/seed-secrets.test.ts` from the repo root. Now it prints `refuses the argument "--"` and passes 25/25 even if `src/install/seed-secrets.ts:31` is mutated to `process.argv.slice(2)`. After the fix it must print `[ '--', '--' ]` and `[ '--', '--help' ]` in the test names, pass 26/26, and fail the new single-`--` test if `process.argv[2] === '--' ? 3 : 2` is changed to `2`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `test/install-secrets.test.ts:334-335` (`FAKE_SOPS_RECORD: '/dev/null'` and its load-bearing comment) — verified by `ulimit-record-overflow.sh` (`PASS`), a 194-char checkout run (29/29), and Mutation C (moving `waiting.set` after `writeFile` is still caught on the 194-char path); `/dev/null` is unaffected by `RLIMIT_FSIZE` and the comment explains why the override exists.
- `src/install/write-secrets.ts:56` (`targets.map(({ path }) => path).filter((path) => !placed.includes(path))`) — verified on all partial-rename permutations (including unchanged token + locked producer, and unchanged leader + changed producer + locked token); when `placed.length === 0` (including unchanged leader + locked producer), it still reports `'No secret was written.'`, and the stale comment removed on line 56 belonged to the old `waiting.keys()` implementation.
- `src/install/seed-secrets.ts:31` (`process.argv.slice(process.argv[2] === '--' ? 3 : 2)`) — verified against real `pnpm@10.13.1` argument forwarding: `[]` and `['--']` run the seed (`rc=0`), `['--', '--help']` prints usage (`rc=0`), and `['--', '--']` is refused with exit 2 and no `sops` run.
- `src/install/seed-secrets.ts:88-89` (`code === 0 && !linkError` ternary in `rm(...).catch(...)`) — verified across all three outcome classes: `code === 0 && !linkError` (existing `uappend` test, exit 0), `code !== 0` (new `0600` folder test, exit 7, no `"a second encrypted copy"`), and `code === 0 && linkError` (verified directly with `EEXIST` + `uappend`: exit 1 with `exists already`, existing `local.env` intact, stderr says `which sops may have left` and `Delete it by hand if it is there.`).
- `test/seed-secrets.test.ts:218-233` (`does not claim a second copy when sops wrote none and the folder cannot be entered`) — verified red against `$BASE` (`ee92e7b8`), green at `HEAD`, restores `0o755` both before `readdir` and in `onTestFinished` (LIFO before `fakeRig` teardown), and asserts empty directory, original exit code 7, original failure line, and cleanup warning wording.
- Comment hygiene across all 4 touched files — only one comment was added (`test/install-secrets.test.ts:334`, load-bearing) and one stale comment was removed (`src/install/write-secrets.ts:56`).

## Minor / nits

- `test/seed-secrets.test.ts:201-216` (`still says it wrote the file when the temporary one cannot be deleted, and names that one`) does not assert `'a second encrypted copy'`, so mutating `code === 0 && !linkError` to `false` leaves all 25 tests green (the fallback phrasing `"which sops may have left"` is still accurate in that case).
- `test/install-secrets.test.ts:307-320` (`counts a file that already held its value among the ones that did not change`) asserts `result.status` and `result.stderr` without re-asserting `homeFiles(setup.rig)`; on-disk preservation on a locked producer rename is already asserted by the adjacent test at lines 287-305.

## Test quality

Tests added or modified: 3 new test cases (`counts a file that already held its value among the ones that did not change` in `test/install-secrets.test.ts`, `does not claim a second copy when sops wrote none and the folder cannot be entered` and `['--', '--']` in `test/seed-secrets.test.ts`) plus 1 modified test (`leaves no temporary file holding a secret when a write fails part way, as on a full disk` in `test/install-secrets.test.ts`) · green against `$BASE` (`ee92e7b8`, assert nothing new): 0 (all 3 new test cases failed on real assertions at `$BASE`; the modified `ulimit` test fails at `$BASE` on checkout paths ≥ 107 chars and passes at `HEAD` up to 194 chars) · removal tests: 0 · tautology / reliability defects found: 1 LOW (Finding 1: `['--', '--']` title renders as `"--"` under `it.for` `%j`, and `process.argv[2] === '--' ? 3 : 2` is not exercised on a single-`--` run).

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private` (tree and `origin/main..HEAD`), `test/install-secrets.test.ts` (29/29, including on a 194-char checkout), `test/seed-secrets.test.ts` (25/25), and `pnpm test:scripts` (94/94) all pass at `07061feb`. Run the full `pnpm test` before final merge per repo rules.
- **Commit hygiene:** All 4 commits use the GitHub noreply address, carry no AI attribution, and pass `pnpm check:private --range origin/main..HEAD`. Working tree had 0 uncommitted changes before this review doc; commit `docs/reviews/setlist-controller-326/pre-pr-review-1.md` with the subject `setlist-controller#326 pre-PR review 1` if keeping the review trail.
- **Likely reviewer asks:** None blocking; mention that Finding 1 (LOW) and the earlier deferred LOW from epic review 1 Finding 2 (`--dry-run --help` and line 235's `it.for` title) can be grouped into one small cleanup if desired.

## Verdict

**Ready to open a PR, with follow-ups.** All four MEDIUM blockers from the epic `#326` range review and adversarial pass are closed and proved by execution, with zero regressions and zero CRITICAL, HIGH, or MEDIUM findings. The one confirmed **LOW** finding (Finding 1: `['--', '--']` test title rendering and single-`--` test coverage in `test/seed-secrets.test.ts`) does not block opening the PR.
