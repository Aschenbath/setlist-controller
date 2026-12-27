# Pre-PR review: setlist-controller#402 template light colour after edits

**Branch:** `setlist-controller-402-template-colour` vs `origin/main` (merge-base `172f133a55081bd0334bae51b955530d08350170`, "Merge pull request #400 from nick-vogel/setlist-controller-396-fake-eos-nodelay")
**Reviewed at:** HEAD `c2c67ac4076994be1f46f815b71afcfe27389cae` (`setlist-controller#402 Give a song with no picture the template's light colour after an edit, not the colour its cue held`) + 0 files with uncommitted changes, 0 untracked files at start, 12 files total, +231 / -47
**Reviewed against:** `nick-vogel/setlist-controller#402`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Typecheck | `pnpm typecheck` | Pass |
| Lint | `pnpm lint` | Pass |
| Build | `pnpm build` | Pass |
| Private-terms & config guards | `pnpm check:private`, `pnpm check:private --range 172f133a55081bd0334bae51b955530d08350170..HEAD`, `pnpm check:config` | Pass (all three exited 0; commit uses GitHub noreply author/committer) |
| Changed & skill test suites | `pnpm vitest run test/set-builder-edit-lights.test.ts test/song-cues.test.ts test/build-set-skill.test.ts` | Pass (3 files, 150 tests) |
| Lights, edit & skill-quote suites | `pnpm vitest run test/set-builder-lights-first-run.test.ts test/set-builder-lights-chain.test.ts test/set-builder-lights-config.test.ts test/set-builder-lights-pictures.test.ts test/set-builder-edit.test.ts test/set-builder-edit-failures.test.ts test/build-set-skill-quotes.test.ts test/build-set-skill-examples.test.ts` | Pass (8 files, 411 tests) |
| Full default suite | `pnpm test` (156 files) | 155 passed, 1 failed (`test/eos.test.ts:188` reconnect timeout under full-suite load); `test/eos.test.ts` last touched in `292cf31e` (outside branch) and passed all 302 tests in isolation (`pnpm vitest run test/eos.test.ts`) |
| Base-checkout tautology oracle | Not run (`git worktree add` stays out of a non-Claude run); audited all added/modified tests by reading against `git show 172f133a` | All three new tests in `test/set-builder-edit-lights.test.ts` assert behaviour absent at `$BASE`; no removal tests or tautology shapes; one sub-guard coverage gap found (Finding 2) |
| Edge-case execution repros | Node harness against `HEAD` (`docs/reviews/setlist-controller-402/repro/review-1-drop-reset-colour.mjs` and legacy `--drop`-first check) | Proved Finding 1 (`--drop 3` with intervening non-song cue or chain on Song 3 leaves dropped song colour in unused cue/chain, while subsequent `--add` restores template colour); confirmed `lights.ts:318` works when `--drop 3` runs first on a recipe without `templateColours` |
| Hardware contract & E2E suites | `pnpm test:contract`, `pnpm test:e2e`, `pnpm test:scripts` | Not run (out of scope / require browser or hardware contract rig) |

**Overall:** Every acceptance criterion of `setlist-controller#402` holds: a song with no picture after `--swap`, `--drop`, or `--add` receives the template's colour recorded in `set-recipe.json` (and never another song's colour under the name `template colour`), unknown template colours are reported honestly as `colour kept, the template's is not known`, and a first run on a fresh weekly show works as before. There are zero CRITICAL, HIGH, or MEDIUM findings. Three LOW items remain: an unused dropped cue (or its build chain) keeps the dropped song's colour when it is not immediately after the new last owned cue, one new test masks the `reset`-cue unknown-colour guard by running `--swap` before `--drop`, and one test helper comment names a helper that does not exist.

## Confirmed Issues

