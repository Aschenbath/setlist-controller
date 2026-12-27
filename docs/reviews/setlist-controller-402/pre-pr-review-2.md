# Pre-PR review: setlist-controller#402 A song with no picture keeps the dropped song's light colour (adversarial)

**Branch:** `setlist-controller-402-template-colour` vs `origin/main` (merge-base `172f133a55081bd0334bae51b955530d08350170`, "Merge pull request #400 from nick-vogel/setlist-controller-396-fake-eos-nodelay")
**Reviewed at:** HEAD `a401c0b16bddbe93f0c4a791633931159768c7e5` ("setlist-controller#402 pre-PR review 1"), clean starting tree (0 uncommitted changes, 0 untracked files); 14 files changed, +486 / -47 against merge-base (12 product, test, and doc files outside `docs/reviews/`).
**Reviewed against:** `nick-vogel/setlist-controller#402` ("A song with no picture keeps the dropped song's light colour"), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`.
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how
| Check | Method | Result |
| --- | --- | --- |
| Working surface & SHAs | `git merge-base`, `git diff --stat`, `git status --porcelain`, `git cat-file -t` | 2 commits (`c2c67ac4`, `a401c0b1`), 14 files (+486 / -47), clean starting tree; merge-base and HEAD verified as commits. |
| Affected test suites | `pnpm exec vitest run test/song-cues.test.ts test/set-builder-edit-lights.test.ts test/build-set-skill.test.ts` | 3 test files, 150 tests passed. |
| Typecheck, lint, config & private checks | `pnpm typecheck && pnpm lint && pnpm check:config && pnpm check:private --range origin/main..HEAD` | All 4 exited 0 with no findings. |
| Attack 1: untitled Song 1 locator (`1 - Count Off`) on re-run | `node docs/reviews/setlist-controller-402/repro/review-2-untitled-song-1-fresh.mjs` | **Broke** (Confirmed Issue 1). `fresh = labels[0]?.unlabelled === true` fired on Run 2, wiped `templateColours`, recorded Song 2's dropped colour `[100, 28, 20]` back into cue 11, and printed `template colour`. |
| Attack 2: legacy pre-#402 drop + intermediate #402 run + `--add` | `node docs/reviews/setlist-controller-402/repro/review-2-legacy-null-template-colours.mjs` | **Broke** (Confirmed Issue 2). Intermediate `--lights` wrote `{"1":null,"11":null}` into `templateColours`; subsequent `edit --add goodness` saw `recorded !== undefined && unlabelled`, kept Song 3's dropped colour `[100, 28, 20]` in cue 22, and printed `template colour`. |
| Attack 3: `--drop` with non-song cue before dropped song and chain on dropped song | `node docs/reviews/setlist-controller-402/repro/review-2-drop-non-restore-and-chain.mjs` | **Broke** (Confirmed Issue 3). After `edit --drop 3`, cue 22 (relabelled `"Song 3"`, separated from Song 2 by cue 15 `"Prayer"`) and its chain cue 23 (`"Build 3"`) both kept Song 3's dropped colour `[100, 28, 20]` in Eos. A later `--add goodness` did restore both from `templateColours`. |
| Attack 4: `--lights` switching `--show-folder` on an already-labelled show | `node docs/reviews/setlist-controller-402/repro/review-2-show-folder-template-colours.mjs` | **Broke** (Confirmed Issue 4). Second show folder's cue 22 was overwritten with show folder 1's template colours (`FRONT`/`BACK`) and printed `template colour` instead of `colour kept, the template's is not known`. |
| Attack 5: `colourChannels` extended from 3 to 6 channels between Run 1 and Run 2 | Executed scratch script against `runBuildSetCli` with custom `lightsConfigPath` (`[1,2,3]` -> `[1,2,3,16,17,18]`) | **Held**. `edit --swap 2 goodness` and subsequent `--drop 3` + `--add goodness` reported `colour kept, the template's is not known` and set `templateColours['22'] = null`. |
| Attack 6: distinct template colours on song cue vs chain cue + `--add` Song 3 with chain | Executed scratch script on `SHOW` with distinct `T11`, `T12`, `T22`, `T23` | **Held**. `edit --swap 2 goodness` restored `T11` on cue 11 and `T12` on cue 12; `edit --add trust` restored `T22` on cue 22 and `T23` on cue 23. |
| Attack 7: `eos.save()` timeout on Run 1, operator saves by hand, then Run 2 `--lights` | Executed scratch script with `eos.holdSaves()` on Run 1 followed by Run 2 on the saved show | **Held**. Run 1 exited 1 without writing `recipe.lights`; Run 2 exited 0 and reported `colour kept, the template's is not known` for the no-picture song. |
| Attack 8: `edit --swap 2 goodness` fails with Eos refusing, then `--lights` recovers | Executed scratch script with `eos.refuse()` during edit, then `eos.accept()` and `--lights` | **Held**. `recipe.lights.labelled` and `templateColours` survived the failed edit; subsequent `--lights` restored cue 11's template colour and printed `template colour`. |
| Attack 9: copy cue lifecycle (4-song fresh run, `--swap 4`, `--drop 4`, `--add`) | Executed scratch script on 4-song set (`['grace', 'yes and', 'yes and', 'i speak']`) | **Held**. Cue 23 restored cue 22's template colour after `--swap 4 goodness` and after `--drop 4` + `--add trust`. |
| Attack 10: `--add --at 1` and `--drop 1` with distinct per-cue template colours (`T1`, `T11`, `T22`) | Executed scratch script shifting songs down and back up | **Held**. Each cue restored its own cue's template colour (`T1` on cue 1, `T22` on cue 22, `T11` on cue 11). |
| Attack 11: `parseRecipe` / `isTemplateColours` malformed and boundary shapes | Executed scratch script calling `parseRecipe` on 9 shapes (`null`, `[]`, `{}`, `{ "11": null }`, `{ "11": {} }`, 2-tuple, 4-tuple, string channel value, out-of-range numbers) | **Held**. Rejected `null`, `[]`, 2-tuple, 4-tuple, and string entries; accepted valid maps and `{ "11": null }` / `{ "11": {} }` (the latter safely yields unknown in `colourBefore`). Out-of-range numbers only arise from hand-edited JSON. |
| Attack 12: middle drop (`--drop 2`) with distinct template colours and chain on Song 2 | Executed scratch script dropping song 2 from 3-song set with cue 11 -> 12 chain | **Held**. Song 2 (`Trust In God`, no picture) moved into cue 11/12 and restored `T11` on cue 11, `T12` on cue 12, and `T22` on cue 22. |
| Cleared: zero-song set reaching `labels[0]` | Code read of `src/set-builder/built-set.ts:31` | **Cleared**. `readBuiltSet` returns a problem when `songs.length === 0`. |
| Cleared: chain cue `null` while song cue non-null in `songLines` | Code read of `src/set-builder/lights.ts:314-315, 440` | **Cleared**. All real writers populate identical `colourChannels` across song and chain cues; `colourBefore(owned, templateColours[cue] !== null)` cannot produce a `null` chain entry beside a non-null song cue without a hand-edited recipe. |
| Cleared: `findSongCues` `unlabelled` contract with callers | `git grep` of callers + code read of `src/set-builder/song-cues.ts:68-73, 104, 171` | **Cleared**. Only `lights.ts` and `test/song-cues.test.ts` call `findSongCues`; `unlabelled` matches `byTemplate` via `nameKey` and copy cues set `unlabelled: false`. |
| Cleared: `edit --cues` and `edit --key` recipe preservation | Code read of `src/set-builder/edit-set.ts:127, 170, 202, 210` | **Cleared**. `--cues` does not rewrite `set-recipe.json`; `--key` preserves `recipe.lights` across rebuild and updates `templateColours` on success. |
| Cleared: docs, CLI usage, and skill trace alignment | Read diffs of `README.md`, `docs/install.md`, `src/set-builder/main.ts`, `.claude/skills/build-set/SKILL.md`, `.claude/skills/build-set/traces.md` | **Cleared**. Output phrase `colour kept, the template's is not known` matches `lights.ts:440` across all docs and traces, and all 133 skill tests pass. |

