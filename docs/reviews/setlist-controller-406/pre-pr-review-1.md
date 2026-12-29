# Pre-PR review: setlist-controller#406 set builder, tool, README and skill cuts

**Branch:** `setlist-controller-406-set-builder-cuts` vs `origin/main` (merge-base `eea184f5822074701ee0f25e2ef8d897b674f4d9`, "Merge pull request #416 from nick-vogel/setlist-controller-402-template-colour")
**Reviewed at:** HEAD `25134a4eb392e784a95efa67222d4df5df42351d` (`setlist-controller#406 drop the build-set traces another trace passes through`) + 0 files with uncommitted changes, 0 untracked files at start, 90 files total (40 deleted unused Planning Center per-item `*_item_notes.json` fixtures plus 50 modified, added, or deleted source, script, workflow, doc, and test files), +581 / −2289
**Reviewed against:** `nick-vogel/setlist-controller#406` (parent epic `nick-vogel/setlist-controller#401`), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Private-terms & config guards | `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm check:config`, commit author/committer audit | Pass (all three exited 0; all 6 commits use GitHub noreply author/committer) |
| Typecheck, lint, and build | `pnpm typecheck`, `pnpm lint`, `pnpm build` | Pass (all three exited 0) |
| Full default test suite | `pnpm test` (156 files) | Pass (156 passed; 4164 passed, 7 skipped) |
| Skill test suite | `pnpm test:skill` (3 files) | Pass (3 passed; 321 passed) |
| Recording & launcher script tests | `pnpm test:scripts` (2 files) | Pass (2 passed; 94 passed) |
| GitHub Actions CI workflow | Grounded YAML anchors/aliases support in `docs.github.com` ("Reusing workflow configurations") and checked `gh run list --branch setlist-controller-406-set-builder-cuts` | Pass (push CI run on `25134a4e` passed in 1m21s) |
| Printed-line preservation check | Diff audit of all string literals across `src/set-builder/` and `pnpm test:skill` (`test/build-set-skill-quotes.test.ts`) | Pass (0 user-facing printed lines changed) |
| `traces.md` deduplication audit | Node script in `mktemp -d` comparing `git show eea184f5:.claude/skills/build-set/traces.md` against `HEAD` | Pass on outcomes/pins (9 deleted, 106 → 97; 0 pinned sentences lost; 0 listings lost; 0 outcome changes in kept traces); 1 wrong repo prefix found (Finding 2) |
| `README.md` cross-reference check | Verified sections 5, 7, 8, and 12 of `docs/install.md` against every shortened paragraph in `README.md` | Pass (all referenced subsections exist and hold the delegated details) |
| Script smoke tests | Executed `scripts/scrub-propresenter-fixtures.mjs` (missing-dir exit 1 and `version.json` scrub) and `scripts/eos/record-eos-fixtures.py --follow` (fake socket) in `mktemp -d` | Pass (`read-follow-list.json` and `fire-follow-chain.json` match deleted `record-follow.py` packets and metadata) |
| Base-checkout tautology oracle | Not run (`git worktree add` stays out of a non-Claude run); audited all 3 modified test files by reading against `git show eea184f5` | Pass (0 new tests added; 3 mechanical 1–2 line updates matching refactors, no removal tests or tautology shapes) |
| Hardware contract & E2E suites | `pnpm test:contract`, `pnpm test:e2e` | Not run (out of scope / require browser or hardware contract rig; `contract` runs in CI) |

**Overall:** Every acceptance criterion of `setlist-controller#406` holds across all six commits: each cut was verified against current `main`, zero printed lines changed, and `lint`, `typecheck`, `check:config`, `check:private`, `build`, `pnpm test`, `pnpm test:skill`, and `pnpm test:scripts` are all green. There are zero CRITICAL, HIGH, or MEDIUM defects. Two LOW items remain: four walked-past copies of `oneLine`, `listed`, and `isObject` in set-builder files `dc56776a` edited to deduplicate those helpers, and one `Source:` line in `.claude/skills/build-set/traces.md` that rewrote public `setlist-controller#402` as `setlist-controller-archive#402`.

