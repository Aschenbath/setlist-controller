# Pre-PR review: setlist-controller#408 Cut repeated tests of the ATEM, the connections, the hub and the scripts

**Branch:** `setlist-controller-408-connection-tests` vs `origin/main` (merge-base `eea184f5822074701ee0f25e2ef8d897b674f4d9`, "Merge pull request #416 from nick-vogel/setlist-controller-402-template-colour")
**Reviewed at:** HEAD `60f0a68e01afc6bc34d446c477920fc8a479e926` ("setlist-controller#408 Say where the ATEM library types are checked, now that no test pins them"), clean starting tree (0 uncommitted changes, 0 untracked files); 40 files changed, +191 / −1748 against merge-base across 6 commits:
- `42611696d9f5ce57cae75c04831e78b48203bb05` ("setlist-controller#408 Drop the ATEM tests another test already holds, and share the set-up of the rest")
- `6ac0eca0dcf44b1701f5c00715c8014d361c32a3` ("setlist-controller#408 Drop the connection and pause rule tests another test already holds")
- `206cadfa22836de2454536d8117fb957b7ec07e1` ("setlist-controller#408 Drop the hub, device, message and pedal tests another test already holds")
- `439a0fe9c617ce5a92af6d4903e5114f3cc97b67` ("setlist-controller#408 Drop the install, launcher and script tests another test already holds")
- `08affa5a5364bbc71c222c6542464d1cd927543c` ("setlist-controller#408 Drop the start-up, flag, loader and set file tests another test already holds")
- `60f0a68e01afc6bc34d446c477920fc8a479e926` ("setlist-controller#408 Say where the ATEM library types are checked, now that no test pins them")
**Reviewed against:** `nick-vogel/setlist-controller#408`, parent epic `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and the global review rules (`test-every-fallback-path`, `tests-state-a-rule`, `tests-can-go-red`, `comments-must-be-load-bearing`, `whole-surface-of-a-change`, `leave-the-code-better`, `nearest-in-repo-precedent`).
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon, high) + verify pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Working surface & refs | `git merge-base`, `git diff --stat`, `git diff --name-status`, `git status --porcelain`, `git cat-file -t` | Clean starting tree; 40 files (+191 / −1748) across 6 commits; all cited SHAs verified as commits. |
| Typecheck | `pnpm typecheck` | Passed (exit 0). |
| Lint | `pnpm lint` | Passed (exit 0). |
| Config validation | `pnpm check:config` | Passed (exit 0). |
| Public repository check | `pnpm check:private --range origin/main..HEAD` | Passed (exit 0). |
| Default test suite | `pnpm test` | 156 test files passed, 4052 passed, 6 skipped (170.80s). |
| Scripts test suite | `pnpm test:scripts` | 2 test files passed, 89 passed (78.88s), covering `test/install-launcher-scripts.test.ts`. |
| Contract, skill & E2E suites | Not run | No files under `test/contract-*.test.ts`, `test/build-set-skill*.test.ts`, or `e2e/` were touched; E2E requires Playwright browser launch. |
| Deleted fixture & helper references | `git grep` across repo for deleted fixtures (`atem-and-fake.json`, `atem-bad-section.json`, `atem-pro-media-player.json`) and removed/unexported helpers (`restartFailsOutright`, `scriptEntry`) | Zero remaining live references; all remaining fixtures in `test/fixtures/connections/` are still referenced. |
| Base-checkout tautology oracle (Phase 4.5) | Not run | Non-Claude review rule forbids `git worktree add`; branch adds zero new tests (only deletes/merges existing tests and refactors setup helpers), and all 191 inserted lines were audited statically for tautology and removal-test shapes. |
| Finding 1 proof (`seed-secrets` cleanup `.catch`) | `node docs/reviews/setlist-controller-408/repro/review-1-seed-secrets-rm-catch.mjs` | **Confirmed (red, exit 1):** removing `rm(...).catch(...)` in `src/install/seed-secrets.ts:86-89` leaves all 22 tests in `test/seed-secrets.test.ts` passing. |
| Finding 2 proof (`atem` naming + start double failure) | `node docs/reviews/setlist-controller-408/repro/review-1-atem-name-and-start-fail.mjs` | **Confirmed (red, exit 1):** swallowing `startRecording()` rejections after `nameRecording()` fails in `src/server/atem.ts:442-447` leaves all 113 tests in `test/atem.test.ts` passing. |
| Finding 3 proof (`scrub-pco-fixtures` default paths) | One-off mutation of `scripts/scrub-pco-fixtures.mjs:20-21` defaults to `/nonexistent/raw` and `/nonexistent/out` in `mktemp -d`, running `vitest run test/scrub-pco-fixtures.test.ts` | **Confirmed:** all 4 tests in `test/scrub-pco-fixtures.test.ts` passed (`exit 0`) with broken default paths. |

**Overall:** The typecheck, lint, config check, private check, default suite (4052 tests), and scripts suite (89 tests) are green, and the vast majority of the 40-file test reduction genuinely removes duplicates whose production branches remain pinned by surviving tests. However, two cuts violate `#408`'s core acceptance criterion ("For each test that goes, a test that stays fails for the same mistake") and the global rule `test-every-fallback-path` by deleting the sole tests of real failure-fallback handlers in `src/install/seed-secrets.ts` (secrets seeding) and `src/server/atem.ts` (ATEM recording start). Restore those tests before opening the PR; one additional cut in `test/scrub-pco-fixtures.test.ts` (offline developer helper script) is a LOW follow-up.

