# Pre-PR review: setlist-controller#414 Share the test setup that files copy from each other

**Branch:** `setlist-controller-414-shared-test-setup` vs `origin/main` (merge-base `5de5752ab5ea86d41f15ac8da0d054f0421d878e`, Merge pull request #434 from nick-vogel/setlist-controller-411-gap-time)
**Reviewed at:** HEAD `38a07b677c4eb7044da11dd8263299be923ed51e` (setlist-controller#414 Drop the proxy's stall and accept times, and an export nothing imports), 0 uncommitted files, 0 untracked files, 23 files total, +233 / -432
**Reviewed against:** `nick-vogel/setlist-controller#414` (including Nick's comment deferring `test/planned-loop.test.ts` and `test/set-builder-plan-list.test.ts` until #410 merges), parent `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and global rules (`whole-surface-of-a-change`, `leave-the-code-better`, `nearest-in-repo-precedent`, `tests-can-go-red`, `tests-state-a-rule`, `test-every-fallback-path`, `comments-must-be-load-bearing`). Fresh review (`--fresh`), no prior review doc or separate plan.
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope and git hygiene | Checked local refs, merge-base `5de5752a`, all 6 commits, `git status --porcelain`, `git diff --check 5de5752a`, and `#410` overlap against `origin/setlist-controller-410-set-builder-tests` | Clean tree, 22 test/helper files and 1 production file (`web/src/server-connection.ts`, unexporting unused `retryDelay`). Zero overlap with `#410`'s 36 files; `test/planned-loop.test.ts` and `test/set-builder-plan-list.test.ts` were properly left untouched. |
| Default unit and integration suite | `pnpm test` | 155 files passed, 3,737 passed, 6 skipped (3,743 total) |
| Scripts suite | `pnpm test:scripts` | 2 files passed, 88 passed |
| Contract suite | `pnpm test:contract` | 7 files passed, 29 passed |
| Skill suite | `pnpm test:skill` | 3 files passed, 326 passed |
| Static, build and repo checks | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | All passed (exit 0) |
| Test coverage and red-to-green audit | In-memory Vite transform probes (`vitest run --config` in a `mktemp -d` folder) mutating `src/server/playback-controller.ts`, `src/server/connections-config.ts`, `src/server/server.ts`, and `src/shared/spoken-cues.ts`, comparing HEAD and `git show 5de5752a:<file>` | Proved `test/transport.test.ts`'s Continue test now fails when `reachedEnd` ignores `endToggles` (passed at `5de5752a`, fails at HEAD). Proved all five test-cut files in `48e5ba3a` retain regression coverage for every cut case. Base-checkout `git worktree add` oracle was not run (excluded under non-Claude review rules). |
| E2E Playwright specs | Not run | Excluded to avoid browser infrastructure; `test/proxy.ts` callers under `e2e/` were checked by `git grep` and none call `stall()` or `acceptedAt`. |

**Overall:** Ready to open a PR with follow-ups. Every suite (`test`, `test:scripts`, `test:contract`, `test:skill`), lint, typecheck, build, config check, and private-terms check is green; commit `4484291d` genuinely fixes a previously tautological Continue test; commit `38a07b67` safely drops unused proxy methods and an unreferenced export; and all five test cuts in `48e5ba3a` preserve full regression coverage. There are zero CRITICAL, HIGH, or MEDIUM findings, and two LOW findings for duplicate `next`, `rowOf`, `near`, and lateness-log helpers that the branch walked past in files it already edited and in unblocked sibling test files.

## Approach decisions

- Reuse `Client.next` from `test/harness.ts` instead of per-file `received.length` / `received.indexOf` wrappers, destructuring `const { next } = producer` in rig helpers and calling `client.next(...)` directly at call sites (mirrors `19a50827`).
- Reuse `near` and `rowOf` from `test/armed-rig.ts` and `newLogDir`, `removeLogDirs`, `linesOf`, `withoutTime`, and `LOG_WAIT` from `test/harness.ts` instead of local copies (mirrors `f1a4f583`).
- Leave `test/planned-loop.test.ts` and `test/set-builder-plan-list.test.ts` untouched until `#410` merges, per Nick's comment on `#414`.

## Confirmed Issues

### 1. Duplicate `next()` helpers remain in files this branch edited and in three unblocked sibling test files (LOW)

- **Location:** `test/armed-rig.ts:46-49`, `test/eos.test.ts:143-146`, `test/connections.test.ts:278-280,314-315,328-330,403-405,407-409`, `test/charts-check.test.ts:84-87`, `test/fade-brace-end.test.ts:85-88`, `test/propresenter-harness.ts:81-84`
- **Attribution:** Introduced (partial extraction under `whole-surface-of-a-change` and `leave-the-code-better`). Commit `19a50827` (setlist-controller#414 Give the harness client one next()) added `Client.next` in `test/harness.ts` and replaced 7 files' copies, and commit `f1a4f583` (setlist-controller#414 Share the lateness log helpers, with one longer wait) edited `test/armed-rig.ts` immediately below line 49 and edited `test/eos.test.ts`, while leaving the identical local definitions behind (`git show 5de5752a:test/armed-rig.ts` lines 44-47 and `git show 5de5752a:test/eos.test.ts` lines 168-171 confirm the local copies existed at base).
- **Real-world trigger:** No production user path; test-helper maintenance only (a change to `Client.next` semantics would leave these copies diverged). Capped at LOW because there is no user path.

**Evidence**

`test/armed-rig.ts:46-49` (immediately above the `rowOf` line removed by `f1a4f583`):
```ts
  const next = (matches: (snapshot: ProducerSnapshot) => boolean) => {
    const start = producer.received.length;
    return producer.snapshot((snapshot) => producer.received.indexOf(snapshot) >= start && matches(snapshot));
  };
```

`test/connections.test.ts:278-280` (one of five inline copies in a file `19a50827` already migrated):
```ts
    const back = producer.received.length;
    target.goOnline();
    const online = await producer.snapshot((snapshot) => producer.received.indexOf(snapshot) >= back && row('online', 'armed')(snapshot));
```

**Failure mode**

The same `git grep "received.indexOf"` search across `test/` finds three remaining `next` copies inside files this branch edited (`test/armed-rig.ts`, `test/eos.test.ts`, and five inline sites in `test/connections.test.ts`) plus three unblocked files (`test/charts-check.test.ts`, `test/fade-brace-end.test.ts`, `test/propresenter-harness.ts`), none of which overlap `#410`. That violates `whole-surface-of-a-change` and `leave-the-code-better`.

**Recommended fix**

Replace the local `next` definitions with `const { next } = producer;` in `test/armed-rig.ts`, `test/eos.test.ts`, and `test/propresenter-harness.ts`, and replace the local `next` helper / inline index waits with `client.next(...)` in `test/connections.test.ts`, `test/charts-check.test.ts`, and `test/fade-brace-end.test.ts`:

```diff
--- a/test/armed-rig.ts
+++ b/test/armed-rig.ts
@@ -42,11 +42,7 @@ export async function armedRig(
   await producer.snapshot((snapshot) => online(snapshot) && near(snapshot.position, setup.position ?? 0));
   await leader.snapshot(loaded);
 
-  // Resolves with the first snapshot the producer receives from now on that matches.
-  const next = (matches: (snapshot: ProducerSnapshot) => boolean) => {
-    const start = producer.received.length;
-    return producer.snapshot((snapshot) => producer.received.indexOf(snapshot) >= start && matches(snapshot));
-  };
+  const { next } = producer;
   // Resolves once the producer sees the target's row in that arm state, with that reason.
   const sees = (name: string, arm: Connection['arm'], pause: Connection['pause'] = null) =>
     next((snapshot) => rowOf(snapshot, name)?.arm === arm && rowOf(snapshot, name)?.pause === pause);
```

```diff
--- a/test/connections.test.ts
+++ b/test/connections.test.ts
@@ -275,10 +275,9 @@ describe("a target's read-only state", () => {
     target.setState(['Cue 15']);
     await producer.flush();
     expect(producer.received.slice(before).every((snapshot) => snapshot.connections[0]?.state.length === 0)).toBe(true);
-    const back = producer.received.length;
+    const online = producer.next(row('online', 'armed'));
     target.goOnline();
-    const online = await producer.snapshot((snapshot) => producer.received.indexOf(snapshot) >= back && row('online', 'armed')(snapshot));
-    expect(online.connections[0]?.state).toEqual([]);
+    expect((await online).connections[0]?.state).toEqual([]);
```

Apply the same `const pending = producer.next(...); target.<trigger>(); await pending;` ordering to `test/connections.test.ts:314-315, 328-330, 403-405, 407-409`, remove the local `next` helper in `test/charts-check.test.ts` (and its now-unused `type Client` import on line 9) and `test/fade-brace-end.test.ts`, and use `const { next } = producer;` in `test/eos.test.ts:142-146` and `test/propresenter-harness.ts:80-84`.

**Remediation brief**

- **Design intent:** `Client.next(matches)` in `test/harness.ts:493-496` captures `const start = received.length` at call time and resolves with the first snapshot received at index `>= start` matching `matches`. Because `next` closes over `received` and `snapshot` without `this`, destructuring `const { next } = producer` preserves identical semantics.
- **Full surface:**
  - `test/armed-rig.ts:45-49`
  - `test/eos.test.ts:142-146`
  - `test/connections.test.ts:278-280, 314-315, 328-330, 403-405, 407-409`
  - `test/charts-check.test.ts:9, 83-87, 149, 154, 159, 186, 192`
  - `test/fade-brace-end.test.ts:84-88, 123, 136, 148, 153, 193`
  - `test/propresenter-harness.ts:80-84`
- **Must preserve:** In `test/connections.test.ts:278-280, 328-330, 403-405, 407-409`, call `producer.next(...)` before the synchronous `target.goOnline()` / `target.goOffline()` call so `start` is captured before the triggered snapshot can arrive. Keep `Client` and `Snapshot` imports in `test/fade-brace-end.test.ts` (still used by `moveTo` and `playingNear`). All tests in `test/connections.test.ts`, `test/eos.test.ts`, `test/charts-check.test.ts`, `test/fade-brace-end.test.ts`, `test/cue-lateness.test.ts`, and `test/propresenter-*.test.ts` must pass.
- **Do not touch:** `test/planned-loop.test.ts:71-74` (explicitly deferred until `#410` merges per `#414`'s comment). Do not replace `received.indexOf(snapshot) > after` checks that anchor to an already-received snapshot rather than `received.length` at call time.
- **Proof:** `git grep -n "received\.indexOf(snapshot) >= start && matches" test/` should list only `test/planned-loop.test.ts:73`, `git grep -n "producer\.received\.indexOf" test/connections.test.ts` should return no matches, and `pnpm vitest run test/connections.test.ts test/eos.test.ts test/charts-check.test.ts test/fade-brace-end.test.ts test/propresenter-cue.test.ts && pnpm lint && pnpm typecheck` must pass.

### 2. Duplicate `rowOf`, `near`, and lateness-log helpers remain in files this branch edited and in two sibling test files (LOW)

- **Location:** `test/atem.test.ts:53-54`, `test/manual-controls.test.ts:31`, `test/pause-rules.test.ts:61,77`, `test/start-past-skipped.test.ts:150`, `test/fade-brace-end.test.ts:41`, `test/hub-coalescing.test.ts:32-36,71,704-708`, `test/propresenter-harness.ts:212,459-463`
- **Attribution:** Introduced (partial extraction under `whole-surface-of-a-change` and `leave-the-code-better`). Commit `f1a4f583` (setlist-controller#414 Share the lateness log helpers, with one longer wait) exported `rowOf` from `test/armed-rig.ts` beside `near`, exported `newLogDir`/`removeLogDirs`/`linesOf`/`withoutTime` from `test/harness.ts`, and imported `{ near, rowOf }` into `test/eos.test.ts`, while walking past identical copies in four other files this branch edited (`test/atem.test.ts`, `test/manual-controls.test.ts`, `test/pause-rules.test.ts`, `test/start-past-skipped.test.ts`) plus `test/hub-coalescing.test.ts` and `test/propresenter-harness.ts` (`git show 5de5752a:test/atem.test.ts` line 76 and `git show 5de5752a:test/pause-rules.test.ts` line 81 confirm the local copies existed at base).
- **Real-world trigger:** No production user path; test-helper maintenance only. Capped at LOW because there is no user path.

**Evidence**

`test/pause-rules.test.ts:76-77` (line 77 sits immediately under the line edited by `19a50827`):
```ts
  const { next } = producer;
  const rowOf = (snapshot: ProducerSnapshot, name: string): Connection | undefined => snapshot.connections.find((row) => row.name === name);
```

`test/propresenter-harness.ts:459-463` (exact composition of `withoutTime(await linesOf(path))`):
```ts
export const latenessLines = async (path: string) =>
  (await readFile(path, 'utf8').catch(() => ''))
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => Object.fromEntries(Object.entries(JSON.parse(line) as Record<string, unknown>).filter(([key]) => key !== 'time')));
```

**Failure mode**

Identical copies of `rowOf`, `near`, `newLogDir`, and JSON-lines lateness log parsing remain across files this branch edited and two unblocked sibling harnesses, contradicting `#414`'s goal and `whole-surface-of-a-change`.

**Recommended fix**

Import `near` and `rowOf` from `./armed-rig.ts` in the remaining files, re-export `near` from `test/propresenter-harness.ts` (so existing ProPresenter test imports stay untouched), delegate `latenessLines` to `withoutTime(await linesOf(path))`, and use `newLogDir`, `removeLogDirs`, and `linesOf` from `./harness.ts` in `test/hub-coalescing.test.ts`:

```diff
--- a/test/pause-rules.test.ts
+++ b/test/pause-rules.test.ts
@@ -3,6 +3,7 @@ import { afterEach, describe, expect, it } from 'vitest';
 import type { CuePoint } from '../src/fake-live/fake-live.ts';
 import type { Connection, ProducerSnapshot } from '../src/shared/snapshot.ts';
 import { fakeTarget, type FakeTarget } from './fake-target.ts';
+import { near, rowOf } from './armed-rig.ts';
 import { loaded, startRig, type Rig } from './harness.ts';
@@ -57,9 +58,6 @@ const CHORUS_2 = played(2, 1, 'Chorus');
 
 const JUMP = '/live/song/cue_point/jump';
 
-// Live reports the playhead as float32, so a position is compared within a hair.
-const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-3;
-
@@ -74,7 +72,6 @@ async function pauseRig(targets: FakeTarget[], arm: string[], set: CuePoint[] =
   await leader.snapshot(loaded);
 
   const { next } = producer;
-  const rowOf = (snapshot: ProducerSnapshot, name: string): Connection | undefined => snapshot.connections.find((row) => row.name === name);
```

```diff
--- a/test/propresenter-harness.ts
+++ b/test/propresenter-harness.ts
@@ -7,7 +7,8 @@ import { METER_SETTLE_MS } from '../src/server/playback-controller.ts';
 import { proPresenterKind } from '../src/server/propresenter.ts';
 import type { Connection, PreServiceCheck, ProducerSnapshot } from '../src/shared/snapshot.ts';
 import { startFakeProPresenter, writeProPresenterConfig, type FakeProPresenter } from './fake-propresenter.ts';
-import { loaded, startRig, type LiveSetup, type Rig } from './harness.ts';
+import { near } from './armed-rig.ts';
+import { linesOf, loaded, startRig, withoutTime, type LiveSetup, type Rig } from './harness.ts';
@@ -209,8 +210,7 @@ export const noEndThenHolyForever = (countOff: number): CuePoint[] => [
 export const BEAT_MS = 500;
 export const JUMP = '/live/song/cue_point/jump';
-// Live reports the playhead as float32, so a position is compared within a hair.
-export const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 1e-3;
+export { near };
@@ -456,11 +456,7 @@ export const noEndThenHolyForever = (countOff: number): CuePoint[] => [
-export const latenessLines = async (path: string) =>
-  (await readFile(path, 'utf8').catch(() => ''))
-    .split('\n')
-    .filter((line) => line !== '')
-    .map((line) => Object.fromEntries(Object.entries(JSON.parse(line) as Record<string, unknown>).filter(([key]) => key !== 'time')));
+export const latenessLines = async (path: string) => withoutTime(await linesOf(path));
```

**Remediation brief**

- **Design intent:** `test/armed-rig.ts` owns the shared `near` float32 position comparison and `rowOf` producer connection lookup; `test/harness.ts` owns `newLogDir`, `removeLogDirs`, `linesOf`, and `withoutTime` for lateness-log tests.
- **Full surface:**
  - `test/atem.test.ts:52-54` (import `near, rowOf` from `./armed-rig.ts`)
  - `test/manual-controls.test.ts:3, 31` (import `rowOf` from `./armed-rig.ts`, drop now-unused `ProducerSnapshot` from line 3)
  - `test/pause-rules.test.ts:60-61, 77` (import `near, rowOf` from `./armed-rig.ts`)
  - `test/start-past-skipped.test.ts:150` (import `near` from `./armed-rig.ts`)
  - `test/fade-brace-end.test.ts:41` (import `near` from `./armed-rig.ts`)
  - `test/hub-coalescing.test.ts:1, 4, 19, 26-27, 30-36, 71, 704-708` (import `near` from `./armed-rig.ts`, import `linesOf, newLogDir, removeLogDirs` from `./harness.ts`, call `await removeLogDirs()` after `await rig?.close()` in `afterEach`, drop now-unused `mkdir, mkdtemp, readFile, rm, resolve` imports)
  - `test/propresenter-harness.ts:1, 10, 211-212, 459-463` (re-export `near` from `./armed-rig.ts`, delegate `latenessLines` to `withoutTime(await linesOf(path))`, drop now-unused `readFile` from line 1)
- **Must preserve:** In `test/hub-coalescing.test.ts`, `removeLogDirs()` must run after `await rig?.close()` in `afterEach` so the server finishes flushing the lateness log before cleanup. Keep `export { near }` on `test/propresenter-harness.ts` so `test/propresenter-cue.test.ts` and `test/propresenter-lead.test.ts` keep importing it unchanged. All tests in `test/atem.test.ts`, `test/manual-controls.test.ts`, `test/pause-rules.test.ts`, `test/start-past-skipped.test.ts`, `test/fade-brace-end.test.ts`, `test/hub-coalescing.test.ts`, and `test/propresenter-*.test.ts` must pass.
- **Do not touch:** `test/pages.test.ts:1483` (`rowOf` renders static markup, different function), `test/transport.test.ts:318` (`near` returns a snapshot predicate, different signature), `test/propresenter-harness.ts:39-43` (`newFolder` holds connections configs and picks files, not just lateness logs).
- **Proof:** `git grep -n "const rowOf = (snapshot: ProducerSnapshot" test/` and `git grep -n "const near = (a: number | null, b: number)" test/` and `git grep -n "async function newLogDir" test/` should each return only their single canonical export (`test/armed-rig.ts` / `test/harness.ts`), and `pnpm vitest run test/atem.test.ts test/manual-controls.test.ts test/pause-rules.test.ts test/start-past-skipped.test.ts test/fade-brace-end.test.ts test/hub-coalescing.test.ts test/propresenter-cue.test.ts && pnpm lint && pnpm typecheck` must pass.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`test/flags.test.ts` dropping `NO_CONNECTIONS` and `NOT_JSON` from `describe('the read function')`**: cleared by execution: `describe('a connections config with no features block')` tests `NO_BLOCK`, `NO_CONNECTIONS`, and `NOT_JSON` through `rig.flags()` (`src/server/server.ts:156` -> `connectionsConfig.flags.status()` -> `read(flag.name)` in `src/server/flags.ts:62`), and both in-memory mutation probes (`flagsMissing` and `flagsNotJson`) failed `test/flags.test.ts` on HEAD.
- **`test/song-meters.test.ts` deleting `falls back to 4 beats per bar when no manifest exists and Live is in default 4/4`**: cleared by execution: mutating the `songMeters` fallback in `src/server/server.ts:355` fails the staying `falls back to Live time signature when no manifest exists, and updates if Live changes signature` test, viewer `songMeters` delivery is already covered by `test/bar-seek.test.ts:58`, and changing the pre-report initial signature in `src/server/playback-controller.ts` passed on `$BASE` too because `fake-live` reports `4/4` on connect.
- **`test/spoken-cue-slots.test.ts` dropping `names the track CUES` and `has no slot for a name the song does not speak`**: cleared by reading and execution: mutating `CUES_TRACK` fails `test/spoken-cues.test.ts` (and `test/set-builder-cues.test.ts` pins `'CUES'`), the first staying `cueSlots` test already excludes `'Count Off'`, `'Pad'`, and `'Pad Out'`, and the two empty-input assertions (`cueSlots([])` and `checkCueClips(SONGS, [])`) were moved inline.
- **`test/locator-flags.test.ts` removing `describe('the planned-loop flag')`**: cleared by reading: every unique case (`Vamp   +LOOP:2`, `Verse 2 +loop`, `Bridge +LOOPFULL:2`, `Chorus+LOOP`, `Chorus +LOOP:1`, `{ loop: { passes: 4 } }`) was moved into `describe('the locator flags')`, and standalone `{ loop: { passes: null } }` write/read remains covered by `writes the flags in one order` and `reads back what it writes`.
- **`test/eos-recording-scripts.test.ts` dropping `subscribes with the int 1 and unsubscribes with the int 0`**: cleared by reading: `test/eos-recording-scripts.test.ts:67-73` still compares `eososc.msg` int encoding byte-for-byte against `src/shared/osc.ts`'s `encode`, `ostr` padding is covered across all mod-4 remainders, and the `record()` scenarios still send and verify `('/eos/subscribe', 1)` and `('/eos/subscribe', 0)`.
- **`test/eos.test.ts` not passing `LOG_WAIT` to `linesOf`**: cleared by reading: all six `linesOf(path)` calls in `test/eos.test.ts:3155-3279` run after `await rig!.close()` flushes the log synchronously, so none use `vi.waitFor`.
- **`test/transport.test.ts:210` waiting for `endToggles[1] === 'continue'` without `at(30)`**: cleared by reading `src/server/live-bridge.ts:184-187`: `listen()` registers `current_song_time` and `is_playing` before `onLiveEvent({ kind: 'connection', connected: true })` calls `requestCuePoints()`, so `position: 30` and `playing: true` arrive before `endToggles` is populated; and the `continueStop` mutation probe confirmed the test now goes red when `reachedEnd` ignores `endToggles`.
- **`test/readme.test.ts` replacing `usageText()` with `runScript('build-set', [])`**: cleared by reading `test/package-script.ts:20-31`: `runScript` runs the exact `node src/set-builder/main.ts` entry from `package.json` and returns `{ code, stdout, stderr }`, additionally covering the `package.json` script mapping.
- **`test/proxy.ts` dropping `stall()` and `acceptedAt`, and `web/src/server-connection.ts` unexporting `retryDelay`**: cleared by `git grep`: zero callers exist anywhere in `src/`, `web/`, `test/`, or `e2e/`, and `test/reconnect.test.ts` exercises reconnect backoff behaviourally through `connectToServer`.
- **`test/seed-secrets.test.ts:75` keeping the literal expected dotenv string instead of interpolating `LEADER`/`PRODUCER`**: intentionally kept as a literal expected output so the test does not compute its expectation from the same constants it writes into the fixture (`tests-can-go-red`).

## Minor / nits

- `test/install-launcher-scripts.test.ts:319` still defines its own literal `SOPS_TEXT` with the exact four secret values now exported by `test/fake-sops.ts` (which it already imports on line 9); worth aligning if `SOPS_TEXT` is ever exported from `test/fake-sops.ts`.
- `test/harness.ts:567` carries `// The log's lines but for each one's wall-clock time.` above `withoutTime`, which largely restates the function name and body (`comments-must-be-load-bearing`).

## Test quality

- **Tests added or modified:** 1 behavioural test tightened (`test/transport.test.ts` Continue test), 18 test files refactored to share setup or merge duplicate cases, 0 new standalone test files.
- **Base-checkout worktree oracle:** Not run (per non-Claude review rules, `git worktree add` stays out of the run).
- **In-memory mutation probes:** Executed against `src/server/playback-controller.ts`, `src/server/connections-config.ts`, `src/server/server.ts`, and `src/shared/spoken-cues.ts` via a temporary Vitest config under `mktemp -d`. Proved `4484291d` turned the previously vacuous Continue test red when `reachedEnd` ignores `endToggles` (passed at `5de5752a`, failed at HEAD), and proved the cuts in `48e5ba3a` lost no regression coverage.
- **Removal tests found:** 0.
- **Tautology shapes found:** 0.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (3,737 passed, 6 skipped), `pnpm test:scripts` (88 passed), `pnpm test:contract` (29 passed), and `pnpm test:skill` (326 passed) are all green.
- **Commit hygiene:** All 6 commits are clean and well-scoped; no uncommitted changes exist besides this review doc. Run `pnpm check:private --stdin` on the PR title and body before opening.
- **Likely reviewer asks:** Whether to fold the two LOW remaining helper-deduplication items (Findings 1 and 2) into `#414` now or follow up after `#410` lands (when `test/planned-loop.test.ts` is also unblocked).

## Verdict

**Ready to open a PR with follow-ups.** Zero CRITICAL, HIGH, or MEDIUM findings; all suites and repository checks are green, and every test cut preserves regression coverage. Findings 1 and 2 (both LOW) are optional cleanup of duplicate `next`, `rowOf`, `near`, and lateness-log helpers left in touched and sibling test files and do not block opening the PR.