## Confirmed Issues

### 1. Four remaining copies of `oneLine`, `listed`, and `isObject` in set-builder files this branch edited to deduplicate them — LOW
- **Location:** `src/set-builder/built-set.ts:26`, `src/set-builder/checks.ts:201`, `src/set-builder/recipe.ts:362`, `src/set-builder/lights-config.ts:34`
- **Attribution:** Pre-existing, untouched (`git show eea184f5:src/set-builder/built-set.ts` line 28, `git show eea184f5:src/set-builder/checks.ts` line 211, `git show eea184f5:src/set-builder/recipe.ts` line 370, and `git show eea184f5:src/set-builder/lights-config.ts` line 39 all held these expressions on `origin/main`; commit `dc56776a` `setlist-controller#406 merge the set builder logic that was written twice` edited each of these four files specifically to consolidate `oneLine`, `listed`, and `isObject` and walked past these four sites, per `leave-the-code-better` and `whole-surface-of-a-change`).
- **Real-world trigger:** None at runtime; all four sites already compute the same values as the shared helpers. Capped at LOW because no user path fails or behaves differently.
**Evidence** — `src/set-builder/built-set.ts:26`, `src/set-builder/checks.ts:201`, `src/set-builder/recipe.ts:362-367`, `src/set-builder/lights-config.ts:34-37`
```ts
// src/set-builder/built-set.ts:26
const cause = (error instanceof Error ? error.message : String(error)).replace(/\s*\n\s*/g, ' ').replace(/\.$/, '');
// src/set-builder/checks.ts:201
return [`${songs}: ${overlaps} ${needed} ${name} tracks, ${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}, and the template has ${available}.`];
// src/set-builder/recipe.ts:362-367
if (typeof value !== 'object' || value === null || Array.isArray(value)) { ... }
const { [UNPITCHED]: unpitched, ...rest } = value as Record<string, unknown>;
// src/set-builder/lights-config.ts:34-37
if (typeof value !== 'object' || value === null || Array.isArray(value)) { ... }
const given = value as Record<string, unknown>;
```
**Failure mode** — Maintenance drift only: future edits to `oneLine`, `listed`, or `isObject` would miss these four copies inside files that already import (or sit directly adjacent to) the shared helpers.
**Recommended fix** — Reuse `oneLine`, `listed`, and `isObject` at all four sites and drop the redundant `as Record<string, unknown>` casts:
```diff
--- a/src/set-builder/built-set.ts
+++ b/src/set-builder/built-set.ts
@@ -3,6 +3,7 @@ import { join } from 'node:path';
 import { songTitle } from '../shared/snapshot.ts';
 import { child, readAls } from './als.ts';
 import { setFolder, setName } from './build-set.ts';
+import { oneLine } from './recipe.ts';
 import { setSongs } from './set-durations.ts';
 
 // The songs of the set built for a date, read back from its Live set, <output root>/<date> <weekday>/<date>
@@ -23,7 +24,7 @@ export async function readBuiltSet(outputRoot: string, date: string): Promise<{
   try {
     songs = setSongs(child((await readAls(path)).root, 'LiveSet')).map((song, index) => ({ position: index + 1, title: songTitle(song) }));
   } catch (error) {
-    const cause = (error instanceof Error ? error.message : String(error)).replace(/\s*\n\s*/g, ' ').replace(/\.$/, '');
+    const cause = oneLine(error).replace(/\.$/, '');
     return { ok: false, problem: `the set built for ${date}, ${path}, cannot be read: ${cause}.` };
   }
   if (songs.length === 0) return { ok: false, problem: `the set built for ${date}, ${path}, holds no song: none of its locators reads as "<song number> - <section name>".` };
```
```diff
--- a/src/set-builder/checks.ts
+++ b/src/set-builder/checks.ts
@@ -198,7 +198,7 @@ function slotProblems(started: Song, earlier: RingingSong[], targets: Map<string
     const songs = [...earlier.slice(from).map(({ song }) => song.folder), started.folder].join(' into ');
     const counts = [...rings.map((share, at) => `${share} for the ${ordinal(at + 1)} song's ring`), `${coming} for the ${ordinal(rings.length + 1)} song`];
     const overlaps = rings.length > 1 ? 'the overlaps need' : 'the overlap needs';