## Approach decisions
- **Fallback failure coverage (`test-every-fallback-path`, `#408` AC 2):** Every catch/cleanup/fallback path in production code keeps a test where the fallback itself fails; when a test-cutting pass deletes the sole test of a fallback failure, restore the original test rather than leaving the branch guarded only by single-fault happy-fallback tests.

## Confirmed Issues

### 1. Deleting both temporary-file cleanup failure tests leaves `src/install/seed-secrets.ts`'s `rm(...).catch(...)` fallback completely untested — MEDIUM
- **Location:** `test/seed-secrets.test.ts:186` (deleted in `439a0fe9c617ce5a92af6d4903e5114f3cc97b67`, covering `src/install/seed-secrets.ts:85-92`)
- **Attribution:** Introduced — `git show eea184f5822074701ee0f25e2ef8d897b674f4d9:test/seed-secrets.test.ts | grep -n "still says it wrote\|does not claim a second copy"` shows both tests existed at lines 201 and 218 on merge-base and were removed in `439a0fe9`.
- **Real-world trigger:** An operator runs `pnpm secrets:seed` against a secrets repository folder with restricted permissions or an append-only flag, so removing the temporary encrypted file beside `setlist-controller/local.env` fails after `link()` succeeds (committed state must still report `Wrote ...` and exit 0 while naming the leftover encrypted copy to delete by hand) or after `sops encrypt` fails (original exit code and `sops encrypt failed` message must still surface without falsely claiming a second encrypted copy). Touches secrets (`LEADER_SECRET`, `PRODUCER_SECRET`, `PCO_CLIENT_ID`, `PCO_SECRET`) with a real operator path, so per policy it cannot be LOW.

**Evidence** — `src/install/seed-secrets.ts:85-92`:
```ts
const linkError = code === 0 ? await link(join(root, encrypted), target).then(() => undefined, (error: NodeJS.ErrnoException) => error) : undefined;
await rm(join(root, encrypted), { force: true }).catch((error: Error) => {
  const [what, remedy] = code === 0 && !linkError ? ['a second encrypted copy', 'Delete it by hand.'] : ['which sops may have left', 'Delete it by hand if it is there.'];
  console.error(`Could not delete ${join(root, encrypted)}, ${what}: ${error.message}. ${remedy}`);
});
if (code !== 0) fail(`sops encrypt failed, so ${target} was not written.`, code);
if (linkError?.code === 'EEXIST') fail(exists);
if (linkError) fail(`Could not write ${target}: ${linkError.message}. Nothing was seeded.`);
```