**Overall:** The core edit/re-run flow for standard titled sets holds across swaps, adds, middle/first drops, copy cues, chains, channel-config changes, and Eos failure/recovery paths. Four execution-proven breaks landed: two MEDIUM merge blockers that violate acceptance criterion 1 by printing `template colour` while writing a dropped song's colour into the cue (an untitled Song 1 locator triggering `fresh = true`, and a legacy pre-#402 drop whose intermediate #402 run writes all-`null` `templateColours`), plus two LOW follow-ups (`--drop` leaving dropped-song colours on non-restore reset cues and their chains, and `--lights` reusing `templateColours` across a different `--show-folder`).

## Confirmed Issues

### 1. Untitled Song 1 locator (`1 - Count Off`) triggers `fresh = true` on later runs, discarding `templateColours` and giving a swapped-in song the dropped song's colour — MEDIUM
- **Location:** `src/set-builder/lights.ts:304`
- **Attribution:** Introduced by this branch (`c2c67ac4`, "setlist-controller#402 Give a song with no picture the template's light colour after an edit, not the colour its cue held"). `git log --oneline --reverse -S'const fresh = labels[0]?.unlabelled === true' 172f133a..HEAD` names `c2c67ac4` alone.
- **Real-world trigger:** In Ableton Live, a song whose first locator omits `(<Title>)` (for example `1 - Count Off`) is a documented format that `parseSet` + `songTitle` (`src/shared/snapshot.ts:40`, `src/set-builder/built-set.ts:10`) reads as `"Song 1"`, and `build-set edit` preserves Song 1's Live locator edits verbatim when editing later songs. After `--lights` colours Song 2's cue (`1/11`) with Song 2's picture colour, running `build-set edit --swap 2 <no-picture song>` (or re-running `--lights`) leaves cue `1/1` labelled `"Song 1"`. Because `lights.ts:304` checks only `labels[0]?.unlabelled === true`, it treats the already-coloured show as fresh, wipes `recorded`, reads cue `1/11`'s dropped-song colour as the template's, records it back, and prints `template colour`.
**Evidence** — `src/set-builder/lights.ts:304-316`:
```ts
  const fresh = labels[0]?.unlabelled === true;
  const readAtStart = (cue: string) => Object.fromEntries([...atStart.get(cue)!].map(([channel, { colour }]) => [channel, colour]));
  const colourBefore = (cue: string, untouched: boolean) => {
    if (fresh) return readAtStart(cue);
    const kept = recorded?.[cue];
    if (kept !== undefined) return kept !== null && colourChannels.every((channel) => kept[channel] !== undefined) ? kept : null;
    return recorded !== undefined && untouched ? readAtStart(cue) : null;
  };
  const templateColours: TemplateColours = fresh ? {} : { ...recorded };
```
**Failure mode** — Set `['grace', 'yes and', 'trust']` with Song 1's locator edited in Live to `1 - Count Off` -> Run 1 (`--lights`) colours cue `1/11` to `[100, 28, 20]` (hue 6) and records template colours `FRONT`/`BACK` in `set-recipe.json` -> Run 2 (`edit --swap 2 goodness`, where `Goodness of God` has no picture) sees `labels[0].unlabelled === true` (`"Song 1"` matches `songCueLabel`), sets `fresh = true`, overwrites `templateColours` with `{ '11': [100, 28, 20], ... }`, records `[100, 28, 20]` into cue `1/11`, and prints `2. Goodness of God  cue 1/11  template colour  no presentation or playlist item of its name in the playlist "November 15, 2026"`. Proved by `review-2-untitled-song-1-fresh.mjs`.
**Recommended fix** — Import `SONG_NUMBER` from `./lights-config.ts` in `src/set-builder/lights.ts` and require every non-copy song cue to be unlabelled, `reset` to be empty, and (when `recorded` is already present) at least one unlabelled song whose title differs from its song cue label before classifying the show as fresh:
```diff
-import { readLightsConfig, type LightsConfig } from './lights-config.ts';
+import { readLightsConfig, SONG_NUMBER, type LightsConfig } from './lights-config.ts';
```
```diff
-  const fresh = labels[0]?.unlabelled === true;
+  const labelOf = (position: number) => songCueLabel.replaceAll(SONG_NUMBER, String(position));
+  const fresh =
+    labels.length > 0 &&
+    reset.length === 0 &&
+    labels.every(({ unlabelled, copyOf }) => copyOf !== undefined || unlabelled) &&
+    (recorded === undefined || labels.some(({ song, unlabelled }) => unlabelled && !namesMatch(song.title, labelOf(song.position))));
```
**Remediation brief**
- **Design intent:** `fresh` detects when the show open in Eos is a brand-new weekly show copied from the template (either on the first run or after the operator replaces the weekly show with a newer copy from an updated template), so its cues still hold the template's colours and any older `recorded` map should be replaced. A cue whose song's title is itself `"Song 1"` keeps the label `"Song 1"` even after a run has coloured the show, so `labels[0]?.unlabelled === true` alone cannot prove the show is unlabelled. Requiring all non-copy song cues to be unlabelled, `reset.length === 0` (so dropping Song 2 when Song 1 is untitled cannot look fresh), and at least one cue whose title differs from `"Song N"` when `recorded` exists closes that gap. One residual edge case remains: a set where every song is untitled (`Song 1`, `Song 2`, ...) and a brand-new template copy is later opened after an earlier run recorded `recorded` stays `fresh = false` and reuses `recorded` rather than wiping it, because cue labels alone cannot distinguish the two shows.
- **Full surface:** `src/set-builder/lights.ts:13` (import `SONG_NUMBER`) and `src/set-builder/lights.ts:304` (`fresh` calculation; `namesMatch` is already imported at `src/set-builder/lights.ts:8`). No other file computes `fresh`.
- **Must preserve:** Reopening a newly copied weekly show made from an updated template after an earlier run (pinned by `test/set-builder-edit-lights.test.ts`, "gives a swapped-in song with no picture the colour of the template, on a later run too, and not the colour of the song it replaced") must still compute `fresh = true` and read the new template's colours. A first run on a fresh 4-song set (where Song 4 is a `copyOf` with `unlabelled: false`) must still compute `fresh = true`. Existing suites: `test/set-builder-edit-lights.test.ts`, `test/set-builder-lights-first-run.test.ts`, `test/set-builder-lights-pictures.test.ts`, `test/set-builder-lights-chain.test.ts`, `test/song-cues.test.ts`.
- **Do not touch:** `src/set-builder/song-cues.ts:104` (`unlabelled` computation) and `src/set-builder/built-set.ts` (untitled `"Song N"` fallback), both cleared under Reviewed and Dismissed.
- **Proof:** From repo root:
```sh
node docs/reviews/setlist-controller-402/repro/review-2-untitled-song-1-fresh.mjs
```
Fails now (exit 1: cue 11 holds `[100, 28, 20]` instead of `FRONT`/`BACK` while printing `template colour`), and must exit 0 after the fix alongside `pnpm exec vitest run test/set-builder-edit-lights.test.ts test/song-cues.test.ts`.