### 1. Dropping a song leaves the dropped song's colour in its cue when a non-song cue precedes it, and in its chain cues whenever it had a chain — LOW
- **Location:** `src/set-builder/lights.ts:416-421` (with `src/set-builder/song-cues.ts:70-82`)
- **Attribution:** Pre-existing, exposed (`git show 172f133a:src/set-builder/lights.ts` line 392 recorded only `labels` and `restore` cues and never `reset` cues or their chains; `c2c67ac4` switched `restore` cues to `templateColours`, so an adjacent dropped cue like cue 22 in `CHURCH_SHOW` now gets its template colour back while a non-adjacent dropped cue or a dropped song's chain cue does not).
- **Real-world trigger:** Build a 3-song set whose Song 3 cue either follows a non-song cue (such as `15 Offering`) or runs on into a build chain (`22 -> 23`), run `pnpm build-set --lights` while Song 3 has a picture, then run `pnpm build-set edit --drop 3` and keep the 2-song set. Cue 22 is relabelled `"Song 3"`, while cue 22 (with an intervening non-song cue) or cue 23 (the build cue) retains the dropped song's colour in Eos. Capped at LOW because no active song in the 2-song set fires the unused cue, and adding a 3rd song with no picture via `edit --add` restores the template colour to both cue 22 and cue 23 from `recipe.lights.templateColours` (verified by execution).
**Evidence** — `src/set-builder/lights.ts:416-421`
```ts
  const held = (cue: string) => (channel: number) => templateColours[cue]?.[channel] ?? atStart.get(cue)!.get(channel)!.colour;
  const recordings: { cue: string; colourOf: (channel: number) => EosColour }[] = labels.flatMap(({ cue, chain }, at) => {
    const found = colours[at]!;
    return [cue, ...chain].map((owned) => ({ cue: owned, colourOf: 'colour' in found ? () => found.colour : held(owned) }));
  });
  for (const cue of restore) recordings.push({ cue, colourOf: held(cue) });
```
**Failure mode** — With cue `15` (`Offering`) between Song 2 (`11`) and Song 3 (`22`), `findSongCues` returns `restore: ['15']` and `reset: [{ cue: '22', label: 'Song 3' }]`, so `writeSongCues` relabels cue 22 without recording its template colour back. With Song 3 chaining `22 -> 23` (`Build`), `restore` includes `'22'` only, so cue 23 keeps the dropped song's colour. Proved by `node docs/reviews/setlist-controller-402/repro/review-1-drop-reset-colour.mjs` (both assertions fail on `c2c67ac4`).
**Recommended fix** — Record known template colours back into any `reset` cue and its walked chain cues that are not already in `restore`:
```diff
--- a/src/set-builder/song-cues.ts
+++ b/src/set-builder/song-cues.ts
@@ -51,3 +51,3 @@
-export type SongCues = { songCues: SongCue[]; restore: string[]; reset: { cue: string; label: string }[] } | { problem: string };
+export type SongCues = { songCues: SongCue[]; restore: string[]; reset: { cue: string; label: string; chain: string[] }[] } | { problem: string };
@@ -78,2 +78,3 @@
-        reset.push({ cue: cues[at]!.number, label: labelAt(index + 1) });
+        const entry = { cue: cues[at]!.number, label: labelAt(index + 1), chain: [] as string[] };
+        reset.push(entry);
         unused.set(at, index + 1);
@@ -137,2 +138,3 @@
+  const resetByCue = new Map(reset.map((entry) => [entry.cue, entry]));
   for (const [start, position] of unused) {
     const { number, label } = cues[start]!;
+    const resetEntry = resetByCue.get(number);
     const walked = new Set([start]);
     let next = runsOnInto(cues, start);
     while (next !== undefined && next >= 0 && next < cues.length && !walked.has(next) && !unused.has(next)) {
       const held = owner.get(next);
       const reached = cues[next]!.number;
       if (held?.cue === reached) break;
       if (held !== undefined) {
         return { problem: `the chain of ${named({ song: { position, title: label }, cue: number })} runs on into cue ${cueList}/${reached}, ${inChainOf(held)}` };
       }
+      resetEntry?.chain.push(reached);
       walked.add(next);
       next = runsOnInto(cues, next);
     }
   }
```
```diff
--- a/src/set-builder/lights.ts
+++ b/src/set-builder/lights.ts
@@ -421,1 +421,8 @@
   for (const cue of restore) recordings.push({ cue, colourOf: held(cue) });
+  const restored = new Set(restore);
+  for (const cue of reset.flatMap(({ cue, chain }) => [cue, ...chain])) {
+    if (restored.has(cue)) continue;
+    const known = templateColours[cue];
+    if (known !== undefined && known !== null && colourChannels.every((channel) => known[channel] !== undefined)) {
+      recordings.push({ cue, colourOf: (channel) => known[channel]! });
+      restored.add(cue);
+    }
+  }
```
**Remediation brief**
- **Design intent:** `findSongCues` computes active song cues and their chains (`songCues`), non-owned cues immediately following owned cues (`restore`) to stop colour tracking, and trailing cues from a longer previous set (`reset`) whose labels revert to `Song N`. Unused song chains are already walked in `findSongCues` without failing on out-of-list links or loops. `writeSongCues` should restore any `reset` cue and its chain cues whose template colour is already known in `templateColours`, without duplicating cues already in `restore` and without touching cues whose template colour is unknown (`null` or incomplete across `colourChannels`).
- **Full surface:** `src/set-builder/song-cues.ts:51,78,137-151` (`reset` type and chain collection during the existing `unused` walk), `src/set-builder/lights.ts:421` (append known `reset` + chain restores deduplicated against `restore`), and `test/song-cues.test.ts` (verify `reset` entries where asserted; currently all `toEqual` cases have `reset: []`).
- **Must preserve:** Existing `labels` and `restore` recording order (`test/set-builder-lights-chain.test.ts`, `test/set-builder-lights-pictures.test.ts`); unused song chains with out-of-list links or loops must never stop a run (`test/song-cues.test.ts:55`); `reset` cues with unknown template colour (`null` / missing channels) must not throw on `atStart.get(cue)!` and must keep their existing colour; if Eos fails to take the colour on a restored `reset` cue, the existing `not.length > 0` check surfaces `${NOT_DONE} ... ${CHANGED}`.
- **Do not touch:** The `templateColours` computation in `src/set-builder/lights.ts:304-318` (already preserves both cue 22 and cue 23 in `recipe.lights.templateColours` and marks unknown reset cues `null`).
- **Proof:** `node docs/reviews/setlist-controller-402/repro/review-1-drop-reset-colour.mjs` (currently exits 1 reporting both failures; must exit 0 after the fix).

### 2. The unknown-template-colour test never exercises the `reset`-cue `??= null` guard — LOW
- **Location:** `test/set-builder-edit-lights.test.ts:336-350` (covering `src/set-builder/lights.ts:318`)
- **Attribution:** Introduced (`c2c67ac4`, `git show 172f133a:test/set-builder-edit-lights.test.ts` ended at line 247; `git log -S'templateColours' 172f133a..HEAD` returns `c2c67ac4`).
- **Real-world trigger:** No live failure today because `src/set-builder/lights.ts:318` (`for (const { cue } of reset) templateColours[cue] ??= null;`) works as written (verified by running `--drop 3` first on a recipe with `templateColours` deleted, which wrote `{"1":null,"11":null,"22":null}` and reported `colour kept, the template's is not known` on the following `--add`). However, in `test/set-builder-edit-lights.test.ts:343`, `--swap 2 goodness` runs first on the same recipe and writes `templateColours['22'] = null` before `--drop 3` runs, so deleting `lights.ts:318` leaves the test suite green (`tests-can-go-red`).
**Evidence** — `test/set-builder-edit-lights.test.ts:336-350`
```ts
  it("says the template's colour is not known, and keeps the cue's colour, when no run recorded it", async () => {
    const { folder, colours, edit } = await litShow();
    const recipe = await readRecipeJson(folder);
    delete recipe.lights!.templateColours;
    await writeFile(recipePath(folder), JSON.stringify(recipe));
    const before = colours('11');

    // The drop leaves cue 22 labelled "Song 3", and the add takes it again: its colour is still not known.
    for (const [args, cue] of [[['--swap', '2', 'goodness'], '1/11'], [['--drop', '3'], '1/11'], [['--add', 'trust'], '1/22']] as const) {
      const { stdout } = await edit(...args);
      expect(templateLines(stdout)).toEqual([]);
      expect(stdout).toMatch(new RegExp(`cue ${cue}  colour kept, the template's is not known  no presentation`));
    }
    expect(colours('11')).toEqual(before);
  });