**Failure mode** — `git grep -n "seed-secrets\|secrets:seed" test/` confirms `test/seed-secrets.test.ts` is the only test file for `src/install/seed-secrets.ts`. Executed proof (`node docs/reviews/setlist-controller-408/repro/review-1-seed-secrets-rm-catch.mjs`): deleting the entire `.catch(...)` handler at `src/install/seed-secrets.ts:86-89` still passes all 22 remaining tests in `test/seed-secrets.test.ts`. Without that handler, a cleanup `rm` failure rejects unhandled, breaking `test-every-fallback-path` (failing an already-committed write and swallowing `sops`'s exit code and error) and violating `#408` AC 2 ("For each test that goes, a test that stays fails for the same mistake").

**Recommended fix** — Restore the `spawnSync` import and both cleanup-failure tests in `test/seed-secrets.test.ts`:
```diff
--- a/test/seed-secrets.test.ts
+++ b/test/seed-secrets.test.ts
@@ -1,3 +1,4 @@
+import { spawnSync } from 'node:child_process';
 import { existsSync, readFileSync } from 'node:fs';
 import { chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
 import { dirname, join } from 'node:path';
@@ -184,6 +185,39 @@ describe('the seed command', () => {
     expect(result.stderr).toContain('Nothing was seeded.');
   });
 
+  it.skipIf(process.platform !== 'darwin')('still says it wrote the file when the temporary one cannot be deleted, and names that one', async ({ onTestFinished }) => {
+    const setup = await setUp(onTestFinished);
+    const folder = dirname(sopsFile(setup.envs));
+    onTestFinished(() => void spawnSync('/usr/bin/chflags', ['nouappend', folder]));
+
+    const result = await seed(setup, await sopsThat(setup, `echo encrypted > "$OUT"\n/usr/bin/chflags uappend '${folder}'`));
+
+    const left = (await readdir(folder)).filter((name) => name !== 'local.env');
+    expect(left).toHaveLength(1);
+    expect(await readFile(sopsFile(setup.envs), 'utf8')).toBe('encrypted\n');
+    expect(result.stderr.trim().split('\n')).toHaveLength(1);
+    expect(result.stderr).toContain(`Could not delete ${join(folder, left[0]!)}`);
+    expect(result.stdout).toContain(`Wrote ${sopsFile(setup.envs)}.`);
+    expect(result.code).toBe(0);
+  });
+
+  it('does not claim a second copy when sops wrote none and the folder cannot be entered', async ({ onTestFinished }) => {
+    const setup = await setUp(onTestFinished);
+    const folder = dirname(sopsFile(setup.envs));
+    await mkdir(folder);
+    await chmod(folder, 0o600);
+    onTestFinished(() => chmod(folder, 0o755));
+
+    const result = await seed(setup, await sopsThat(setup, 'echo encrypted 2>/dev/null > "$OUT" || exit 7'));
+
+    await chmod(folder, 0o755);
+    expect(await readdir(folder)).toEqual([]);
+    expect(result.code).toBe(7);
+    expect(result.stderr).toContain(`sops encrypt failed, so ${sopsFile(setup.envs)} was not written.`);
+    expect(result.stderr).toMatch(/Could not delete .*local\.env\.\d+\.[0-9a-f]{8}, which sops may have left: EACCES.*Delete it by hand if it is there\./);
+    expect(result.stderr).not.toContain('a second encrypted copy');
+  });
+
   it.for([['--help'], ['-h'], ['--', '--help']])('prints what it does for %j, runs no sops and writes nothing', async (args, { onTestFinished }) => {
     const setup = await setUp(onTestFinished);
```

**Remediation brief**
- **Design intent:** `src/install/seed-secrets.ts` encrypts secrets to a temporary sibling file and uses `link()` so an existing `local.env` is never overwritten, then deletes the temporary file in `rm(...).catch(...)`. Both branches of that cleanup `.catch(...)` are load-bearing: (1) when `link()` already committed `local.env`, a failed `rm` must still exit 0, print `Wrote ...`, and name the leftover encrypted copy for hand deletion (tested on macOS with `chflags uappend` on `folder`, with `onTestFinished` restoring `nouappend` before setting the flag so temp cleanup always succeeds even on assertion failure); (2) when `sops` failed before writing and `folder` is mode `0o600`, `rm` fails with `EACCES`, must preserve `sops`'s exit code and error line, and must warn "which sops may have left" instead of "a second encrypted copy".
- **Full surface:** `test/seed-secrets.test.ts:1` (restore `spawnSync` import) and `test/seed-secrets.test.ts:185` (restore both tests). No change to `src/install/seed-secrets.ts`.
- **Must preserve:** All 22 existing tests in `test/seed-secrets.test.ts`, the `seed()` helper's secret-leak check (`stdout`/`stderr` never hold any secret value), and `onTestFinished` cleanup (`chflags nouappend` and `chmod 0o755`) so `fakeRig` temp folder removal never fails with `EPERM`/`EACCES`.
- **Do not touch:** The merged `sops` failure test at `test/seed-secrets.test.ts:165-173` (cleared in Reviewed and Dismissed: it preserves exit-code and stderr assertions from the deleted `failing-sops` test).
- **Proof:** `node docs/reviews/setlist-controller-408/repro/review-1-seed-secrets-rm-catch.mjs` (currently exits 1; must exit 0 after fix) and `pnpm exec vitest run test/seed-secrets.test.ts` (all 24 tests pass on macOS).

### 2. Deleting the combined naming-and-start failure test leaves the ATEM `Start recording` fallback path's own failure untested — MEDIUM
- **Location:** `test/atem.test.ts:919` (deleted in `42611696d9f5ce57cae75c04831e78b48203bb05`, covering `src/server/atem.ts:441-455`)
- **Attribution:** Introduced — `git show eea184f5822074701ee0f25e2ef8d897b674f4d9:test/atem.test.ts | grep -n "turns the row red with the Start's own failure"` shows the test existed at line 1335 on merge-base and was removed in `42611696`.
- **Real-world trigger:** During a service, the producer presses Start recording while the ATEM's socket process is closed (`Socket process is not open`). Because `nameRecording` runs before `startRecording` on the same closed socket, **both** commands reject in practice; the adapter must log the naming error, still attempt `startRecording`, and turn the producer row red with the Start failure rather than silently failing.

**Evidence** — `src/server/atem.ts:441-455`:
```ts
      const asked =
        command === 'start'
          ? switcher
              .nameRecording(recordingName(new Date()))
              .catch(failed('name the recording'))
              .then(() => (current() && switcher.recording()?.state !== 'recording' ? switcher.startRecording() : undefined))
          : switcher.stopRecording();
      asked.catch((error: unknown) => {
        failed(`${command} recording`)(error);
        const state = switcher.recording()?.state ?? null;
        if (!current() || (command === 'start' ? state === 'recording' : state !== 'recording')) return;
        pressProblem = { command, problem: `The ATEM could not ${command} recording: ${sentence(error)}`, state };
        show();
      });
```

**Failure mode** — `git grep -n "failNaming" test/` confirms only one test remains (`test/atem.test.ts:902`), in which `startRecording()` succeeds, while `test/atem.test.ts:1179` fails `startRecording()` only when `nameRecording()` succeeds. Executed proof (`node docs/reviews/setlist-controller-408/repro/review-1-atem-name-and-start-fail.mjs`): mutating `src/server/atem.ts:442-447` so that a rejected `startRecording()` inside the `nameRecording()` rejection fallback is swallowed leaves all 113 tests in `test/atem.test.ts` passing, even though a producer pressing Start recording on a dead socket gets no red row. This violates both `#408` AC 2 and `test-every-fallback-path`.

**Recommended fix** — Restore the double-failure test in `test/atem.test.ts`:
```diff
--- a/test/atem.test.ts
+++ b/test/atem.test.ts
@@ -918,6 +918,19 @@ describe("the ATEM's recording", () => {
     expect(logged).toHaveBeenCalledWith('Setlist server: the ATEM could not name the recording', expect.objectContaining({ message: 'Socket process is not open' }));
   });
 
+  it("turns the row red with the Start's own failure when the name and the Start both fail, and logs the name's", async () => {
+    const switcher = proIso();
+    switcher.failNaming('The name was refused');
+    switcher.failRecordingCommands('Socket process is not open');
+    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
+    const { atem, next, press } = await atemRig(switcher, { armed: false });
+
+    const failed = next(red);
+    await press({ kind: 'run-button', target: 'atem', button: 'start-recording' });
+    expect(atem(await failed)?.problems).toEqual(['The ATEM could not start recording: Socket process is not open.']);
+    expect(logged).toHaveBeenCalledWith('Setlist server: the ATEM could not name the recording', expect.objectContaining({ message: 'The name was refused' }));
+  });
+
   it('asks for no Start until the switcher has taken the name', async () => {
     const switcher = proIso();
     const release = switcher.holdNaming();
```

**Remediation brief**
- **Design intent:** When the producer presses `start-recording`, `src/server/atem.ts` first sets the dated filename with `nameRecording`, catching and logging any naming failure so recording still starts anyway, then attaches `asked.catch(...)` so a failure of `startRecording` turns the producer row red with the Start error. Per `test-every-fallback-path`, the fallback path (`startRecording` after `nameRecording` rejects) must have a test where the fallback itself rejects and verifies both the logged naming error and the red row carrying the Start error.
- **Full surface:** `test/atem.test.ts:920` (restore test). No change to `src/server/atem.ts`.
- **Must preserve:** All 113 existing tests in `test/atem.test.ts`, including `starts recording when the name cannot be set` (`test/atem.test.ts:902`), `turns the row red with the reason on a Start that cannot be sent` (`test/atem.test.ts:1179`), and top-level `afterEach` `vi.restoreAllMocks()` (`test/atem.test.ts:22`).
- **Do not touch:** The other recording cuts in `test/atem.test.ts` (including `shows no disk...`, `shows the switcher's own time...`, and `checkWith` direct-target refactor), all cleared in Reviewed and Dismissed.
- **Proof:** `node docs/reviews/setlist-controller-408/repro/review-1-atem-name-and-start-fail.mjs` (currently exits 1; must exit 0 after fix) and `pnpm exec vitest run test/atem.test.ts` (all 114 tests pass).

### 3. Deleting the default-path and relative-path tests in `test/scrub-pco-fixtures.test.ts` leaves `scripts/scrub-pco-fixtures.mjs`'s no-argument invocation untested — LOW
- **Location:** `test/scrub-pco-fixtures.test.ts:26,105-120` (deleted in `439a0fe9c617ce5a92af6d4903e5114f3cc97b67`, covering `scripts/scrub-pco-fixtures.mjs:18-26`)
- **Attribution:** Introduced — `git show eea184f5822074701ee0f25e2ef8d897b674f4d9:test/scrub-pco-fixtures.test.ts | grep -n "resolves a relative\|reads dist/pco-raw"` shows both tests existed at lines 107 and 136 on merge-base and were removed in `439a0fe9`.
- **Real-world trigger:** An operator runs the documented command `node scripts/scrub-pco-fixtures.mjs` (from `test/fixtures/planning-center/README.md:6,26`) with no `--raw`/`--out` flags or with relative paths. Rated LOW because this is an offline fixture-recording helper script (`.claude/rules/testing.md` rule 3 discourages heavy suites for manual helper scripts) and a broken default path fails loudly rather than corrupting live stage behaviour; still noted because commit `439a0fe9` claims "another test already holds" these tests when none does.

**Evidence** — `scripts/scrub-pco-fixtures.mjs:18-26`:
```js
const { values } = parseArgs({
  options: {
    raw: { type: 'string', default: resolve(import.meta.dirname, '../dist/pco-raw') },
    out: { type: 'string', default: resolve(import.meta.dirname, '../test/fixtures/planning-center') },
  },
});
const RAW = resolve(values.raw);
const OUT = resolve(values.out);
```

**Failure mode** — Every remaining test in `test/scrub-pco-fixtures.test.ts` passes explicit absolute `--raw` and `--out` arguments from `REPO_ROOT`. Executed check: mutating both `default` values in `scripts/scrub-pco-fixtures.mjs:20-21` to `/nonexistent/raw` and `/nonexistent/out` in a scratch copy still passed all 4 tests in `test/scrub-pco-fixtures.test.ts` (`exit 0`).

**Recommended fix** — Either accept the cut as an intentional helper-script reduction under `.claude/rules/testing.md` rule 3 (updating the PR description so it does not claim another test covers the defaults), or restore the no-argument default test (running from `join(root, 'scripts')` per `docs/reviews/setlist-controller-58/pre-pr-review-4.md` so cwd-relative defaults are also caught):
```diff
--- a/test/scrub-pco-fixtures.test.ts
+++ b/test/scrub-pco-fixtures.test.ts
@@ -23,8 +23,8 @@ async function scratchFolder(): Promise<string> {
 
 // The scrubber as the operator runs it. Every test points it at scratch folders, since a run with no arguments
 // rewrites test/fixtures/planning-center/ from dist/pco-raw/.
-function scrub(args: string[]): { code: number | null; stdout: string; stderr: string } {
-  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: REPO_ROOT, encoding: 'utf8' });
+function scrub(args: string[], script = SCRIPT, cwd = REPO_ROOT): { code: number | null; stdout: string; stderr: string } {
+  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
   return { code: status, stdout, stderr };
 }
 
@@ -118,4 +118,18 @@ describe('the fixture scrubber', () => {
     expect((await readdir(out)).sort()).toEqual(names);
     for (const name of names) expect(await readFile(join(out, name), 'utf8'), name).toBe(await readFile(join(FIXTURES, name), 'utf8'));
   });
+
+  it('reads dist/pco-raw/ and writes test/fixtures/planning-center/ when run with no arguments', async () => {
+    const root = await scratchFolder();
+    const name = (await fixtureNames())[0]!;
+    await mkdir(join(root, 'scripts'));
+    await cp(SCRIPT, join(root, 'scripts/scrub-pco-fixtures.mjs'));
+    await mkdir(join(root, 'dist/pco-raw'), { recursive: true });
+    await cp(join(FIXTURES, name), join(root, 'dist/pco-raw', name));
+    const out = join(root, 'test/fixtures/planning-center');
+
+    const result = scrub([], join(root, 'scripts/scrub-pco-fixtures.mjs'), join(root, 'scripts'));
+
+    expect(result.code).toBe(0);
+    expect(result.stdout).toBe(`1 fixtures written to ${out}\n`);
+    expect(await readFile(join(out, name), 'utf8')).toBe(await readFile(join(FIXTURES, name), 'utf8'));
+  });
 });
```

**Remediation brief**
- **Design intent:** `scripts/scrub-pco-fixtures.mjs` defaults `--raw` and `--out` relative to `import.meta.dirname` (`../dist/pco-raw` and `../test/fixtures/planning-center`) so `node scripts/scrub-pco-fixtures.mjs` works from any working directory without overwriting committed fixtures in tests.
- **Full surface:** `test/scrub-pco-fixtures.test.ts:26-29,120` only. No change to `scripts/scrub-pco-fixtures.mjs`.
- **Must preserve:** All 4 existing tests in `test/scrub-pco-fixtures.test.ts`; never invoke the live `scripts/scrub-pco-fixtures.mjs` with no arguments (always run a copied script inside `scratchFolder()`).
- **Do not touch:** `scripts/scrub-pco-fixtures.mjs:20-21` and the honest comment update at `test/scrub-pco-fixtures.test.ts:107-108`.
- **Proof:** `pnpm exec vitest run test/scrub-pco-fixtures.test.ts` passes, and mutating `scripts/scrub-pco-fixtures.mjs:20-21` defaults fails the restored test.

## Needs Further Investigation

None.

## Reviewed and Dismissed
- `src/server/atem-switcher.ts:33-35` and deleted `expectTypeOf` tests in `test/atem-switcher.test.ts` — cleared: `atemSwitcher` defaults `make: () => AtemLike = () => new Atem()` (`src/server/atem-switcher.ts:67`) and binds every event listener and channel property directly in `src/server/atem-switcher.ts:92-160`, so `tsc` catches renamed, removed, or incompatible library members/events there; `atem-connection` is pinned to `3.10.3`.
- `test/atem-switcher.test.ts` deleted `destroys the library connection on close`, `logs an error the library emits`, and `reports offline, then gives up with the error` — cleared: covered by `destroys the fresh Atem on close` (`:477`), `only logs any other library error, such as %s` (`:309`), and `gives up once...` / `connects a fresh Atem...` / `reports offline, then gives up...` (`:287,370,392`), all exercising the same `close`, `error`, and `giveUp` code paths.
- `test/atem.test.ts` deleted `a Fade out` test — cleared: `test/atem.test.ts:701` directly pins `pausesOnFade: false` on the ATEM target, and `test/pause-rules.test.ts:176` pins that any target with `pausesOnFade: false` stays armed and gets cues through a Fade out.
- `test/atem.test.ts` deleted `the ATEM's Pro and Camera buttons` (4 tests) — cleared: armed button cuts remain pinned by `test/atem.test.ts:245-259`, and button execution while disarmed, paused, or offline is server-layer behaviour (`src/server/connections.ts:1032-1044`) pinned by `test/manual-controls.test.ts:79,246,264`.
- `test/atem.test.ts` deleted `shows Pro and Camera by their own names` — cleared: `fakeSwitcher` defaults inputs 1 and 2 to `"Input 1"` and `"Input 2"`, so `test/atem.test.ts:249-256,399` already fail if `programLine` stops overriding Pro/Camera names.
- `test/atem.test.ts` deleted `shows no disk, and not the time the switcher last reported`, `shows the switcher's own time when it names no working disk`, `shows a recording error the switcher reports as it connects`, and `a restart of the socket process that fails outright` — cleared: covered respectively by `test/atem.test.ts:1270,1296,1559`, `test/atem.test.ts:1584` (shared `workingTimeLeft`), `test/atem.test.ts:1179,1221`, and `respawnFailingReconnect` (`restartFailsOutright` was an alias to the same `giveUp` function in `test/fake-switcher.ts`).
- `test/atem.test.ts` deleted nested `afterEach(() => vi.restoreAllMocks())` blocks — cleared: top-level `afterEach` at `test/atem.test.ts:22` already calls `vi.restoreAllMocks()`.
- `test/atem.test.ts:1545-1551` `checkWith` rewritten to call `made.target.check(...)` directly — cleared: `atemTarget.check` reads only `switcher` state (`src/server/atem.ts:606-620`), and server-wired recheck remains tested at `test/atem.test.ts:1571`.
- `test/connections.test.ts` deleted `gives the leader and viewer no connections part`, `reach no disarmed target`, and `stop after Disarm` — cleared: covered respectively by `test/connections.test.ts:49,336-339`, `test/connections.test.ts:105,119`, and `test/connections.test.ts:94` plus `test/cue-lateness.test.ts:281-310`.
- `test/connections-config.test.ts:122-132` trimmed `armAndPlay` from `an unknown kind` — cleared: `a bad section` (`test/connections-config.test.ts:99-118`) already exercises `armAndPlay` alongside a disabled target row.
- `test/pause-rules.test.ts` deleted 6 tests (including `Play from start` on a song with no Count Off) — cleared: covered by remaining tests in `test/pause-rules.test.ts:176,198,296,321,360` and `test/start-past-skipped.test.ts:198-219`.
- `test/hub-coalescing.test.ts` deleted `converges a paused slow producer socket to the newest producer snapshot including connections` — cleared: `deliver`, `pump`, `send`, and `broadcast` in `src/server/hub.ts:126-190` have no producer-specific backpressure branch; slow-link coalescing is pinned by `test/hub-coalescing.test.ts:103,199` and producer-only `connections` publishing by `test/hub-coalescing.test.ts:364` and `test/connections.test.ts:49`.
- `test/messages.test.ts` deleted 6 tests — cleared: covered by `test/messages.test.ts:74,91,107,131,188,197` (and `clear()` resets the `Posted` objects holding `dismissed` sets, so no separate dismissal map exists in `src/server/messages.ts:62-67`).
- `test/pedal.test.ts` deleted 6 tests (including `switch 3` and `an unmapped message` blocks) — cleared: `src/server/server.ts:280` forwards pedal actions straight to `command()`, `SWITCH_3` remains exercised at `test/pedal.test.ts:137-153,245`, and unmapped messages remain verified at `test/pedal.test.ts:242,435,458`.
- `test/pre-service-check.test.ts` deleted `changeFile()` while offline, invalid `pick` choice, and `+LOOP:2` flag — cleared: `fileChanged` and `Refresh` both route to `runCheck(entry)` (`src/server/connections.ts:413,989,1276`, pinned at `test/pre-service-check.test.ts:94`), invalid `pick` breaks at `src/server/connections.ts:1056` (pinned at `test/connections.test.ts:535`), and `+LOOP` stripping is pinned in `test/locator-flags.test.ts`.
- `test/proxy.ts:118-123` removed `pair.paused` tracking in `pause()`/`resume()` — cleared: Node's `upstream.resume()` on a stream already in flowing mode is a no-op.
- `test/rig-close.test.ts`, `test/package-script.test.ts`, `test/flags.test.ts` deleted test-helper / meta-tests — cleared: each tested only test harness or test-local helper code (`test/harness.ts` 3-second timeout, `test/package-script.ts` `scriptEntry`, local `contractProblems`), aligned with `.claude/rules/testing.md` rules 3 and 4.
- `test/check-config.test.ts` deleted 4 tests — cleared: `check-config/main.ts` shares loaders with `connections-config.test.ts` and `flags.test.ts`, and `test/check-config.test.ts:157-169` already runs `src/check-config/main.ts` with no `--folder` against a copy of the repository's own `config/` folder.
- `test/check-private-terms.test.ts` deleted 4 tests — cleared: `scripts/check-private-terms.mjs:69-79` parses `word:` lines through one shared path; commit messages, added-then-removed history, and split stdin words remain covered at `test/check-private-terms.test.ts:75,122,183,255,288`.
- `test/install-config.test.ts`, `test/install-launcher-scripts.test.ts`, `test/install-secrets.test.ts`, `test/launcher.test.ts`, `test/lateness-command.test.ts`, `test/server-scripts.test.ts` remaining cuts — cleared: each production branch remains covered by remaining tests in the same file or its unit suite (`test/install-config.test.ts:34-48`, `test/install-launcher-scripts.test.ts:114-142,271,300,321`, `test/install-secrets.test.ts:227`, `test/launcher.test.ts:154,251`, `test/lateness-summary.test.ts:77`, `test/server-scripts.test.ts:155-164`).
- `test/native-loaders.test.ts`, `test/occurrence.test.ts`, `test/osc-tcp.test.ts`, `test/set-manifest.test.ts`, `test/start-up.test.ts` cuts — cleared: covered respectively by `test/native-loaders.test.ts:17` + `test/connections-config.test.ts:99`, `test/occurrence.test.ts:44` + `test/name-rule.test.ts`, `test/osc-tcp.test.ts:27,39`, `test/set-manifest.test.ts:252,353`, and `test/start-up.test.ts:121,161,228` + `test/charts-check.test.ts:154`.

## Minor / nits
- `test/atem.test.ts:836-838` — still spells out `const offline = sees('offline'); switcher.goOffline(); await offline;` right next to the three sibling tests in `how late the ATEM gets and acts on a cue` refactored to `await drop();` (`:788,804,819`).
- `test/atem.test.ts:439` — trailing blank line left inside `describe("the ATEM's row", ...)` after deleting the last test.

## Test quality
tests added: 0 · green against `$BASE` (assert nothing new): not run (non-Claude review rule forbids `git worktree add`) · tautology shapes found: 0 · removal tests found: 0. All 191 inserted lines (shared setup helpers `runChild`, `stubClient`, `drop`, `bareHub`, `pickRig` parameterization, `checkWith` direct-target call, and merged assertions in `test/check-private-terms.test.ts`, `test/install-launcher-scripts.test.ts`, `test/launcher.test.ts`, `test/seed-secrets.test.ts`, and `test/server-scripts.test.ts`) were audited statically and preserve real runtime assertions. Coverage regressions from deleted tests are tracked in Confirmed Issues 1–3 above.

## Before opening the PR
- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (156 files, 4052 passed), and `pnpm test:scripts` (2 files, 89 passed) all pass on HEAD. Re-run `pnpm test` after restoring Findings 1 and 2.
- **Commit hygiene:** Working tree had zero uncommitted changes at review start; do not leave stray files outside `docs/reviews/`. After remediating Findings 1 and 2, run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** Confirm whether the `test/scrub-pco-fixtures.test.ts` default-path cut (Finding 3) should be restored or explicitly documented as an offline-helper reduction under `.claude/rules/testing.md` rule 3.

## Verdict
**Not ready to open PR.** Gate: fix **Finding 1 (MEDIUM)** and **Finding 2 (MEDIUM)** before opening the PR so every deleted test in production/secrets paths has a surviving test that fails for the same mistake and every fallback path keeps its failure test. **Finding 3 (LOW)** can be restored in the same pass or accepted as a follow-up / documented helper-script cut.

## Remediation: 2026-12-27

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `5d75939a` | the two restored tests in `test/seed-secrets.test.ts` fail with the `.catch` on the delete removed, and pass on the real code | 0 new, 1 restored with its test | fixed |
| 2 (MEDIUM) | `51c2878c` | the restored test in `test/atem.test.ts` is the only one that fails when a Start's failure is swallowed after a refused name, and passes on the real code | 0 | fixed |
| 3 (LOW) | the merge of `main` after this round | the test with no arguments stays, as `main` has it: it is now the only one that runs the default folders of `scripts/scrub-folders.mjs`, which both scrub scripts share. The test of a relative path stays removed | 0 | fixed in part |

## Approach decisions

- A removed test that alone holds an error path comes back as it was, rather than as a new test.