### 2. Intermediate `#402` run on a legacy recipe writes all-`null` `templateColours`, causing a later `--add` to treat a pre-#402 dropped cue as untouched and claim `template colour` — MEDIUM
- **Location:** `src/set-builder/lights.ts:306-310`
- **Attribution:** Introduced by this branch (`c2c67ac4`, "setlist-controller#402 Give a song with no picture the template's light colour after an edit, not the colour its cue held"). `git log --oneline --reverse -S'templateColours' 172f133a..HEAD` names `c2c67ac4` (and `a401c0b1` review doc).
- **Real-world trigger:** A weekly show lit and edited with `edit --drop 3` on `main` before #402 ships leaves cue `1/22` labelled `"Song 3"` while holding dropped Song 3's colour, and `set-recipe.json` with `lights.labelled` but no `templateColours` (the legacy format #402 explicitly handles). After upgrading to #402, any run on that 2-song set (`--lights`, `edit --swap`, or `edit --key`) runs with `recorded === undefined` and persists `templateColours: { "1": null, "11": null }` to `set-recipe.json`. On a subsequent `edit --add <no-picture song>`, `recorded` is no longer `undefined`, so `recorded !== undefined && untouched` evaluates `true` for cue `1/22` (`unlabelled: true`), reading the dropped song's colour as the template's and printing `template colour`.
**Evidence** — `src/set-builder/lights.ts:306-318`:
```ts
  const colourBefore = (cue: string, untouched: boolean) => {
    if (fresh) return readAtStart(cue);
    const kept = recorded?.[cue];
    if (kept !== undefined) return kept !== null && colourChannels.every((channel) => kept[channel] !== undefined) ? kept : null;
    return recorded !== undefined && untouched ? readAtStart(cue) : null;
  };
  const templateColours: TemplateColours = fresh ? {} : { ...recorded };
  for (const { cue, chain, unlabelled, copyOf } of labels) {
    templateColours[cue] = copyOf === undefined ? colourBefore(cue, unlabelled) : templateColours[copyOf.cue]!;
    for (const owned of chain) templateColours[owned] = colourBefore(owned, templateColours[cue] !== null);
  }
  for (const { cue } of reset) templateColours[cue] ??= null;
```
**Failure mode** — Legacy 2-song show where cue `1/22` was dropped before #402 (relabelled `"Song 3"`, holding `[100, 28, 20]`, no `templateColours` in recipe) -> Run `--lights` on #402 -> `recipe.lights.templateColours` becomes `{"1":null,"11":null}` -> Run `edit --add goodness` (no picture) -> cue `1/22` keeps `[100, 28, 20]`, `recipe.lights.templateColours["22"]` records `[100, 28, 20]`, and stdout prints `3. Goodness of God  cue 1/22  template colour  no presentation or playlist item of its name in the playlist "November 15, 2026"` instead of `colour kept, the template's is not known`. Proved by `review-2-legacy-null-template-colours.mjs`.
**Recommended fix** — Treat `recorded` as having come from a fresh-show baseline only when it contains at least one non-`null` cue entry:
```diff
+  const hasRecorded = recorded !== undefined && Object.values(recorded).some((entry) => entry !== null);
   const colourBefore = (cue: string, untouched: boolean) => {
     if (fresh) return readAtStart(cue);
     const kept = recorded?.[cue];
     if (kept !== undefined) return kept !== null && colourChannels.every((channel) => kept[channel] !== undefined) ? kept : null;
-    return recorded !== undefined && untouched ? readAtStart(cue) : null;
+    return hasRecorded && untouched ? readAtStart(cue) : null;
   };
```
**Remediation brief**
- **Design intent:** When a show was first lit by a run that recorded `templateColours`, any cue later reset by `--drop` has an entry in `recorded`, so an `"Song N"` cue absent from `recorded` really is untouched since the template. When a show was never seen fresh under #402 (such as a pre-#402 legacy recipe), the first #402 run writes `{ cue: null }` entries for the cues it touches, which previously flipped `recorded !== undefined` from `false` to `true` on the very next run. Requiring at least one non-`null` entry in `recorded` ensures an all-`null` legacy map stays untrusted for absent `"Song N"` cues, reporting `colour kept, the template's is not known` instead of claiming `template colour`. Note that if a legacy 2-song show had an actually untouched `"Song 3"`, an intermediate run followed by `--add` will also report `colour kept, the template's is not known`, matching what a direct `--add` on that legacy recipe already reports because the tool cannot tell untouched from pre-#402 dropped without a fresh-show baseline.
- **Full surface:** `src/set-builder/lights.ts:306-310` only. No other site decides whether an unlabelled cue absent from `recorded` can be read from `atStart`.
- **Must preserve:** Adding a 3rd song (with or without a chain) after a fresh 2-song run on #402 (where `recorded` has non-`null` entries for cues `1` and `11`) must still read the untouched cue `22` (and its chain) as `template colour` (Attack 6 above). The legacy recipe test in `test/set-builder-edit-lights.test.ts` ("says the template's colour is not known, and keeps the cue's colour, when no run recorded it") must remain green.
- **Do not touch:** `src/set-builder/lights.ts:318` (`for (const { cue } of reset) templateColours[cue] ??= null`), which still pins cues reset on a show that had known colours or partially known colours.
- **Proof:** From repo root:
```sh
node docs/reviews/setlist-controller-402/repro/review-2-legacy-null-template-colours.mjs
```
Fails now (exit 1: stdout prints `3. Goodness of God  cue 1/22  template colour` while cue 22 holds `[100, 28, 20]`), and must exit 0 after the fix alongside `pnpm exec vitest run test/set-builder-edit-lights.test.ts`.