-    return [`${songs}: ${overlaps} ${needed} ${name} tracks, ${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}, and the template has ${available}.`];
+    return [`${songs}: ${overlaps} ${needed} ${name} tracks, ${listed(counts, 'and')}, and the template has ${available}.`];
   });
 }
```
```diff
--- a/src/set-builder/recipe.ts
+++ b/src/set-builder/recipe.ts
@@ -359,12 +359,12 @@ export function stemMapShape(value: unknown, displayName?: string): StemMap {
 // `_unpitched` that is not a list of strings, or that lists a name that is no group and no stem of the map, throws one
 // line that names the file.
 export function stemMapParts(value: unknown, displayName?: string): StemMapParts {
-  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
+  if (!isObject(value)) {
     throw new Error(ofFile(`config/stem-map.json must be an object that lists each group's stem names, and its top level is ${jsonKind(value)}.`, displayName));
   }
   const entries: [string, string[]][] = [];
   const groups: string[] = [];
-  const { [UNPITCHED]: unpitched, ...rest } = value as Record<string, unknown>;
+  const { [UNPITCHED]: unpitched, ...rest } = value;
   for (const [group, stems] of Object.entries(rest)) {
```
```diff
--- a/src/set-builder/lights-config.ts
+++ b/src/set-builder/lights-config.ts
@@ -1,5 +1,6 @@
 import { readFile } from 'node:fs/promises';
 import { join } from 'node:path';
+import { isObject } from '../shared/set-manifest.ts';
 import { jsonKind, oneLine } from './recipe.ts';
 
 // The lights config at config/lights.json in this repository, beside the stem map: the names the lights step knows its
@@ -31,10 +32,10 @@ export async function readLightsConfig(path = join(import.meta.dirname, '../..',
   } catch (error) {
     throw new Error(`${FILE} is not valid JSON: ${oneLine(error)}`, { cause: error });
   }
-  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
+  if (!isObject(value)) {
     throw new Error(`${FILE} must be an object that gives ${NAMES.join(' and ')}, and its top level is ${jsonKind(value)}.`);
   }
-  const given = value as Record<string, unknown>;
+  const given = value;
   const problems = NAMES.flatMap((name) => {
```
**Remediation brief**
- **Design intent:** `oneLine` (`src/set-builder/recipe.ts:410`), `listed` (`src/set-builder/song-cues.ts:201`), and `isObject` (`src/shared/set-manifest.ts:123`) are the shared helpers for single-line error formatting, Oxford-less `"a, b and c"` list joins, and plain-object JSON narrowing. Importing `oneLine` into `built-set.ts` introduces no cycle (`built-set.ts` is imported only by `lights.ts` and as a type by `song-cues.ts`). In `checks.ts:199`, `counts` always holds at least two entries (`rings` has at least one element plus `coming`), so `listed(counts, 'and')` returns the exact same string.
- **Full surface:** `src/set-builder/built-set.ts:1-6,26`, `src/set-builder/checks.ts:201`, `src/set-builder/recipe.ts:362,367`, `src/set-builder/lights-config.ts:1-4,34,37`.
- **Must preserve:** Exact printed error messages on all four paths (including the trailing `.replace(/\.$/, '')` in `built-set.ts:26` and exact `config/stem-map.json` / `config/lights.json` prefix wording), verified by `test/set-builder-lights-first-run.test.ts`, `test/set-builder-overlap.test.ts`, `test/set-builder-stop-rules.test.ts`, `test/set-builder-lights-config.test.ts`, and `test/build-set-skill-quotes.test.ts`.
- **Do not touch:** `src/set-builder/recipe.ts:373` (see Reviewed and Dismissed: importing `listed` from `./song-cues.ts` into `recipe.ts` would create a `recipe.ts -> song-cues.ts -> lights-config.ts -> recipe.ts` runtime import cycle).
- **Proof:** `pnpm typecheck && pnpm lint && pnpm vitest run test/set-builder-lights-first-run.test.ts test/set-builder-overlap.test.ts test/set-builder-stop-rules.test.ts test/set-builder-lights-config.test.ts test/build-set-skill-quotes.test.ts`

### 2. Comment hygiene — LOW (aggregated)
- `.claude/skills/build-set/traces.md:4509` — `Source: setlist-controller-archive#402 acceptance criterion 2: the lights step cannot know the template's colour, and says so` → `Source: setlist-controller#402 acceptance criterion 2: the lights step cannot know the template's colour, and says so` (Introduced by `25134a4e`; trace `402-template-colour-not-known` was added by `c2c67ac4` for public `setlist-controller#402`, whereas `setlist-controller-archive#402` is an unrelated earlier issue.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `.github/workflows/ci.yml` YAML anchors (`&checkout`, `&pnpm`, `&node` / `*checkout`, `*pnpm`, `*node`) — GitHub Actions natively supports YAML anchors and aliases (`docs.github.com`, "Reusing workflow configurations"), and the live push CI run for `25134a4e` already passed on GitHub.
- `src/set-builder/edit-set.ts:162` (`recipe: { ...recipe, charts: planned.songs }`) and `src/set-builder/main.ts:683` (`plan: ... planId: values['plan-id']`) — `buildRecipe` (`src/set-builder/recipe.ts:104-142`) reads only the six `RecipeExtras` fields and never spreads `extras`; `buildSet` only writes `recipe` via `writeJsonAtomic`, where `JSON.stringify` drops `planId: undefined`.
- `src/set-builder/edit-set.ts:262` (`untouchedSongs` using object identity `old.includes(song)` / `old.indexOf(song)`) — `recipe.songs` holds distinct objects from `JSON.parse`, each edit action preserves untouched entries by reference and creates new objects for modified/inserted entries, `planKey` pitch-shift explicitly adds `.set(position, position)`, and no caller depends on `Map` insertion order.
- `src/set-builder/live-edits.ts:216-226,241,268` (`songSpans` dropping sort/min-time and `padTrack(liveSet)` replacing `isPadTrack`) — Both `songSpans` callers (`lines 72, 97`) pass `sortedLocators(liveSet)`, which is already sorted by `Time`; `buildSet` already enforces valid `TrackGroupId`/`EffectiveName` and rejects duplicate `PAD` tracks via `sharedTargetNames`.
- `src/set-builder/cue-clips.ts:78-99` and `src/set-builder/write-set.ts:159-208` (`fileClip` extraction and `replaceItems` move to `als.ts`) — Line-by-line comparison against `$BASE` confirms every XML attribute and child element matches identically for both spoken cues and pads (`padClip` overwrites `FadeOut` via `setFade`), and `replaceItems` in `als.ts` adds only the empty-array guard.
- `src/set-builder/weekly-show.ts:94-99` (`saveTimeOf` rewrite) — Both `name` and `wanted` are lowercased before slicing by `wanted.length + 1` and `-EXTENSION.length` (ASCII `.esf3d`), and `lights-config.ts` rejects empty show names, so behaviour matches `$BASE` on all valid configs.
- `src/set-builder/png.ts:16-44` (dropping `try/catch` around `inflateSync` and shortening error messages) — `src/set-builder/lights.ts:510` is the sole caller of `decodePng` and catches all errors into `{ why: 'the picture cannot be read' }`, discarding the message.
- `src/set-builder/plan-warnings.ts:81-91` (`songFacts`) and `src/set-builder/plan-order.ts:99-151` (passing `walk` to `plannedLoops`) — `songFacts` halves `.als` reads during `--plan --list` while preserving `meter: undefined` when `!hasStartingValues(song)` and catching read errors identically; `walkOrder` is pure and `plannedLoops` does not mutate `walk`.
- `src/set-builder/main.ts:606` (`skeleton()` calling `readMatch`) and `src/set-builder/recipe.ts:340` (`ofFile`) — Both produce byte-for-byte identical error lines to `$BASE`, and `ofFile` keeps full default-path literals intact for `test/build-set-skill-quotes.test.ts`.
- `src/set-builder/recipe.ts:373` (inline `groups.slice(0, -1).join(', ') and ...` not switched to `listed`) — Importing `listed` from `./song-cues.ts` into `recipe.ts` would create a runtime circular import (`recipe.ts -> song-cues.ts -> lights-config.ts -> recipe.ts`); leaving it inline is intentional.
- `README.md` cuts (`9202357c`) and `.claude/skills/build-set/SKILL.md` + `traces.md` cuts (`25134a4e`) — Every delegated `docs/install.md` section (5, 7, 8, and 12) holds the details shortened in `README.md`; the deleted `SKILL.md` "What it touches" sentence already exists at `SKILL.md:171`; the 9 deleted traces lose 0 pinned sentences and 0 listings, and all 19 other rewritten issue references belong to `setlist-controller-archive`.
- `scripts/eos/record-eos-fixtures.py` (`--follow` merging `record-follow.py`, removing `sys.path.insert`), `scripts/scrub-folders.mjs`, and 40 deleted `*_item_notes.json` fixtures — Smoke-tested `--follow` (identical OSC packets and metadata to deleted `record-follow.py`) and `scrub-propresenter-fixtures.mjs`; removing `sys.path.insert` still works for documented `python3 scripts/eos/...` invocations and `test/eos-recording-scripts.test.ts` (fails only under undocumented direct `python3 -I scripts/eos/...`); none of the 40 deleted per-item `*_item_notes.json` fixtures was referenced by any test or source file.

## Minor / nits

- Running `python3 -I scripts/eos/record-eos-fixtures.py --help` or `python3 -I scripts/eos/build-eos-test-show.py` directly now fails with `ModuleNotFoundError: No module named 'eososc'` because `-I` omits the script directory from `sys.path`, whereas documented `python3 scripts/eos/...` runs and `test/eos-recording-scripts.test.ts` (which prepends `scripts/eos` to `sys.path`) both work.

## Test quality

Branch adds 0 new tests. Three existing test files received mechanical 1–2 line updates matching the refactors:
- `test/build-set-skill.test.ts:20`: `TRACE_COUNT` updated `106` → `97` to match the 9 removed traces.
- `test/scrub-pco-fixtures.test.ts:141`: copies the new shared helper `scripts/scrub-folders.mjs` beside `scripts/scrub-pco-fixtures.mjs` in the temp-dir invocation test.
- `test/song-meters.test.ts:6,106`: updated import/call from removed wrapper `writeSetManifest` to `writeJsonAtomic`.

No removal tests or tautology shapes were added. The base-checkout worktree oracle was not run because `git worktree add` stays out of a non-Claude run.

## Before opening the PR

- **CI readiness:** Green locally (`pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm check:config`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm test:skill`, `pnpm test:scripts`) and green on GitHub Actions CI for `25134a4e`.
- **Commit hygiene:** Clean working tree (only this review doc will be untracked until committed). All 6 commits use Nick's GitHub noreply address and pass `pnpm check:private --range origin/main..HEAD`.
- **Likely reviewer asks:** None beyond the two optional LOW cleanups above.

## Verdict

**Ready to open a PR as-is** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW). No finding blocks opening or merging the PR; Finding 1 (four remaining copies of deduplicated helpers in touched files) and Finding 2 (`setlist-controller-archive#402` → `setlist-controller#402` in `traces.md:4509`) are optional LOW cleanups or follow-up items.