```
**Failure mode** — Iteration 1 (`--swap 2 goodness`) runs with `recorded === undefined` and writes `templateColours = { '1': null, '11': null, '12': null, '22': null }`. Iteration 2 (`--drop 3`) then receives `'22': null` already present in `recorded`, making `lights.ts:318` redundant in the test. If a later change removes `lights.ts:318`, a pre-#402 recipe whose first edit is `--drop 3` followed by `--add <no-picture song>` would falsely treat the reset `"Song 3"` cue as untouched and report the dropped song's colour as `template colour`, while this test would still pass.
**Recommended fix** — Re-read the recipe and delete `templateColours` immediately before `--drop 3`, so `--drop 3` runs with `recorded === undefined` and `lights.ts:318` is required to keep cue 22 unknown on `--add`:
```diff
--- a/test/set-builder-edit-lights.test.ts
+++ b/test/set-builder-edit-lights.test.ts
@@ -342,6 +342,16 @@
     // The drop leaves cue 22 labelled "Song 3", and the add takes it again: its colour is still not known.
-    for (const [args, cue] of [[['--swap', '2', 'goodness'], '1/11'], [['--drop', '3'], '1/11'], [['--add', 'trust'], '1/22']] as const) {
+    for (const [args, cue, dropRecorded] of [
+      [['--swap', '2', 'goodness'], '1/11', false],
+      [['--drop', '3'], '1/11', true],
+      [['--add', 'trust'], '1/22', false],
+    ] as const) {
+      if (dropRecorded) {
+        const current = await readRecipeJson(folder);
+        delete current.lights!.templateColours;
+        await writeFile(recipePath(folder), JSON.stringify(current));
+      }
       const { stdout } = await edit(...args);
       expect(templateLines(stdout)).toEqual([]);
       expect(stdout).toMatch(new RegExp(`cue ${cue}  colour kept, the template's is not known  no presentation`));
```
**Remediation brief**
- **Design intent:** When a legacy recipe (pre-#402, with no `templateColours`) is edited with `--drop` first, `lights.ts:318` writes `null` for each reset cue so that a subsequent `--add` (which finds the reset cue by its `"Song N"` label with `unlabelled: true`) does not misread it as an untouched template cue.
- **Full surface:** `test/set-builder-edit-lights.test.ts:336-350`. Re-reading `readRecipeJson(folder)` before deleting `templateColours` keeps the post-swap `songs` and `lights.labelled` intact while clearing only `templateColours`.
- **Must preserve:** All three assertions (`--swap 2 goodness` -> `1/11`, `--drop 3` -> `1/11`, `--add trust` -> `1/22`), `templateLines(stdout)` empty on all three, and `expect(colours('11')).toEqual(before)`.
- **Do not touch:** `src/set-builder/lights.ts:318` itself (already correct).
- **Proof:** Temporarily commenting out `src/set-builder/lights.ts:318` must cause `pnpm vitest run test/set-builder-edit-lights.test.ts` to fail on the `--add trust` step, and restoring line 318 must pass all 9 tests in `test/set-builder-edit-lights.test.ts`.

### 3. Comment hygiene — LOW (aggregated)
- `test/set-builder-edit-lights.test.ts:261` — ``...`lights` runs the lights step again, and `saved` writes the file Eos's save makes.`` → ``...`lights` runs the lights step again, and `edit` edits the set, both saving the file Eos's save makes.`` (`litShow` has no `saved` helper; `lights` and `edit` write `eos.showPath()!` inline.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `src/set-builder/lights.ts:304` (`fresh = labels[0]?.unlabelled === true`) — cleared: `edit --drop` refuses to drop the last song and `reset` only starts at `songs.length >= 1`, while `setLabel` verifies every song label reads back before recording any colour; no real path leaves cue 1 labelled `"Song 1"` on an already-coloured show, and reopening a brand-new weekly show legitimately resets `templateColours` to `{}`.
- `src/set-builder/lights.ts:309` (`colourChannels.every((channel) => kept[channel] !== undefined) ? kept : null`) — cleared: if `colourChannels` in `config/lights.json` grows after an earlier run, conservatively returning `null` and printing `colour kept, the template's is not known` avoids claiming `template colour` for a channel whose earlier state is unknown.
- `src/set-builder/lights.ts:314-315,440` (`templateColours[cue] === null` check on song cue without checking chain cues) — cleared: without hand-editing `set-recipe.json` or manually rewiring cue chains in Eos after a `colourChannels` change, `templateColours[owned]` is `null` if and only if `templateColours[cue]` is `null` (confirmed on the legacy `--drop 3` -> `--add` path with chain `22 -> 23`, where `templateColours['22'] = null` propagates `untouched = false` to cue 23).
- `src/set-builder/recipe.ts:423-426` (`isTemplateColours` omits `Number.isFinite` and `0..100` bounds) — cleared: `parseRecipe` parses JSON via `JSON.parse`, which never yields `NaN` or `Infinity`, and no writer in the repo produces out-of-range channel colours (hand-edited recipes are manufactured inputs).
- `test/eos.test.ts:188` failure during full `pnpm test` run — dismissed as pre-existing load flake: `test/eos.test.ts` was last touched in `292cf31e` (outside this branch's diff), touches `src/server/eos.ts` rather than `src/set-builder/`, and passed 302/302 tests in isolation.

## Minor / nits

- `.claude/skills/build-set/SKILL.md:145` — The opening clause of the `0:` bullet still says ``or `template colour` and why`` while the closing sentence of the same bullet routes both `` `template colour` `` and `` `colour kept, the template's is not known` `` to `Template colour`. Changing the opening clause would require updating the pinned sentence in `.claude/skills/build-set/traces.md:4408`, and the closing sentence already routes the skill correctly.

## Test quality

Tests added: 3 (`test/set-builder-edit-lights.test.ts:295,317,336`) plus 1 skill trace (`402-template-colour-not-known` in `.claude/skills/build-set/traces.md`, counted by `test/build-set-skill.test.ts:20`) and 2 existing assertions updated (`test/set-builder-edit-lights.test.ts:52`, `test/song-cues.test.ts:66-67`) · base-checkout oracle: not run (`git worktree add` excluded in non-Claude run; by diff inspection all three new tests fail against `172f133a`) · removal tests: 0 · tautology shapes found: 0 · coverage gap: `test/set-builder-edit-lights.test.ts:336-350` masks `src/set-builder/lights.ts:318` (Finding 2).

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm check:config`, `pnpm check:private --range 172f133a..HEAD`, `pnpm test:skill` (`test/build-set-skill*.test.ts`), and all 11 set-builder lights/edit/song-cues/skill test files (561 tests) pass. Note that full `pnpm test` hit an unrelated load flake in `test/eos.test.ts:188` (passed 302/302 on rerun).
- **Commit hygiene:** Single clean commit `c2c67ac4` with GitHub noreply author/committer and no private terms or em-dashes. Commit this review doc (and `repro/review-1-drop-reset-colour.mjs`) only if desired; do not commit scratch files.
- **Likely reviewer asks:** None blocking. The three LOW findings (dropped non-adjacent/chained cue colour restoration, testing `lights.ts:318` directly, and fixing the stale `saved` comment) can either be addressed quickly or tracked as follow-ups.

## Verdict

**Ready with follow-ups** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW). No finding blocks opening the PR; all four acceptance criteria of `setlist-controller#402` are met and verified.