### 3. `edit --drop` leaves dropped-song colours on reset cues not in `restore` and on chain cues of dropped songs — LOW
- **Location:** `src/set-builder/lights.ts:318, 417-423` and `src/set-builder/song-cues.ts:76-89`
- **Attribution:** Pre-existing, exposed / partially fixed by this branch. `git show 172f133a:src/set-builder/lights.ts | grep -n -C3 'for (const cue of restore)'` confirms `$BASE` only recorded `labels` and `restore` cues, never `reset` cues; `c2c67ac4` updated `held(cue)` for `restore` cues and added a test asserting `await edit('--drop', '3'); expect(colours('22')).toEqual(template)`, which holds only when cue `22` happens to be in `restore` and has no chain.
- **Real-world trigger:** On any template show that places a non-song cue between Song 2 and Song 3 (for example a `Prayer` cue at `1/15`), or gives Song 3 a follow/hang chain (for example cue `1/22` following into cue `1/23` `Build 3`), running `edit --drop 3` resets cue `1/22`'s label back to `"Song 3"` while leaving Song 3's dropped picture colour on cue `1/22` (when cue `1/15` is between Song 2 and Song 3) and on cue `1/23` (even in `CHURCH_SHOW` without cue `1/15`). Rated LOW because no active song in the set plays the unused cue after `--drop`, and a subsequent `edit --add` restores both cues from `recipe.lights.templateColours`; stale colour is only seen if the operator manually fires or steps through the unused `"Song 3"` / `"Build 3"` cues in Eos.
**Evidence** — `src/set-builder/lights.ts:416-423`:
```ts
  const held = (cue: string) => (channel: number) => templateColours[cue]?.[channel] ?? atStart.get(cue)!.get(channel)!.colour;
  const recordings: { cue: string; colourOf: (channel: number) => EosColour }[] = labels.flatMap(({ cue, chain }, at) => {
    const found = colours[at]!;
    return [cue, ...chain].map((owned) => ({ cue: owned, colourOf: 'colour' in found ? () => found.colour : held(owned) }));
  });
  for (const cue of restore) recordings.push({ cue, colourOf: held(cue) });
```
**Failure mode** — 3-song set on show `[0.5 Walk-in, 1 Song 1, 11 Song 2, 15 Prayer, 22 Song 3 (follow -> 23), 23 Build 3, 35 Closing]` -> Run 1 (`--lights`) colours cues `1/22` and `1/23` to `[100, 28, 20]` -> Run 2 (`edit --drop 3`) resets cue `1/22` to label `"Song 3"` and saves the show, but `restore` is `['15']`, so neither cue `1/22` nor cue `1/23` is recorded; both keep `[100, 28, 20]` in Eos. Proved by `review-2-drop-non-restore-and-chain.mjs`.
**Recommended fix** — Return each reset cue's chain cues from `findSongCues` (using the same bounded walk `song-cues.ts:138-151` already uses for unused cues) and, in `lights.ts`, record known `templateColours` back onto every reset cue and its chain that is not already in `restore`:
```diff
--- a/src/set-builder/song-cues.ts
+++ b/src/set-builder/song-cues.ts
-export type SongCues = { songCues: SongCue[]; restore: string[]; reset: { cue: string; label: string }[] } | { problem: string };
+export type SongCues = { songCues: SongCue[]; restore: string[]; reset: { cue: string; label: string; chain: string[] }[] } | { problem: string };
@@
-  const reset: { cue: string; label: string }[] = [];
+  const resetPlaces: { at: number; cue: string; label: string }[] = [];
@@
-        reset.push({ cue: cues[at]!.number, label: labelAt(index + 1) });
+        resetPlaces.push({ at, cue: cues[at]!.number, label: labelAt(index + 1) });
@@
+  const resetChain = new Map<number, string[]>();
   for (const [start, position] of unused) {
     const { number, label } = cues[start]!;
     const walked = new Set([start]);
+    const chain: string[] = [];
     let next = runsOnInto(cues, start);
     while (next !== undefined && next >= 0 && next < cues.length && !walked.has(next) && !unused.has(next)) {
       const held = owner.get(next);
       const reached = cues[next]!.number;
       if (held?.cue === reached) break;
       if (held !== undefined) {
         return { problem: `the chain of ${named({ song: { position, title: label }, cue: number })} runs on into cue ${cueList}/${reached}, ${inChainOf(held)}` };
       }
       walked.add(next);
+      chain.push(reached);
       next = runsOnInto(cues, next);
     }
+    resetChain.set(start, chain);
   }
+  const reset = resetPlaces.map(({ at, cue, label }) => ({ cue, label, chain: resetChain.get(at) ?? [] }));
```
```diff
--- a/src/set-builder/lights.ts
+++ b/src/set-builder/lights.ts
-  for (const { cue } of reset) templateColours[cue] ??= null;
+  for (const { cue, chain } of reset) {
+    for (const dropped of [cue, ...chain]) templateColours[dropped] ??= null;
+  }
@@
-  for (const cue of restore) recordings.push({ cue, colourOf: held(cue) });
+  const restored = new Set<string>();
+  for (const cue of restore) {
+    restored.add(cue);
+    recordings.push({ cue, colourOf: held(cue) });
+  }
+  for (const { cue, chain } of reset) {
+    for (const dropped of [cue, ...chain]) {
+      if (restored.has(dropped)) continue;
+      const kept = templateColours[dropped];
+      if (kept !== null && kept !== undefined && colourChannels.every((channel) => kept[channel] !== undefined)) {
+        restored.add(dropped);
+        recordings.push({ cue: dropped, colourOf: (channel) => kept[channel]! });
+      }
+    }
+  }
```
**Remediation brief**
- **Design intent:** Dropping a song resets its cue label back to `"Song N"` so the show returns to the state of a shorter set, and any template colours already recorded for that cue and its chain should be written back into Eos on the same drop run, not only when the dropped cue happens to be a `restore` cue. Guarding non-restore reset writes on `kept !== null && kept !== undefined && colourChannels.every(...)` avoids needing `atStart` reads for reset cues and avoids writing anything when template colours are unknown or incomplete (such as on a legacy recipe or after adding new colour channels). Deduplicating with `restored` prevents recording a reset cue twice when it is already in `restore`.
- **Full surface:** `src/set-builder/song-cues.ts:53, 76-89, 138-152` and `src/set-builder/lights.ts:318, 423`. Check `test/song-cues.test.ts` (all current assertions expect `reset: []` and remain unchanged).
- **Must preserve:** `restore` cues continue to record in list order via `held(cue)` (preserving tracking protection after owned cues even when `templateColours[cue]` is absent, such as non-song cues like `35 Closing` or `15 Prayer`). Unused-cue chain collision checks in `song-cues.ts:138-151` and `test/song-cues.test.ts` (all 8 tests) must remain unchanged. `test/set-builder-edit-lights.test.ts` and `test/set-builder-lights-chain.test.ts` must stay green.
- **Do not touch:** `lights.ts:285` (`atStart` read loop) does not need to read reset cues that are not in `restore`, because reset restoration uses `templateColours` only when known.
- **Proof:** From repo root:
```sh
node docs/reviews/setlist-controller-402/repro/review-2-drop-non-restore-and-chain.mjs
```
Fails now (exit 1: cues 22 and 23 hold `[100, 28, 20]` instead of `FRONT`/`BACK`), and must exit 0 after the fix alongside `pnpm exec vitest run test/song-cues.test.ts test/set-builder-edit-lights.test.ts test/set-builder-lights-chain.test.ts`.

