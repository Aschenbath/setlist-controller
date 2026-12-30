# Pre-PR review: setlist-controller#410 Cut repeated tests of the set builder

**Branch:** `setlist-controller-410-set-builder-tests` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `8fae0d1ef7fcfedd7517dac050032b48fc6d25f4` (setlist-controller#410 Use the harness's next in the planned loop tests), 0 uncommitted files, 0 untracked files, 36 files total, +866 / -3793
**Reviewed against:** `nick-vogel/setlist-controller#410`, parent `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and global rules (`whole-surface-of-a-change`, `leave-the-code-better`, `nearest-in-repo-precedent`, `tests-can-go-red`, `tests-state-a-rule`, `test-every-fallback-path`, `comments-must-be-load-bearing`). Fresh review (`--fresh`), no prior review doc or separate plan.
**Date:** 2026-12-30
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope and git hygiene | Checked local refs, merge-base `fae452e1`, all 11 branch commits, `git status --porcelain`, and `git diff --check fae452e1` | Clean tree, 36 files all under `test/` (35 modified, 1 added `test/planning-center-set.ts`), zero production files changed, zero whitespace errors. |
| Default unit and integration suite | `pnpm test` | 155 files passed, 3,570 passed, 6 skipped (3,576 total) |
| Skill suite | `pnpm test:skill` | 3 files passed, 304 passed |
| Contract suite | `pnpm test:contract` | 7 files passed, 29 passed |
| Scripts suite | `pnpm test:scripts` | 2 files passed, 88 passed |
| Static, build, config and repo checks | `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | All passed (exit 0) |
| Regression-coverage and red-to-green mutation probes | 12 in-memory Vite `enforce: 'pre'` probes (`vitest run --config` in `mktemp -d`, inheriting `test/global-setup.ts`, zero worktree edits) mutating `src/set-builder/checks.ts`, `src/set-builder/wav.ts`, `src/set-builder/weekly-show.ts`, `src/set-builder/lights.ts`, `src/set-builder/plan-reader.ts`, `src/set-builder/plan-list.ts`, `src/set-builder/plan-order.ts`, `src/set-builder/build-set.ts`, `src/server/playback-controller.ts`, and `test/build-set-skill-quotes.test.ts` | Held: all 12 faults were caught by staying tests (`checks-order`: 2 failed; `wav-cutshort`: 1 failed; `weekly-case`: 3 failed; `lights-substr`: 1 failed; `lights-hang`: 1 failed; `lights-host-eosnamed`: 2 failed; `skill-cond`: 5 failed; `planned-loop-unflagged`: 1 failed; `replace-on-problem`: 1 failed; `service-type-id`: 1 failed; `pad-key-override`: 1 failed; `plan-order-end-repeat`: 1 failed). |
| Base-checkout worktree oracle | Not run | Excluded under non-Claude review rules (`git worktree add` stays out of the run). Replaced with direct code reads of all added/modified tests plus the in-memory mutation probes above. |
| Playwright E2E specs | Not run | Excluded to avoid browser infrastructure; zero `e2e/` or production files changed. |

**Overall:** Ready to open a PR with follow-ups. Every suite (`test`, `test:skill`, `test:contract`, `test:scripts`), lint, typecheck, build, config check, and private-terms check is green; all 12 executed mutation probes confirm that the cut tests leave no unguarded regression and that the restored/tightened tests in `a8a0bd85` and `da9fbd07` genuinely fail when their guarded rules break. There are zero CRITICAL, HIGH, or MEDIUM findings, and two LOW findings for walked-past copies of the branch's newly exported helpers (`buildPaths`, `buildOptions`, `editSet`/`mutateAlsXml`, edit-harness `closeAfterEach`/`run`/`fakes`, and `planningCenterWith`/`recorded`) inside files this branch already edited.

## Approach decisions

- Share `buildPaths`, `buildOptions`, `stoppedBuild`, `editSet`, `tempoAt`, `expectNoOverlappingClips`, and WAV helpers from `test/set-builder-harness.ts` instead of per-file copies (mirrors `be97b4d5` and `d9465c5e`).
- Share `closeAfterEach`, `fakes`, `run`, `buildPaths`, `mutateAlsXml`, and `readRecipeJson` from `test/set-builder-edit-harness.ts` across `test/set-builder-edit-*.test.ts` (mirrors `test/set-builder-edit-lights.test.ts` and `test/set-builder-edit-failures.test.ts`).
- Share Planning Center fixtures, fakes, tokens, and `recorded` + `planningCenterWith` from `test/planning-center-set.ts` across the Planning Center test files (mirrors `d9465c5e` in `test/set-builder-charts.test.ts:58-62`).

## Confirmed Issues

### 1. Walked-past copies of `buildPaths`, `buildOptions`, `editSet`, and edit-harness setup remain in files this branch edited — LOW

- **Location:** `test/set-builder-command.test.ts:45`, `test/set-builder-durations.test.ts:30`, `test/set-builder-edit-failures.test.ts:245-252`, `test/set-builder-plan-order.test.ts:32-41`, `test/set-builder-edit-key.test.ts:4,34,53-62,335-336`
- **Attribution:** Introduced (partial extraction under `whole-surface-of-a-change` and `leave-the-code-better`). Commits `be97b4d5` (setlist-controller#410 cut the repeated build, pad and stop-rule tests) and `d9465c5e` (setlist-controller#410 share the Planning Center setup and cut the repeated plan tests) exported `buildPaths`, `buildOptions`, and `editSet` from `test/set-builder-harness.ts` (and re-exported `buildPaths` and `mutateAlsXml` from `test/set-builder-edit-harness.ts`) and migrated most callers while walking past copies in five files this branch edited (`git show fae452e1:test/set-builder-command.test.ts` line 48 and `git show fae452e1:test/set-builder-edit-key.test.ts` lines 57-68,358-359 confirm the local copies existed at base).
- **Real-world trigger:** No production user path; test-helper maintenance only (and `test/set-builder-edit-key.test.ts:336` does not assert that `.replace()` actually matched before re-gzipping, whereas `editSet`/`mutateAlsXml` throws on a no-op edit). Capped at LOW because there is no user path.

**Evidence**

`test/set-builder-command.test.ts:43-45` (identical to `buildPaths` in `test/set-builder-harness.ts:135`):
```ts
const paths = (workspace: Workspace) => ['--library', workspace.library, '--template', workspace.template, '--output-root', workspace.outputRoot, '--set-manifest', workspace.setManifest, '--show-folder', workspace.showFolder];
```

`test/set-builder-edit-key.test.ts:53-62` and `335-336` (edited by this branch; duplicates `fakes`, `closeAfterEach`, `run`, and `mutateAlsXml` from `test/set-builder-edit-harness.ts` already imported on line 46):
```ts
const fakes: { close(): Promise<void> }[] = [];

afterEach(async () => {
  await Promise.all(fakes.splice(0).map((fake) => fake.close()));
  await removeWorkspaces();
});

function run(args: string[], env: NodeJS.ProcessEnv = {}): Promise<ScriptResult> {
  return runBuildSet(args, { env });
}
```
```ts
    const xml = await readSetXml(setPath(workspace));
    await writeFile(setPath(workspace), gzipSync(xml.replace('<Name Value="2 - Chorus" />', '<Name Value="2 - Chorus +LOOP" />')));
```

`test/set-builder-durations.test.ts:29-31` (one of three remaining inline `buildSet` option literals beside `buildOptions`):
```ts
async function build(workspace: Workspace, songs: string[], transitions: Parameters<typeof buildSet>[0]['transitions'] = {}): Promise<Extract<BuildResult, { ok: true }>> {
  const result = await buildSet({ library: workspace.library, template: workspace.template, stemMap: await readStemMap(), songs, transitions, date: DATE, outputRoot: workspace.outputRoot });
```

**Failure mode**

Five test files edited on this branch still carry local copies of `buildPaths`, `buildOptions`, `editSet`/`mutateAlsXml`, and `set-builder-edit-harness.ts`'s `fakes`/`closeAfterEach`/`run`, violating `whole-surface-of-a-change` and `leave-the-code-better`. In `test/set-builder-edit-key.test.ts:336`, bypassing `mutateAlsXml` also drops the guard that throws if the XML replacement matched nothing.

**Recommended fix**

Adopt the shared harness exports in each of the five files:

```diff
--- a/test/set-builder-command.test.ts
+++ b/test/set-builder-command.test.ts
@@ -7,6 +7,7 @@ import { matchSongs } from '../src/set-builder/library.ts';
 import {
   addPad,
   addPadTrack,
+  buildPaths,
   copySongAs,
   createWorkspace,
   DATE,
@@ -40,9 +41,7 @@ function run(args: string[], cwd = REPO_ROOT, env: NodeJS.ProcessEnv = {}): Prom
   return runBuildSet(args, { cwd, env });
 }
 
-// A build's paths, each inside the workspace, so it never writes the real ~/Music/Ableton/Sets or set manifest, and never
-// reads or writes the real Eos show folder, ~/Documents/ETC.
-const paths = (workspace: Workspace) => ['--library', workspace.library, '--template', workspace.template, '--output-root', workspace.outputRoot, '--set-manifest', workspace.setManifest, '--show-folder', workspace.showFolder];
+const paths = buildPaths;
```

```diff
--- a/test/set-builder-durations.test.ts
+++ b/test/set-builder-durations.test.ts
@@ -6,15 +6,14 @@ import {
   addMainTrackEvents,
   addPad,
   addPadTrack,
+  buildOptions,
   createWorkspace,
-  DATE,
   envelopeEvents,
   GOODNESS,
   GRACE,
   GREAT_ARE,
   locatorList,
   readSet,
-  readStemMap,
   removeWorkspaces,
   setPath,
   tempoAt,
@@ -27,7 +26,7 @@ import {
 afterEach(removeWorkspaces);
 
 async function build(workspace: Workspace, songs: string[], transitions: Parameters<typeof buildSet>[0]['transitions'] = {}): Promise<Extract<BuildResult, { ok: true }>> {
-  const result = await buildSet({ library: workspace.library, template: workspace.template, stemMap: await readStemMap(), songs, transitions, date: DATE, outputRoot: workspace.outputRoot });
+  const result = await buildSet(await buildOptions(workspace, songs, { transitions }));
   if (!result.ok) throw new Error(result.problems.join('\n'));
   return result;
 }
```

```diff
--- a/test/set-builder-edit-failures.test.ts
+++ b/test/set-builder-edit-failures.test.ts
@@ -12,7 +12,7 @@ import { CHARTS_API } from '../src/shared/routes.ts';
 import type { SetCharts } from '../src/shared/set-manifest.ts';
 import type { Snapshot } from '../src/shared/snapshot.ts';
 import { loaded, readSetup, startRig, type Rig } from './harness.ts';
-import { addPad, addPadTrack, createWorkspace, DATE, GOODNESS, GRACE, GREAT_ARE, locatorList, projectFolder, readSet, readStemMap, removeLocator, setPath, snapshotFolder, TRUST, type Workspace } from './set-builder-harness.ts';
+import { addPad, addPadTrack, buildOptions, createWorkspace, DATE, GOODNESS, GRACE, GREAT_ARE, locatorList, projectFolder, readSet, removeLocator, setPath, snapshotFolder, TRUST, type Workspace } from './set-builder-harness.ts';
 import { buildPaths, closeAfterEach, readManifestJson, readRecipeJson, rig, run, setRig } from './set-builder-edit-harness.ts';
@@ -242,14 +242,7 @@ describe('validation errors and atomic failure safety', { timeout: 30_000 }, ()
     }
 
     // Also test dropping the only song in a 1-song set.
-    const single = await buildSet({
-      library: workspace.library,
-      template: workspace.template,
-      stemMap: await readStemMap(),
-      songs: ['grace'],
-      date: '2026-10-25',
-      outputRoot: workspace.outputRoot,
-    });
+    const single = await buildSet(await buildOptions(workspace, ['grace'], { date: '2026-10-25' }));
```

```diff
--- a/test/set-builder-plan-order.test.ts
+++ b/test/set-builder-plan-order.test.ts
@@ -5,16 +5,15 @@ import type { Voice } from '../src/set-builder/cue-voice.ts';
 import {
   addCuesTrack,
+  buildOptions,
   createWorkspace,
-  DATE,
   element,
   elements,
   GOODNESS,
   GRACE,
   GREAT_ARE,
   locatorList,
   readSet,
   readSetXml,
-  readStemMap,
   removeLocator,
   removeWorkspaces,
   singleTrack,
@@ -29,16 +28,7 @@ afterEach(removeWorkspaces);
 async function build(workspace: Workspace, songs: string[], options: Partial<BuildOptions> = {}) {
-  const result = await buildSet({
-    library: workspace.library,
-    template: workspace.template,
-    stemMap: await readStemMap(),
-    songs,
-    date: DATE,
-    outputRoot: workspace.outputRoot,
-    replace: true,
-    ...options,
-  });
+  const result = await buildSet(await buildOptions(workspace, songs, { replace: true, ...options }));
```

```diff
--- a/test/set-builder-edit-key.test.ts
+++ b/test/set-builder-edit-key.test.ts
@@ -1,8 +1,7 @@
 import { existsSync } from 'node:fs';
 import { readFile, rename, writeFile } from 'node:fs/promises';
 import { join } from 'node:path';
-import { gzipSync } from 'node:zlib';
-import { afterEach, describe, expect, it } from 'vitest';
+import { describe, expect, it } from 'vitest';
 import { child, childElements, parseAls, valueOf } from '../src/set-builder/als.ts';
 import { buildSet } from '../src/set-builder/build-set.ts';
 import { warpForPitch } from '../src/set-builder/write-set.ts';
@@ -11,13 +10,11 @@ import { readStemMapParts, stemMapParts, stemMapShape } from '../src/set-builder
 import type { SetManifest } from '../src/shared/set-manifest.ts';
 import { CHURCH_SHOW, startFakeEos } from './fake-eos.ts';
 import { startFakeProPresenter } from './fake-propresenter.ts';
-import type { ScriptResult } from './package-script.ts';
 import {
   addPad,
   addPadTrack,
   addWeeklyShow,
   arrangementClips,
-  buildPaths,
   copySongAs,
   createWorkspace,
   DATE,
@@ -31,10 +28,7 @@ import {
   locatorList,
   projectFolder,
   readSet,
-  readSetXml,
   readStemMap,
-  removeWorkspaces,
-  runBuildSet,
   setPath,
   snapshotFolder,
   STEM_MAP_PATH,
@@ -43,23 +37,13 @@ import {
   writeConnectionsConfig,
   type Workspace,
 } from './set-builder-harness.ts';
-import { readRecipeJson } from './set-builder-edit-harness.ts';
+import { buildPaths, closeAfterEach, fakes, mutateAlsXml, readRecipeJson, run } from './set-builder-edit-harness.ts';
 
 // `build-set edit --key` (setlist-controller#14): a native library folder in the new key when the library has one,
 // otherwise a Complex Pro pitch shift on the song's pitched stems only. These tests read the .als the edit writes. None
 // of them plays it: whether Live plays a warped clip as the XML says (the warp mode number, the warp markers, the loop
 // in set beats, the fades) is proven only by Nick's check in Live on #14.
 
-const fakes: { close(): Promise<void> }[] = [];
-
-afterEach(async () => {
-  await Promise.all(fakes.splice(0).map((fake) => fake.close()));
-  await removeWorkspaces();
-});
-
-function run(args: string[], env: NodeJS.ProcessEnv = {}): Promise<ScriptResult> {
-  return runBuildSet(args, { env });
-}
+closeAfterEach();
@@ -332,8 +316,7 @@ describe('build-set edit --key', { timeout: 30_000 }, () => {
   it('a pitch-shifted song keeps its own locators as Live has them', async () => {
     const { workspace, folder } = await builtSet();
-    const xml = await readSetXml(setPath(workspace));
-    await writeFile(setPath(workspace), gzipSync(xml.replace('<Name Value="2 - Chorus" />', '<Name Value="2 - Chorus +LOOP" />')));
+    await mutateAlsXml(setPath(workspace), (xml) => xml.replace('<Name Value="2 - Chorus" />', '<Name Value="2 - Chorus +LOOP" />'));
```

**Remediation brief**

- **Design intent:** `test/set-builder-harness.ts` owns the canonical `buildPaths`, `buildOptions`, and `editSet` helpers; `test/set-builder-edit-harness.ts` re-exports `buildPaths` and `editSet as mutateAlsXml` alongside shared `closeAfterEach`, `fakes`, `run`, and `readRecipeJson` for all `test/set-builder-edit-*.test.ts` files.
- **Full surface:**
  - `test/set-builder-command.test.ts:7-30, 43-45`
  - `test/set-builder-durations.test.ts:5-22, 29-31`
  - `test/set-builder-edit-failures.test.ts:15, 245-252`
  - `test/set-builder-plan-order.test.ts:5-23, 31-41`
  - `test/set-builder-edit-key.test.ts:4-5, 14, 20, 34, 36-37, 46, 53-62, 335-336`
- **Must preserve:** Keep `date: '2026-10-25'` override in `test/set-builder-edit-failures.test.ts:250` (not `DATE`), keep `replace: true` before `...options` in `test/set-builder-plan-order.test.ts:39`, and keep `writeFile` in `test/set-builder-edit-key.test.ts:2` (used on line 436). All tests in `test/set-builder-command.test.ts`, `test/set-builder-durations.test.ts`, `test/set-builder-edit-failures.test.ts`, `test/set-builder-plan-order.test.ts`, and `test/set-builder-edit-key.test.ts` must pass.
- **Do not touch:** `test/set-builder-edit-key.test.ts:401` (passes a custom `stemMap: groups, ...unpitched` rather than `readStemMap()`; calling `buildOptions` there would do an unnecessary `readStemMap()` read). `test/set-builder-charts.test.ts:286` (`pathsButManifest` deliberately omits `--set-manifest` to test the default manifest path).
- **Proof:** `git grep -n "gzipSync" test/` should list only `test/set-builder-harness.ts`, `git grep -n "const paths = (workspace: Workspace)" test/` should return no matches, and `pnpm vitest run test/set-builder-command.test.ts test/set-builder-durations.test.ts test/set-builder-edit-failures.test.ts test/set-builder-plan-order.test.ts test/set-builder-edit-key.test.ts && pnpm lint && pnpm typecheck` must pass.

### 2. `test/set-builder-plan-folders.test.ts` still duplicates `recorded` + `planningCenterWith` from `test/planning-center-set.ts` — LOW

- **Location:** `test/set-builder-plan-folders.test.ts:6-7, 22-51`
- **Attribution:** Introduced (partial extraction under `whole-surface-of-a-change` and `nearest-in-repo-precedent`). Commit `d9465c5e` (setlist-controller#410 share the Planning Center setup and cut the repeated plan tests) created `test/planning-center-set.ts` with `recorded`, `planningCenterWith`, and `ItemRecord`/`ItemsBody` and refactored `test/set-builder-charts.test.ts:58-62` to use them, while leaving `planningCenterEditing` in `test/set-builder-plan-folders.test.ts` manually calling `readFixtures`, `requestKey`, `startPlanningCenter`, and `fakes.push(fake)` with a duplicate local `Item` type (`git show fae452e1:test/set-builder-plan-folders.test.ts` lines 48-77 confirm the local implementation existed at base).
- **Real-world trigger:** No production user path; test-helper maintenance only. Capped at LOW because there is no user path.

**Evidence**

`test/set-builder-plan-folders.test.ts:22-30, 46-51`:
```ts
type Item = { type: string; id: string; attributes: Record<string, unknown>; relationships?: Record<string, { data: unknown }> };

// The recorded Planning Center, with the November 1 plan's song items edited by their recorded title.
async function planningCenterEditing(edits: Record<string, SongEdit> = {}): Promise<PlanningCenter> {
  const fixtures = (await readFixtures()).map((fixture) => {
    if (requestKey(fixture.path) !== requestKey(NOVEMBER_1_ITEMS)) return fixture;
    const body = structuredClone(fixture.body) as { data: Item[]; included?: Item[] };
```
```ts
  const fake = await startPlanningCenter({ clientId: CLIENT_ID, secret: SECRET, fixtures });
  fakes.push(fake);
  return fake;
}
```

**Failure mode**

`test/set-builder-plan-folders.test.ts` re-implements fixture cloning, path lookup, fake startup, and `fakes.push` that `test/planning-center-set.ts` already provides via `recorded` and `planningCenterWith`, diverging from the precedent set in `test/set-builder-charts.test.ts:58-62`.

**Recommended fix**

Mirror `test/set-builder-charts.test.ts:58-62` by calling `recorded(NOVEMBER_1_ITEMS)` and `planningCenterWith`:

```diff
--- a/test/set-builder-plan-folders.test.ts
+++ b/test/set-builder-plan-folders.test.ts
@@ -3,8 +3,8 @@ import { join } from 'node:path';
 import { describe, expect, it } from 'vitest';
 import { pickFolders } from '../src/set-builder/plan-folders.ts';
 import { NO_SKIPS } from '../src/set-builder/plan-transitions.ts';
-import { readFixtures, requestKey, startPlanningCenter, type PlanningCenter } from './planning-center-fake.ts';
-import { CLIENT_ID, closeAfterEach, FALL_LIKE_RAIN, fakes, listPaths, NOVEMBER_1, NOVEMBER_1_ITEMS, paths, run, SECRET, tokenFile } from './planning-center-set.ts';
+import type { PlanningCenter } from './planning-center-fake.ts';
+import { closeAfterEach, FALL_LIKE_RAIN, listPaths, NOVEMBER_1, NOVEMBER_1_ITEMS, paths, planningCenterWith, recorded, run, tokenFile } from './planning-center-set.ts';
 import { copySongAs, createWorkspace, GOODNESS, GRACE, GREAT_ARE, snapshotFolder, type Workspace } from './set-builder-harness.ts';
@@ -19,35 +19,27 @@ closeAfterEach();
 // key is the Key's.
 type SongEdit = { title?: string; key?: string | null; startingKey?: { key: string; minor: boolean } };
 
-type Item = { type: string; id: string; attributes: Record<string, unknown>; relationships?: Record<string, { data: unknown }> };
-
 // The recorded Planning Center, with the November 1 plan's song items edited by their recorded title.
 async function planningCenterEditing(edits: Record<string, SongEdit> = {}): Promise<PlanningCenter> {
-  const fixtures = (await readFixtures()).map((fixture) => {
-    if (requestKey(fixture.path) !== requestKey(NOVEMBER_1_ITEMS)) return fixture;
-    const body = structuredClone(fixture.body) as { data: Item[]; included?: Item[] };
-    for (const item of body.data) {
-      const edit = typeof item.attributes.title === 'string' ? edits[item.attributes.title] : undefined;
-      if (edit === undefined) continue;
-      if (edit.title !== undefined) item.attributes.title = edit.title;
-      if (edit.key === null) {
-        item.attributes.key_name = null;
-        if (item.relationships?.key) item.relationships.key.data = null;
-      } else if (edit.key !== undefined) item.attributes.key_name = edit.key;
-      if (edit.startingKey !== undefined) {
-        item.attributes.key_name = null;
-        const link = item.relationships?.key?.data as { type: string; id: string } | null | undefined;
-        const key = body.included?.find((record) => record.type === link?.type && record.id === link?.id);
-        if (key === undefined) throw new Error(`No Key for ${String(item.attributes.title)}`);
-        key.attributes.starting_key = edit.startingKey.key;
-        key.attributes.starting_minor = edit.startingKey.minor;
-      }
+  const body = await recorded(NOVEMBER_1_ITEMS);
+  for (const item of body.data) {
+    const edit = typeof item.attributes.title === 'string' ? edits[item.attributes.title] : undefined;
+    if (edit === undefined) continue;
+    if (edit.title !== undefined) item.attributes.title = edit.title;
+    if (edit.key === null) {
+      item.attributes.key_name = null;
+      if (item.relationships?.key) item.relationships.key.data = null;
+    } else if (edit.key !== undefined) item.attributes.key_name = edit.key;
+    if (edit.startingKey !== undefined) {
+      item.attributes.key_name = null;
+      const link = item.relationships?.key?.data as { type: string; id: string } | null | undefined;
+      const key = body.included?.find((record) => record.type === link?.type && record.id === link?.id);
+      if (key === undefined) throw new Error(`No Key for ${String(item.attributes.title)}`);
+      key.attributes.starting_key = edit.startingKey.key;
+      key.attributes.starting_minor = edit.startingKey.minor;
     }
-    return { ...fixture, body };
-  });
-  const fake = await startPlanningCenter({ clientId: CLIENT_ID, secret: SECRET, fixtures });
-  fakes.push(fake);
-  return fake;
+  }
+  return planningCenterWith({ path: NOVEMBER_1_ITEMS, body });
 }
```

**Remediation brief**

- **Design intent:** `test/planning-center-set.ts` owns `recorded(path)` (which clones the fixture body as `ItemsBody`) and `planningCenterWith(...replacements)` (which replaces matching fixture paths, starts the fake with `CLIENT_ID`/`SECRET`, and registers it in `fakes` for `closeAfterEach`).
- **Full surface:**
  - `test/set-builder-plan-folders.test.ts:6-7, 22-51`
- **Must preserve:** All edits to `title`, `key` (including `null` clearing `relationships.key.data`), and `startingKey` in `planningCenterEditing` must behave identically. All tests in `test/set-builder-plan-folders.test.ts` must pass.
- **Do not touch:** `test/set-builder-plan-list.test.ts` `planningCenter20261022` (reads from `PLANNING_CENTER_FIXTURES_2026_10_22`, a separate fixture folder not loaded by `recorded()`), and `test/set-builder-plan.test.ts` `brokenPlanningCenter` (uses a raw HTTP server for malformed/truncated responses).
- **Proof:** `pnpm vitest run test/set-builder-plan-folders.test.ts && pnpm lint && pnpm typecheck` must pass.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`test/planned-loop.test.ts` deleting `describe('a section with no flag')`**: cleared by execution: mutating `src/server/playback-controller.ts:1632` (`!section?.plannedLoop` -> `!section`) failed `braces again with a fresh count when the playhead leaves and comes back` (`expected [1, 0, 1, 0, 1] to deeply equal [1, 0, 1]` when jumping onto the unflagged `INTRO`), and `playingFrom(14)` + `VERSE` at beat 34 also exercise unflagged sections.
- **`test/name-rule.test.ts` deleting `describe('the name rule')`**: cleared by reading: `nameKey` and `sameName` in `src/set-builder/name-rule.ts:1-3` are direct re-exports of `src/shared/match-name.ts`, which is fully unit-tested in `test/match-name.test.ts`.
- **`test/plan-order.test.ts` deleting `walkOrder` and `plannedLoops` tests**: cleared by reading and execution: `plannedLoops` is private inside `src/set-builder/plan-order.ts` and only called by `plannedFlags`; skipping the first section (`['Intro', 'Verse', 'Chorus']` with `['Verse', 'Chorus']`) stays tested at `test/plan-order.test.ts:244`; multi-entry unmatched warnings and empty orders moved to `test/plan-order.test.ts:215-224`; and `a8a0bd85` restored the end-on-repeat test (proved red when `for (let index = cursor + 1; index < sections.length; index++) passed.add(index);` is removed).
- **`test/set-builder-pad.test.ts` deleting `a pad file cut short -> writes the frames the file holds as its length` and `a pad after a song whose last bars ... are shorter than the pad file's swell`**: cleared by execution and reading: mutating `Math.min(length, size - position - 8)` -> `length` in `src/set-builder/wav.ts:39` failed `measures the audio the file holds, not the length its header gives` (`cutShort: 40000`); `DefaultDuration` stays checked at `test/set-builder-pad.test.ts:370`; non-zero `LoopStart` (`2.653061`) stays checked at `test/set-builder-pad.test.ts:349-356`; `defaultIn: 'true', defaultOut: 'false'` stays checked at lines 473, 639, 915, 1003; and two pads in one build (`{ 1: PAD, 2: PAD }`) stay checked at line 551.
- **`test/set-builder-stop-rules.test.ts` deleting `names the stems under more than one target in the order the map first lists them`**: cleared by execution: reversing `[...targetsOf]` in `src/set-builder/checks.ts:39` failed 2 staying tests (`stops on a stem under two targets that no song in the build has` and `stops on stems under two targets with no track count for the target listed last`).
- **`test/set-builder.test.ts` deleting `leaves the old folder exactly as it was when a build that replaces stops`**: cleared by execution and reading: in `src/set-builder/build-set.ts:159-211`, `replaceFolder` is only called after `problems.length > 0` returns `{ ok: false, problems }`; injecting premature deletion under `options.replace` before checks failed `leaves the old folder exactly as it was when a build that replaces fails part way through writing the new set`. Also cleared: `nameBlankLocator(workspace, GRACE, 'Outro')` stays tested at `test/set-builder.test.ts:523`, and all single-song clip/tempo/meter/locator assertions stay covered by the 3-song tests at lines 395-485.
- **`test/set-builder-lights-first-run.test.ts` deleting playlist substring match (`Series Two - November 15, 2026`), lower-case weekly show open-in-Eos test, and copy-number tests**: cleared by execution and reading: mutating `nameKey(name).includes(nameKey(written))` -> `namesMatch(name, written)` in `src/set-builder/lights.ts:473` failed `test/set-builder-lights-pictures.test.ts:528`; mutating `name.toLowerCase()` -> `name` in `src/set-builder/weekly-show.ts:107` failed 3 tests in `test/set-builder-lights-config.test.ts`; the 5 copy-number tests moved intact to unit tests in `test/song-cues.test.ts:82-100`; and the two-song unused-cue check stays at `test/set-builder-lights-first-run.test.ts:239`.
- **`test/set-builder-lights-chain.test.ts` deleting `the hang` row, `runs on into a cue of another song's chain`, and two-song unused-cue chain tests**: cleared by execution and reading: mutating `lights.ts:360` to ignore `hang` failed the staying `the follow and the hang` row; `lights.ts:442-446` formats `times` generically via `listed(times, 'and')` + `times.length === 1 ? 'it' : 'them'` (both singular and plural covered); and all unused-song-cue and shared-chain errors stay unit-tested in `test/song-cues.test.ts:15-78`.
- **`test/set-builder-lights-pictures.test.ts` deleting `says Eos at its address did not answer ... with a "host" config and a pick kept for it`**: cleared by execution and reading: `test/set-builder-lights-pictures.test.ts:872` keeps `macs: 'host', picks: pickOf('Production Mac')`, and mutating the `eos.name === null` branch in `src/set-builder/lights.ts:166` failed 2 tests in `test/set-builder-lights-config.test.ts`.
- **`test/set-builder-plan.test.ts` and `test/set-builder-plan-list.test.ts` deleting `--service-type 997539` build/list tests, `--plan-id` duplicate tests, HTTP Basic test, and summary order/warning duplicates**: cleared by execution and reading: mutating `record.id === serviceType` in `src/set-builder/plan-reader.ts:181` failed `names the type by its own name when --service-type 997539 has no plan on the date, exit 1`; `--plan-id` build stays tested at `test/set-builder-plan.test.ts:438`; `test/planning-center-fake.ts:126` enforces `Authorization: Basic ...` on every request; `Order: none in Planning Center`, `Loops:`, `Skips:`, `Jumps:`, `cannot follow it`, and `already exists, and --replace replaces it.` all stay tested (`plan-list.test.ts:361,452,458`, `plan.test.ts:953-955`); and mutating `padKey` in `src/set-builder/plan-list.ts:93` failed `da9fbd07`'s updated `--pad 1=A` test.
- **`test/set-builder-charts.test.ts` deleting manifest write-failure test and mode `--set-manifest` refusals**: cleared by reading: the manifest write-failure assertions were folded into `test/set-builder-weekly-show.test.ts:260-272` and the mode flag refusals were merged into one table at `test/set-builder-weekly-show.test.ts:327-357`.
- **`test/build-set-skill-quotes.test.ts` deleting prose checks and `ConditionalExpression` unit test**: cleared by execution and reading: the deleted prose checks violated `.claude/rules/testing.md` rule 2 and `tests-state-a-rule`, `foldersNamed` exact-match-beside-copy stays tested in `test/set-builder-command.test.ts:604`, and removing `ts.isConditionalExpression` from `printed()` failed 5 live skill-quote checks in `test/build-set-skill-quotes.test.ts`.
- **`test/set-builder-edit-key.test.ts` and `test/set-builder-edit-failures.test.ts` deleting `mixerVolume` on `--key`, `--key` rig test, and failing-edit `setTimeout(350)` check**: cleared by reading: `src/set-builder/edit-set.ts` runs `--key` through the same `extractLiveEdits` / `applyLiveEdits` path tested in `test/set-builder-edit.test.ts:389-449`, `test/set-builder-edit-key.test.ts` still checks `set-manifest.json` `stemsKey` updates while `test/set-builder-edit-failures.test.ts:304-347` tests server `chartRevision` watching, and `test/set-builder-edit-failures.test.ts:221-242,272-279` verifies failing edits leave `set-manifest.json` untouched without a wall-clock sleep.

## Minor / nits

- `test/set-builder-edit-lights.test.ts:41-42` has two consecutive blank lines left after lifting `fastEnv` to module scope.
- `test/set-builder-weekly-show.test.ts:29-30` has no blank line between `closeAfterEach();` and the comment for `momentOf`.

## Test quality

- **Tests added or modified:** 5 unit tests moved from integration tests to `test/song-cues.test.ts` (`6a5aca6b`), 1 unit test added in `test/plan-order.test.ts` (`a8a0bd85`), 10 CLI tests converted to in-process `pickFolders` unit tests (`test/set-builder-plan-folders.test.ts`), 8 CLI tests converted to in-process `tokenValues` unit tests (`test/set-builder-plan.test.ts`), 1 tautological `--pad 1=G` expectation tightened to `--pad 1=A` (`da9fbd07`), and repeated/prose/duplicated tests trimmed across 35 files (-3,793 / +866 lines net).
- **Base-checkout worktree oracle:** Not run (excluded under non-Claude review rules; `git worktree add` stays out of the run).
- **In-memory mutation probes:** Executed 12 Vitest probes against `src/set-builder/*`, `src/server/playback-controller.ts`, and `test/build-set-skill-quotes.test.ts` via temporary configs under `mktemp -d`. Every probe failed at least one staying test on HEAD, confirming both that the cuts preserved regression coverage and that `da9fbd07` and `a8a0bd85` fail red when their guarded lines are broken.
- **Removal tests found:** 0.
- **Tautology shapes found:** 0.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (3,570 passed, 6 skipped), `pnpm test:skill` (304 passed), `pnpm test:contract` (29 passed), and `pnpm test:scripts` (88 passed) are all green.
- **Commit hygiene:** All 11 commits are clean, in the maintainer's voice, with zero private terms and zero uncommitted changes aside from this review doc. Run `pnpm check:private --stdin` on the PR title and body before opening.
- **Likely reviewer asks:** Whether to fold the two LOW helper-deduplication cleanups (Findings 1 and 2) into `#410` before opening the PR or track them as follow-ups.

## Verdict

**Ready to open a PR with follow-ups.** Zero CRITICAL, HIGH, or MEDIUM findings; every suite and repository check is green, and all 12 executed mutation probes confirm that no cut test left an unguarded regression. Findings 1 and 2 (both LOW) are optional cleanup of walked-past copies of the branch's newly shared helpers inside files this branch already edited, and do not block opening the PR.
