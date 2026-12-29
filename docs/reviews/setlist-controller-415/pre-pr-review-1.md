# Pre-PR review: setlist-controller#415 Cut the browser specs that repeat a faster test

**Branch:** `setlist-controller-415-browser-specs` vs `origin/main` (merge-base `fae452e13f2820d3b5484c86f72529d53fc9ea75`, Merge pull request #435 from nick-vogel/setlist-controller-414-shared-test-setup)
**Reviewed at:** HEAD `6b4623566bc42f5e79f59211ad25f0d2eb37098a` (setlist-controller#415 Cut the browser cases that repeat a faster test), 0 uncommitted files, 0 untracked files, 37 files total (32 modified, 5 deleted), +505 / -1790
**Reviewed against:** `nick-vogel/setlist-controller#415` (including Nick's comment on `e2e/chart.spec.ts` advancing `SET_MANIFEST_CHECK_MS`), parent `nick-vogel/setlist-controller#401`, `README.md`, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, and global rules (`tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `leave-the-code-better`, `nearest-in-repo-precedent`, `test-every-fallback-path`, `comments-must-be-load-bearing`). Fresh review (`--fresh`), no prior review doc or separate plan.
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope, git hygiene, and README check | Checked local refs, merge-base `fae452e1`, all 5 commits, `git status --porcelain`, `git diff --check fae452e1`, and `README.md` history (`9202357c`, setlist-controller#406 cut the README lines the install doc and the specs already hold) | Clean tree, 37 test/spec files (+505 / -1790), zero production files touched. `README.md:201` already holds the concise browser-suite summary from `#406` and accurately reflects what the remaining specs cover. |
| Default unit and integration suite | `pnpm test` | 155 files passed, 3,741 passed, 6 skipped (3,747 total) |
| Scripts suite | `pnpm test:scripts` | 2 files passed, 88 passed |
| Contract suite | `pnpm test:contract` | 7 files passed, 29 passed |
| Skill suite | `pnpm test:skill` | 3 files passed, 326 passed |
| Full Playwright browser suite | `pnpm test:e2e` (WebKit iPad + Chromium Android) | 29 files, 277 passed, 1 skipped (278 total; Chromium-only touch-hold test skips on WebKit by design), 4.2 min |
| Static, build, config, and private checks | `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` | All passed (exit 0) |
| Button-press preservation audit | Diffed all `.click()`, `.tap()`, `.hover()`, `.dispatchEvent()`, `.press()`, and `.selectOption()` calls in `e2e/` at `fae452e1` vs HEAD | Every button pressed in a removed browser spec or case is still pressed in a staying browser spec (`Camera`, `Pro`, `Go`, `Back`, `Clear slide`, `Next slide`, `Click` on Setlist and Timeline, song-heading `Count in`, top `Play from start`, `Play` on leader and producer, `Fade out` / `Fade in`, `Clear messages`, `Safe Mode` on leader Timeline and producer, `Restore`, `Arm`, `Previous`, `Next`, `Setlist`). |
| Coverage and red-to-green audit (Phase 4.5) | In-memory Vite transform probes (`vitest run --config` in a `mktemp -d` folder) injecting faults into `web/src/NowPlaying.tsx`, `web/src/Setup.tsx`, `web/src/ChartView.tsx`, `web/src/stage-status.ts`, and `src/server/hub.ts`, plus `git grep` coverage audit of all 41 cut browser cases and 5 deleted specs | All 5 new/modified Vitest tests failed with real `AssertionError`s against their injected faults; zero removal tests or tautologies in Vitest. All 41 cut browser cases have staying coverage in Vitest or staying E2E specs, except two `toHaveCSS` assertions weakened to `toHaveClass` in `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts` (Finding 1). Base-checkout `git worktree add` oracle was not run (excluded under non-Claude review rules). |

**Overall:** Not ready to open a PR yet due to one MEDIUM test-quality finding. The 5 deleted browser specs, 41 cut browser cases, 5 Vitest coverage backfills, shared `e2e/rig.ts` clean-up fixture, and `SET_MANIFEST_CHECK_MS` clock advance in `e2e/chart.spec.ts` all pass every Vitest and Playwright check and preserve every button press in a real browser. However, commit `6b462356` replaced computed-style checks (`toHaveCSS`) with DOM class checks (`toHaveClass`) in two staying browser tests (`e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts`), violating `tests-can-go-red` ("Markup instead of effect") and leaving no test that fails if those two CSS rules stop applying. Fix Finding 1 before opening the PR; Finding 2 (LOW) can be cleaned up alongside it or deferred.

## Approach decisions

- Use the automatic `cleanUp` fixture exported by `test` in `e2e/rig.ts` (closing `browser.contexts()`, then `opened` in reverse order, then `removeManifestFiles`) instead of per-file `afterEach` blocks and manual context `finally` wrappers (mirrors `78ab4f0a`).
- Use `switchToTimeline`, `openTab`, `scrollLeft`, `underStrip`, `newFolder`, `writeConnections`, `MIXED_SET`, and `MIXED_MANIFEST` from `e2e/rig.ts` and `writeManifestFile` from `test/harness.ts` instead of per-spec copies (mirrors `78ab4f0a`).
- Assert computed browser styles (`toHaveCSS` / `getComputedStyle`) rather than DOM class names in Playwright tests when verifying visual CSS rules, matching `e2e/atem.spec.ts:63-69`, `e2e/stage-status.spec.ts:100-118`, and `e2e/timeline.spec.ts:95-325` (`tests-can-go-red`, `nearest-in-repo-precedent`).

## Confirmed Issues

### 1. Offline row and pending-skip button browser tests weakened from computed CSS to class-name checks — MEDIUM

- **Location:** `e2e/producer.spec.ts:5,23,26`, `e2e/timeline-edit.spec.ts:100-111`
- **Attribution:** Introduced by `6b4623566bc42f5e79f59211ad25f0d2eb37098a` (setlist-controller#415 Cut the browser cases that repeat a faster test). At `fae452e1` (`git show fae452e1:e2e/producer.spec.ts` lines 46 and 49; `git show fae452e1:e2e/timeline-edit.spec.ts` lines 121, 126, and 131), both tests asserted computed styles via `toHaveCSS('border-top-color', 'rgb(229, 72, 77)')` and `toHaveCSS('opacity', '1')` / `toHaveCSS('opacity', '0.45')`.
- **Real-world trigger:** A stylesheet edit or selector cascade change in `web/src/styles.css` breaks `.connection.offline` (`styles.css:1478`) or `.timeline-section.unavailable` (`styles.css:2010`), causing an offline target row on the producer page not to turn red or a pending-skip section button on the leader Timeline not to dim while waiting for Live's read, and no test in either Vitest or Playwright fails. Rated MEDIUM under `tautology-audit.md` and `tests-can-go-red` ("Markup instead of effect").

**Evidence**

`e2e/producer.spec.ts:23-26`:
```ts
  await expect(row).not.toHaveClass(/\boffline\b/);
  target.goOffline();
  await expect(row).toContainText('Offline');
  await expect(row).toHaveClass(/\boffline\b/);
```

`e2e/timeline-edit.spec.ts:100-111`:
```ts
  await expect(skip('Bridge')).toBeEnabled();

  rig.live.holdReplies();
  await skip('Verse').click();
  await expect(skip('Bridge')).toBeDisabled();
  await expect(skip('Bridge')).toHaveClass(/\bunavailable\b/);

  rig.live.releaseReplies();
  await expect(block(page, 1, 1)).toHaveClass(/skipped/);
  await expect(skip('Bridge')).toBeEnabled();
  await skip('Bridge').click();
```

**Failure mode**

Replacing `toHaveCSS` with `toHaveClass` in a real browser test asserts markup instead of rendered effect (`tests-can-go-red`). `git grep` across `test/` and `e2e/` confirms no other test checks `.connection.offline`'s red border (`web/src/styles.css:1478-1482`; `e2e/atem.spec.ts:63-69` checks `.connection.problem`, not `.connection.offline`) or `.timeline-section.unavailable`'s `0.45` opacity (`web/src/styles.css:2010-2013`). Both Playwright tests still run in full, so swapping `toHaveCSS` for `toHaveClass` saves no browser time while dropping the only check that those stylesheet rules actually apply in WebKit and Chromium, and dropping the before/after `opacity: 1` check in `e2e/timeline-edit.spec.ts` also stops checking that the dimmed state clears once `releaseReplies()` finishes.

**Recommended fix**

Restore the computed-style assertions in `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts`:

```diff
--- a/e2e/producer.spec.ts
+++ b/e2e/producer.spec.ts
@@ -2,7 +2,7 @@ import { expect } from '@playwright/test';
 import { fakeTarget } from '../test/fake-target.ts';
 import { SET, startE2eRig, test } from './rig.ts';
 
-test('the producer arms and disarms a target on its row, and an offline target is marked offline', async ({ page }) => {
+test('the producer arms and disarms a target on its row, and an offline target turns red', async ({ page }) => {
   const target = fakeTarget({ name: 'propresenter', label: 'ProPresenter' });
   const e2e = await startE2eRig({}, SET, { targets: [target] });
 
@@ -20,10 +20,10 @@ test('the producer arms and disarms a target on its row, and an offline target i
   await expect(row).toContainText('Disarmed');
   await expect(row.getByRole('button', { name: 'Disarm', exact: true })).toBeDisabled();
 
-  await expect(row).not.toHaveClass(/\boffline\b/);
+  await expect(row).not.toHaveCSS('border-top-color', 'rgb(229, 72, 77)');
   target.goOffline();
   await expect(row).toContainText('Offline');
-  await expect(row).toHaveClass(/\boffline\b/);
+  await expect(row).toHaveCSS('border-top-color', 'rgb(229, 72, 77)');
 });
 
 test("a target's own buttons show on its row, and pressing one reaches the target", async ({ page }) => {
```

```diff
--- a/e2e/timeline-edit.spec.ts
+++ b/e2e/timeline-edit.spec.ts
@@ -98,15 +98,18 @@ test("every Skip shows disabled while a skip waits for Live's read, and takes a
   await edit.click();
   const skip = (name: string) => page.getByRole('button', { name: `Skip ${name}, Build My Life` });
   await expect(skip('Bridge')).toBeEnabled();
+  await expect(skip('Bridge')).toHaveCSS('opacity', '1');
 
   rig.live.holdReplies();
   await skip('Verse').click();
   await expect(skip('Bridge')).toBeDisabled();
-  await expect(skip('Bridge')).toHaveClass(/\bunavailable\b/);
+  await expect(skip('Bridge')).toHaveCSS('opacity', '0.45');
 
   rig.live.releaseReplies();
   await expect(block(page, 1, 1)).toHaveClass(/skipped/);
   await expect(skip('Bridge')).toBeEnabled();
+  await expect(skip('Bridge')).toHaveCSS('opacity', '1');
   await skip('Bridge').click();
   await expect(block(page, 1, 3)).toHaveClass(/skipped/);
 });
```

**Remediation brief**

- **Design intent:** `.claude/rules/testing.md` rule 2 bans unit-testing stylesheet declarations via `stylesheet.value`, not checking rendered CSS in Playwright. In Playwright (Seam 3), visual rules that distinguish live stage states (`.connection.offline` red border in `web/src/styles.css:1478-1482`, `.timeline-section.unavailable` 0.45 opacity in `web/src/styles.css:2010-2013`) are verified via computed CSS (`toHaveCSS` / `getComputedStyle`), matching `e2e/atem.spec.ts:63-69`, `e2e/stage-status.spec.ts:100-118`, and `e2e/timeline.spec.ts:95-325`.
- **Full surface:** `e2e/producer.spec.ts:5,23,26` and `e2e/timeline-edit.spec.ts:100-111`. No other spec in the diff swapped `toHaveCSS` for `toHaveClass`.
- **Must preserve:** All existing functional assertions in both tests (arm/disarm state transitions and disabled buttons in `e2e/producer.spec.ts`; disabled state while `holdReplies()` is active and subsequent `Skip Bridge` working after `releaseReplies()` in `e2e/timeline-edit.spec.ts`).
- **Do not touch:** `e2e/atem.spec.ts:63-69`, `e2e/stage-status.spec.ts:100-118`, and `e2e/timeline.spec.ts:95-325`, which already assert computed styles; `e2e/power.spec.ts:31` and `e2e/messages.spec.ts:382,394`, which test `.low` / `.urgent` class transitions whose contrast and colours are covered by `test/power.test.ts:231-247`.
- **Proof:** `pnpm build && pnpm exec playwright test e2e/producer.spec.ts e2e/timeline-edit.spec.ts` (must pass in both `webkit-ipad` and `chromium-android`, and verify red-before-green by confirming temporarily breaking `.connection.offline` or `.timeline-section.unavailable` fails the restored test while passing the `toHaveClass` version).

### 2. Walked-past `switchToTimeline` and context-cleanup duplicates in files this branch edited — LOW

- **Location:** `e2e/stage-status.spec.ts:126`, `e2e/messages.spec.ts:389`, `e2e/safe-mode.spec.ts:136-181`
- **Attribution:** Introduced (partial extraction under `whole-surface-of-a-change` and `leave-the-code-better`). Commit `78ab4f0ab8cb7abb8bc56ecf9ebba97f910c8dec` (setlist-controller#415 Give every browser spec one clean-up and one copy of its helpers) extracted `switchToTimeline(page)` and automatic `browser.contexts()` teardown into `e2e/rig.ts:28-42,141-144` and edited all three files, leaving these copies behind (`git show fae452e1:e2e/stage-status.spec.ts` line 159, `git show fae452e1:e2e/messages.spec.ts` line 445, and `git show fae452e1:e2e/safe-mode.spec.ts` lines 186-234 confirm they existed at base).
- **Real-world trigger:** No production user path; test-helper consistency only. Capped at LOW because there is no user path.

**Evidence**

`e2e/stage-status.spec.ts:126`:
```ts
  await page.getByRole('group', { name: 'Leader view' }).getByRole('button', { name: 'Timeline' }).click();
  const viewport = page.locator('.timeline-viewport');
  await expect(viewport).toBeVisible();
```

`e2e/messages.spec.ts:389`:
```ts
  await page.getByRole('group', { name: 'Leader view' }).getByRole('button', { name: 'Timeline' }).click();
  await expect(page.locator('.timeline-readout-primary')).toBeVisible();
```

`e2e/safe-mode.spec.ts:134-136,178-181`:
```ts
  const leaderContext = await browser.newContext();
  const producerContext = await browser.newContext();
  try {
    ...
  } finally {
    await leaderContext.close();
    await producerContext.close();
  }
```

**Failure mode**

Changing the Leader view switcher selector or browser-context cleanup ordering in `e2e/rig.ts` misses these three sites in files the extraction commit already migrated (`whole-surface-of-a-change`, `leave-the-code-better`).

**Recommended fix**

```diff
--- a/e2e/stage-status.spec.ts
+++ b/e2e/stage-status.spec.ts
@@ -2,7 +2,7 @@ import { expect, type Locator, type Page } from '@playwright/test';
 import type { CuePoint } from '../src/fake-live/fake-live.ts';
 import { SILENT_BEFORE_LOST_MS } from '../src/server/live-bridge.ts';
 import { loaded } from '../test/harness.ts';
-import { startE2eRig, startProxiedE2eRig, test } from './rig.ts';
+import { startE2eRig, startProxiedE2eRig, switchToTimeline, test } from './rig.ts';
 
 // The stage status line on the leader's iPad and on a phone: one line pinned to the top of the leader
 // page while it scrolls, naming the song, the section, the next section and the transport, and moving
@@ -123,7 +123,7 @@ test('the status line says the server is out of reach while the page reconnects'
 test("the status line stays over the timeline's playhead as the leader page scrolls under it", async ({ page }) => {
   const e2e = await startE2eRig({ playing: true, position: 20 }, SET);
   await page.goto(e2e.leaderUrl);
-  await page.getByRole('group', { name: 'Leader view' }).getByRole('button', { name: 'Timeline' }).click();
+  await switchToTimeline(page);
   const viewport = page.locator('.timeline-viewport');
   await expect(viewport).toBeVisible();
```

```diff
--- a/e2e/messages.spec.ts
+++ b/e2e/messages.spec.ts
@@ -1,6 +1,6 @@
 import { expect, type Browser, type Page } from '@playwright/test';
 import { manualPowerSource } from '../src/server/power.ts';
-import { openTab, SET, startE2eRig, startProxiedE2eRig, test } from './rig.ts';
+import { openTab, SET, startE2eRig, startProxiedE2eRig, switchToTimeline, test } from './rig.ts';
 
 // Each device opens in a context of its own, since one context is one browser's storage, and so one
 // device (e2e/devices.spec.ts).
@@ -386,7 +386,7 @@ test('Dismiss on the battery warning frees Safe Mode and the Setlist and Timelin
   const safeMode = page.getByRole('button', { name: /Safe Mode/ });
   await safeMode.click();
   await expect(safeMode).toHaveText('Safe Mode: Off');
-  await page.getByRole('group', { name: 'Leader view' }).getByRole('button', { name: 'Timeline' }).click();
+  await switchToTimeline(page);
   await expect(page.locator('.timeline-readout-primary')).toBeVisible();
   expect(await topmostAtCentre(page, '.timeline-readout-primary')).not.toBe('power-warning');
```

In `e2e/safe-mode.spec.ts:136-181`, remove the `try {` and `} finally { await leaderContext.close(); await producerContext.close(); }` wrapper around the test body (outdenting lines 137-177 by two spaces) so `e2e/rig.ts`'s automatic `cleanUp` fixture closes both contexts before `e2e.rig`, matching `e2e/devices.spec.ts` and `e2e/messages.spec.ts`.

**Remediation brief**

- **Design intent:** `switchToTimeline(page)` in `e2e/rig.ts:141-144` clicks the Timeline button in the `Leader view` group and waits for `.timeline-view` to be visible. `e2e/rig.ts:28-42`'s automatic `cleanUp` fixture closes every open context in `browser.contexts()` before tearing down `e2e.rig`.
- **Full surface:** `e2e/stage-status.spec.ts:5,126`, `e2e/messages.spec.ts:3,389`, and `e2e/safe-mode.spec.ts:136-181`.
- **Must preserve:** Keep `const viewport = page.locator('.timeline-viewport'); await expect(viewport).toBeVisible();` in `e2e/stage-status.spec.ts:127-128` (used later in the test) and `await expect(page.locator('.timeline-readout-primary')).toBeVisible();` in `e2e/messages.spec.ts:390` (needed before `topmostAtCentre`).
- **Do not touch:** `e2e/timeline.spec.ts:28,343` (tests the `Leader view` switcher `aria-pressed` state and Timeline error fallback where `.timeline-view` must not appear) and `e2e/browser-pages.spec.ts:10-18` (closes each context inside a 100-iteration loop so 100 contexts do not stay open at once; also untouched by this branch). See Reviewed and Dismissed.
- **Proof:** `pnpm build && pnpm exec playwright test e2e/stage-status.spec.ts e2e/messages.spec.ts e2e/safe-mode.spec.ts`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`README.md` untouched by this branch** — `README.md:201` was already updated in `9202357c` (`setlist-controller#406 cut the README lines the install doc and the specs already hold`) from the old per-spec enumeration to the accurate summary ("what only a browser can prove: the layout as drawn, taps, holds and scrolls, and what a page does after a reload, a dropped connection or a sleep"), so Acceptance Criterion #2's README requirement already holds.
- **Removal of `.chart-chord` / `.chart-lyric` `boundingBox` check in `e2e/chart.spec.ts:254-263`** — `e2e/chart-numbers.spec.ts:61-69` checks a strict superset (`chord.x === words.x && chord.bottom <= words.top + 1` across all 6 chunks and all 5 font sizes) on the exact same `.chart-chunk` / `.chart-chord` / `.chart-lyric` layout classes.
- **Deletion of `e2e/timeline-edit.spec.ts` Restore Planning Center `+SKIP` test** — `e2e/timeline-edit.spec.ts:89` still clicks the `Restore` button in a real browser (`Restore Verse, Build My Life`), and `test/skip-edit.test.ts:285` covers stripping a `+SKIP` Planning Center wrote.
- **Deletion of 5 full browser specs (`charts-check`, `click`, `eos`, `fade-out`, `play`) and 35 other cut cases across `e2e/`** — Every button pressed in those specs was moved into a staying browser spec (`atem`, `count-in`, `lights`, `propresenter`, `safe-mode`, `stop`, `timeline`), every multi-piece seam only a cut case combined was added in `29823cff` and proved red on injected faults, and every remaining assertion is covered by Vitest (`test/charts-check.test.ts`, `test/click-button.test.ts`, `test/count-in.test.ts`, `test/device-settings.test.ts`, `test/durations.test.ts`, `test/eos.test.ts`, `test/fade-out.test.ts`, `test/messages-hub.test.ts`, `test/pages.test.ts`, `test/power.test.ts`, `test/producer.test.ts`, `test/propresenter-*.test.ts`, `test/safe-mode.test.ts`, `test/setup-screen.test.ts`, `test/skip-edit.test.ts`, `test/song-timings.test.ts`, `test/stage-status.test.ts`, `test/timeline-step.test.ts`, `test/transport.test.ts`).
- **`e2e/rig.ts:28-42` `cleanUp` fixture ordering without `try/finally` around `runTest()`** — Playwright Test's `use()` (`runTest`) resolves even when the test body fails so fixture teardown runs reliably; because `cleanUp` is `{ auto: true }` and depends only on worker-scoped `browser`, Playwright closes `{ page }` and `{ context }` first, then `cleanUp` closes any manual `browser.contexts()`, then `opened` in reverse order (proxy, rig, fakes/configs/folders), then `removeManifestFiles` after the rig's file watchers are closed.
- **`e2e/chart.spec.ts:271` `e2e.rig.clock.advance(SET_MANIFEST_CHECK_MS)`** — Directly implements Nick's comment on `setlist-controller#415` so the test does not depend on macOS `fseventsd` alone under load.
- **`e2e/timeline.spec.ts:28,343` and `e2e/browser-pages.spec.ts:10-18` not using `switchToTimeline` or `e2e/rig.ts` `test`** — `timeline.spec.ts:28,343` explicitly test the `Leader view` switcher `aria-pressed` state and the broken-Timeline error screen (where `.timeline-view` must not render); `browser-pages.spec.ts` does not use `e2e/rig.ts` and must close each context inside its 100-page loop.

## Minor / nits

- `e2e/safe-mode.spec.ts:112,122,226,247,266,289` still uses inline `watcher.received.indexOf(s) >= from` instead of `watcher.next(...)` from `test/harness.ts` (pre-existing; adjacent lines were updated from `e2e.rig` to `rig`).

## Test quality

- **Tests added or modified (Vitest):** 5 (`test/pages.test.ts:237,520,2023`, `test/stage-status.test.ts:157`, `test/transport.test.ts:428`).
- **Tests added or merged (Playwright):** 1 new combined button-wiring test (`e2e/count-in.spec.ts:102`) plus button presses merged into 6 staying tests (`e2e/atem.spec.ts`, `e2e/chart-settings.spec.ts`, `e2e/lights.spec.ts`, `e2e/messages.spec.ts`, `e2e/propresenter.spec.ts`, `e2e/safe-mode.spec.ts`, `e2e/stop.spec.ts`, `e2e/timeline.spec.ts`).
- **Green against `$BASE` (assert nothing new):** Base-checkout `git worktree add` oracle not run (excluded under non-Claude review rules); note that all 5 Vitest additions are coverage migrations for pre-existing production behaviour previously covered only by deleted browser cases, so passing at `$BASE` is expected. All 5 were proved red against injected production faults via in-memory Vite transform probes.
- **Tautology / `tests-can-go-red` shapes found:** 2 (both in Finding 1: `toHaveCSS` replaced by `toHaveClass` in `e2e/producer.spec.ts:23,26` and `e2e/timeline-edit.spec.ts:105` — "Markup instead of effect"). Zero removal tests found.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:config`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm test`, `pnpm test:scripts`, `pnpm test:contract`, `pnpm test:skill`, and `pnpm test:e2e` are all green.
- **Commit hygiene:** Working tree is clean. Commit messages follow the repo's voice with no AI attribution and no private terms.
- **Likely reviewer asks:** Restoring the computed-style assertions in `e2e/producer.spec.ts` and `e2e/timeline-edit.spec.ts` (Finding 1).

## Verdict

**Not ready to open a PR.** Fix Finding 1 (MEDIUM) before opening the PR so the browser suite keeps verifying that `.connection.offline` turns red and `.timeline-section.unavailable` dims in WebKit and Chromium rather than checking DOM class names alone. Finding 2 (LOW) can be fixed in the same remediation pass or tracked as a follow-up.

## Remediation: 2026-12-29

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `2f3f403b` | with the two style rules renamed, both tests fail in WebKit and in Chromium. With the stylesheet as it is, the 16 tests of the two files pass | 0 | proved by execution |
| 2 (LOW) | not fixed | | | deferred |

`pnpm test` has 3741 tests passed and 6 skipped. Lint and the type check pass.

## Approach decisions

- A browser test that shows how a state looks reads the computed style, not the class name.