### 4. `pnpm build-set --lights` reuses `recipe.lights.templateColours` when `--show-folder` points to a different show folder — LOW
- **Location:** `src/set-builder/main.ts:516`
- **Attribution:** Introduced by this branch (`c2c67ac4`, "setlist-controller#402 Give a song with no picture the template's light colour after an edit, not the colour its cue held").
- **Real-world trigger:** The operator runs `pnpm build-set --lights --date <date> --show-folder <folderA>` on one show folder (recording `folderA`'s template colours in `set-recipe.json`) and later runs `pnpm build-set --lights --date <date> --show-folder <folderB>` against a second show folder whose weekly show file is already labelled and came from a template with different colours. Because `main.ts:516` passes `recorded.recipe.lights?.templateColours` unconditionally, `lightsStep` overwrites the second show's no-picture cue with `folderA`'s template colours and prints `template colour`. Rated LOW because switching `--show-folder` on the same date onto an already-labelled show with a different template colour is a narrow path, and a fresh weekly show in `folderB` still resets via `fresh = true`.
**Evidence** — `src/set-builder/main.ts:505-519`:
```ts
  const recorded = await readRecipe(setFolder(outRoot, date));
  const run = await lightsStep({
    date,
    outputRoot: outRoot,
    showFolder: showDir,
    connectionsConfig: connConfig,
    limits: eosLimits(),
    proPresenterTimeoutMs: proPresenterTimeout(),
    proPresenterAgainMs: proPresenterAgain(),
    playlist: values.playlist,
    previousTitles: recorded.ok ? recorded.recipe.lights?.labelled : undefined,
    templateColours: recorded.ok ? recorded.recipe.lights?.templateColours : undefined,
    lightsPicks: join(appSupport, LIGHTS_PICKS_FILE),
    lightsConfigPath,
  });
```
**Failure mode** — Run `--lights --show-folder <folderA>` (template colour `FRONT`/`BACK`) -> Run `--lights --show-folder <folderB>` on an already-labelled show whose template colour is `[12, 34, 56]` -> Song 3 (`Trust In God`, no picture) prints `3. Trust In God  cue 1/22  template colour` and overwrites cue `1/22` with `FRONT`/`BACK` instead of keeping `[12, 34, 56]` and reporting `colour kept, the template's is not known`. Proved by `review-2-show-folder-template-colours.mjs`.
**Recommended fix** — Gate `templateColours` in `main.ts` on the recorded `showFolder` matching `showDir` (resolved, since `showDir` is resolved by `showFolder()`):
```diff
--- a/src/set-builder/main.ts
+++ b/src/set-builder/main.ts
-    templateColours: recorded.ok ? recorded.recipe.lights?.templateColours : undefined,
+    templateColours: recorded.ok && recorded.recipe.lights !== undefined && resolve(recorded.recipe.lights.showFolder) === showDir ? recorded.recipe.lights.templateColours : undefined,
```
**Remediation brief**
- **Design intent:** `recipe.lights.templateColours` belongs to the weekly show file in `recipe.lights.showFolder`. When `pnpm build-set --lights` is explicitly pointed at a different `--show-folder`, those recorded colours come from another folder's template and must not be applied to an already-labelled show in the new folder. Do not gate on `connectionsConfig`, because switching between `--dev` and Production against the same weekly show folder still targets the same template.
- **Full surface:** `src/set-builder/main.ts:516` only (`resolve` is already imported at `src/set-builder/main.ts:4`). `src/set-builder/edit-set.ts:195, 202` always reuses `recipe.lights.showFolder` itself, so it is unaffected.
- **Must preserve:** Re-running `pnpm build-set --lights` with the same `--show-folder` (or default `~/Documents/ETC`) must keep passing `templateColours` (pinned by `test/set-builder-edit-lights.test.ts`). `previousTitles` continues to be passed as before.
- **Do not touch:** `src/set-builder/edit-set.ts:195-204` and `src/set-builder/main.ts:515` (`previousTitles`).
- **Proof:** From repo root:
```sh
node docs/reviews/setlist-controller-402/repro/review-2-show-folder-template-colours.mjs
```
Fails now (exit 1: prints `template colour` and writes `FRONT`/`BACK` into show folder 2's cue 22), and must exit 0 after the fix alongside `pnpm exec vitest run test/set-builder-edit-lights.test.ts`.

## Reviewed and Dismissed
- held: extending `colourChannels` from `[1, 2, 3]` to `[1, 2, 3, 16, 17, 18]` between Run 1 and Run 2 (`edit --swap 2 goodness`, `--drop 3`, `--add goodness`) reported `colour kept, the template's is not known` and nulled `templateColours['22']` rather than mixing partial channels.
- held: distinct template colours on a song cue (`1/11`) vs its chain cue (`1/12`), and adding a 3rd song (`1/22`) with a chain (`1/23`) after a 2-song fresh run, restored each cue's own template colour (`T11`, `T12`, `T22`, `T23`) and printed `template colour`.
- held: `eos.save()` timing out on Run 1 (`unsaved`) followed by a hand save in ETCnomad left `recipe.lights` unset, and Run 2 honestly printed `colour kept, the template's is not known` for a no-picture song instead of claiming `template colour`.
- held: `edit --swap 2 goodness` failing with Eos refusing connections preserved `recipe.lights.labelled` and `templateColours`, so a follow-up `pnpm build-set --lights` restored cue `1/11`'s template colour.
- held: 4-song copy cue lifecycle (fresh 4-song run, `--swap 4 goodness`, `--drop 4`, `--add trust`) restored cue `1/22`'s template colour onto copied cue `1/23` on every step.
- held: `--add goodness --at 1` and `--drop 1` with distinct template colours per cue (`T1`, `T11`, `T22`) restored each cue's own template colour rather than shifting colours across cues.
- held: `parseRecipe` / `isTemplateColours` rejected `null`, `[]`, 2-tuples, 4-tuples, and non-numeric channel entries; empty channel objects safely resolve to `null` in `colourBefore`, and out-of-range numbers have no in-repo writer (manufactured input).
- held: middle drop (`edit --drop 2`) moving a no-picture Song 3 into Song 2's cue (`1/11`) and chain (`1/12`) restored `T11`, `T12`, and `T22` accurately.
- cleared: `src/set-builder/built-set.ts:31`, `readBuiltSet` returns a problem when `songs.length === 0`, so `labels[0]` is never reached on an empty set.
- cleared: `src/set-builder/lights.ts:314-315, 440`, `templateColours[cue]` cannot be non-null while a chain cue `templateColours[owned]` is `null` on any real writer path, because `colourBefore` applies one `colourChannels` list to both and chain cues start untouched whenever `templateColours[cue] !== null`.
- cleared: `src/set-builder/song-cues.ts:68-73, 104, 171`, `findSongCues` has only `lights.ts` and `test/song-cues.test.ts` as callers, `unlabelled` mirrors `byTemplate` via `nameKey`, and copy cues explicitly set `unlabelled: false`.
- cleared: `src/set-builder/edit-set.ts:127, 170, 202, 210`, `edit --cues` leaves `set-recipe.json` untouched and `edit --key` carries `recipe.lights` through rebuild and updates `templateColours` on success.
- cleared: `README.md`, `docs/install.md`, `src/set-builder/main.ts`, `.claude/skills/build-set/SKILL.md`, and `.claude/skills/build-set/traces.md`, the `colour kept, the template's is not known` wording matches `src/set-builder/lights.ts:440` and all 133 skill tests pass.

## Verdict
**Not ready to merge**: 2 MEDIUM merge blockers (Findings 1 and 2) and 2 LOW follow-ups (Findings 3 and 4). Fix Findings 1 and 2 before merge; Findings 3 and 4 can ship as follow-ups (or alongside the blockers).

## Remediation: 2026-12-27

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `ed563608` | red then green: `pnpm exec vitest run test/set-builder-edit-lights.test.ts -t "song 1 has no title"`, and `repro/review-2-untitled-song-1-fresh.mjs` | 2 lines, on what makes a show read as new | fixed |
| 2 (MEDIUM) | `3149da6c` | red then green: `pnpm exec vitest run test/set-builder-edit-lights.test.ts -t "dropped before the colours"`, and `repro/review-2-legacy-null-template-colours.mjs` | 1 line, on why an unknown show trusts no cue | fixed |
| 3 (LOW) | not fixed | | | deferred |
| 4 (LOW) | not fixed | | | deferred |

## Approach decisions

- Whether a show is new is read from its cue labels alone. Eos gives no other mark that survives a save under a new name.
- A cue with no recorded colour is trusted only when the recipe knows the colour of at least one other cue of the show.
