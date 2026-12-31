# Pre-PR review: setlist-controller#405 server and shared cuts

**Branch:** `setlist-controller-405-server-shared-cuts` vs `origin/main` (merge-base `30e0917949eaa08dc253d0939751f08c4be231db`, "Merge pull request #417 from nick-vogel/setlist-controller-396-shard-tie-rounding")
**Reviewed at:** HEAD `911a419c4119de6dd0426e1009bb5f3b4adbd311` (`setlist-controller#405 write shared contract and page code once: the first reply, the stop point, the message read and the cue slots`) + 0 files with uncommitted changes, 0 untracked files at start, 50 files total, +448 / -1082
**Reviewed against:** `nick-vogel/setlist-controller#405` (parent epic `nick-vogel/setlist-controller#401`), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, and global review rules (`~/.claude/rules/`, `~/.claude/docs/review/rules/`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Static checks, config check, private-terms guard, and web build | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build` | Pass (all five exited 0) |
| Full unit and integration suite | `pnpm test` | Pass (156 files, 4159 passed, 7 skipped) |
| Hardware-contract simulation suite | `pnpm test:contract` | Pass (7 files, 34 passed) |
| Recording and launcher scripts suite | `pnpm test:scripts` | Pass (2 files, 94 passed) |
| Differential checks against `$BASE` (`30e09179`) | Extracted `$BASE`'s `src/shared/` and `src/contract/` via `git archive` into a `mktemp -d` folder and ran a Node harness comparing `cueSlots`, `parseSetManifest`, `sectionAt`, `locatorLine`, and `formatSeconds` vs `clockTime` | Pass (0 behavioral divergences across `cueSlots`, `sectionAt`, `TEST_SET` `locatorLine`, `clockTime`/`formatSeconds`, and `JSON.stringify(parseSetManifest(...))`; confirmed `parseSetManifest` now attaches own `undefined` keys) |
| Executed repro for `log-stamps.ts` write callback | `node docs/reviews/setlist-controller-405/repro/log-stamps-callback.mjs` on `HEAD` vs `$BASE` (`30e09179`) extracted into `mktemp -d` | Confirmed Finding 1 (`HEAD` drops callback: exit 1; `$BASE` invokes callback: `called= true`) |
| Phase 4.5 test quality audit | Inspected all 6 modified test files (`test/durations.test.ts`, `test/flags.test.ts`, `test/harness.ts`, `test/locator-flags.test.ts`, `test/set-manifest.test.ts`, `test/spoken-cue-slots.test.ts`) for tautology shapes, removal tests, and duplicates | Confirmed Finding 2 (duplicate test in `test/set-manifest.test.ts:150-155`); 0 new tests added, 0 removal tests, 0 tautology shapes |
| Whole-surface caller, comment-constraint, and commit-hygiene audit | Read all 50 changed files across all 6 commits (`c9bab794`, `4409910e`, `95988fff`, `40e3231e`, `0413f129`, `911a419c`), verified every removed issue/version/measurement reference still lives at its single source of truth, grepped for remaining copies and stale references, and verified noreply commit metadata | Confirmed Findings 3 and 4; all 6 commits use `139508085+nick-vogel@users.noreply.github.com`; 0 em-dashes in added lines; all preserved live constraints verified |
| Full `$BASE` worktree checkout, `pnpm test:skill`, and `pnpm test:e2e` | Not run | Not run: non-Claude reviews do not run `git worktree add` (using `git archive` / `git show` into `mktemp -d` instead), no skill files changed, and browser E2E requires Playwright browser runs while `pnpm build` + full `pnpm test` covered all 4 touched `web/src/` import/helper updates. |

**Overall:** Across 6 commits and 50 files (+448 / -1082), the branch cleanly trims repetitive comments while preserving measured facts and live constraints at their single source of truth, removes dead code, and consolidates duplicated helpers across the server, shared modules, and contract runner. All static checks, `pnpm build`, `pnpm test` (156 files, 4159 passed), `pnpm test:contract` (7 files, 34 passed), and `pnpm test:scripts` (2 files, 94 passed) are green. No CRITICAL, HIGH, or MEDIUM defects were found; 4 LOW items were confirmed (3 small cleanups introduced by the branch and 1 pair of missed `src/shared/` duplicates), so the branch is ready to open a PR with follow-ups or after folding in the small fixes.

## Confirmed Issues

### 1. `stampWrites` drops the write callback when a caller passes an encoding argument - LOW
- **Location:** `src/server/log-stamps.ts:29-40`
- **Attribution:** Introduced by `40e3231e` (`setlist-controller#405 drop code nothing uses: the raw features block, the fake Live's host and checks no value reaches`). On `$BASE` (`30e09179`), line 31 shifted any string encoding out of `rest` (`const encoding = typeof rest[0] === 'string' ? (rest.shift() as BufferEncoding) : undefined;`) before calling `write(stamped, 'utf8', ...rest)`.
- **Real-world trigger:** Any code running inside the server process (a future server write, a Node.js internal, or a dependency) calling the standard 3-argument `process.stdout.write(chunk, 'utf8', cb)` or `process.stderr.write(chunk, 'utf8', cb)` overload silently never has `cb` invoked. **LOW, capped:** no current writer in the server process passes an encoding argument (`console.log` passes `(chunk, cb)`, `src/server/advertise.ts` `child.stderr.pipe(process.stderr, { end: false })` passes `(chunk)`, and `git grep` over `src/` and `node_modules/` found no 3-argument `stdout.write`/`stderr.write` callers). Upgrade to MEDIUM if any server code or dependency calls `process.stdout.write` or `process.stderr.write` with an encoding string and callback (check via `git grep -n "stdout\.write\|stderr\.write" src/`).

**Evidence**
```ts
  stream.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
    // No write to either stream in the server's process names an encoding.
    const text = typeof chunk === 'string' ? chunk : decoder.write(chunk);
    const stamp = `${logTime(now())} `;
    let stamped = '';
    for (const piece of text.split(/(?<=\n)/)) {
      if (piece === '') continue;
      if (atLineStart) stamped += stamp;
      stamped += piece;
      atLineStart = piece.endsWith('\n');
    }
    return write(stamped, 'utf8', ...rest);
  }) as typeof stream.write;
```

**Failure mode** - Calling `process.stdout.write('probe\n', 'utf8', cb)` leaves `rest` as `['utf8', cb]`, so line 40 calls `originalWrite(stamped, 'utf8', 'utf8', cb)`. Node's `Writable.prototype.write` reads the 3rd argument as the callback, ignores the string `'utf8'`, and drops the 4th argument `cb`. Executed proof (`node docs/reviews/setlist-controller-405/repro/log-stamps-callback.mjs`) exits 1 on `HEAD` (`AssertionError [ERR_ASSERTION]: expected write(chunk, encoding, cb) callback to be invoked`), whereas the `$BASE` implementation invokes `cb` (`called= true`).

**Recommended fix**
```diff
--- a/src/server/log-stamps.ts
+++ b/src/server/log-stamps.ts
@@ -27,7 +27,7 @@ function stampWrites(stream: NodeJS.WriteStream, now: () => Date): void {
   const decoder = new StringDecoder('utf8');
   let atLineStart = true;
   stream.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
-    // No write to either stream in the server's process names an encoding.
+    if (typeof rest[0] === 'string') rest.shift();
     const text = typeof chunk === 'string' ? chunk : decoder.write(chunk);
     const stamp = `${logTime(now())} `;
     let stamped = '';
```

**Remediation brief**
- **Design intent:** `stampWrites` wraps `process.stdout.write` and `process.stderr.write` so every line starts with a local ISO-8601 timestamp while keeping Node's `WriteStream.write` argument contract intact. Hex/base64 string byte-decoding stays dropped as intended by `40e3231e`, but any optional encoding string in `rest[0]` must still be stripped before `write(stamped, 'utf8', ...rest)` so an accompanying callback stays in the 3rd argument slot.
- **Full surface:** `src/server/log-stamps.ts:29-40` (sole caller: `stampOutput` at `src/server/log-stamps.ts:47-54`, invoked from `src/server/main.ts:10`).
- **Must preserve:** Timestamping of partial/multi-line string writes, UTF-8 decoding of split multi-byte `Uint8Array` chunks via the per-stream `StringDecoder`, `dns-sd` stderr piping (`src/server/advertise.ts:79`), crash logging (`uncaughtException`), and `test/server-scripts.test.ts` (`describe('the server log')`).
- **Do not touch:** `logTime` (`src/server/log-stamps.ts:10-20`) and `src/server/advertise.ts:72-80`.
- **Proof:** `node docs/reviews/setlist-controller-405/repro/log-stamps-callback.mjs && pnpm exec vitest run test/server-scripts.test.ts` (fails with exit 1 now; must exit 0 after the fix).

### 2. Retargeting `beatsPerBar` tests to `parseBeatsPerBar` created a duplicate test directly above the existing `parseBeatsPerBar` test - LOW
- **Location:** `test/set-manifest.test.ts:150-155`
- **Attribution:** Introduced by `911a419c` (`setlist-controller#405 write shared contract and page code once: the first reply, the stop point, the message read and the cue slots`). On `$BASE` (`30e09179`), lines 137-148 tested the removed `beatsPerBar` wrapper (which returned `4` on missing/unreadable meters), while lines 150-155 tested `parseBeatsPerBar` (which returns `null`). After `911a419c` switched lines 137-148 to `parseBeatsPerBar`, every assertion in lines 150-155 became a strict duplicate of lines 137-148.
- **Real-world trigger:** Test suite maintenance only; violates `tests-state-a-rule` ("A duplicate that covers a rule an existing test already covers. One rule, one test.") and `leave-the-code-better`.

**Evidence**
```ts
  it.each([
    { meter: '6/8', beats: 3 },
    { meter: '3/4', beats: 3 },
    { meter: '4/4', beats: 4 },
    { meter: '12/8', beats: 6 },
    { meter: undefined, beats: null },
    { meter: 'x', beats: null },
    { meter: '0/4', beats: null },
    { meter: '4/0', beats: null },
  ])('gives $beats for $meter', ({ meter, beats }) => {
    expect(parseBeatsPerBar(meter)).toBe(beats);
  });

  it('returns null from parseBeatsPerBar when a meter is missing or unreadable', () => {
    expect(parseBeatsPerBar('6/8')).toBe(3);
    expect(parseBeatsPerBar(undefined)).toBeNull();
    expect(parseBeatsPerBar('invalid')).toBeNull();
    expect(parseBeatsPerBar('0/4')).toBeNull();
  });
```

**Failure mode** - Both tests assert `parseBeatsPerBar` on `'6/8'` (`3`), `undefined` (`null`), non-fraction strings (`'x'` / `'invalid'` -> `null`), and `'0/4'` (`null`), adding a repeated test inside the same `describe` block touched by this PR.

**Recommended fix**
```diff
--- a/test/set-manifest.test.ts
+++ b/test/set-manifest.test.ts
@@ -147,13 +147,6 @@ describe("the beats a bar of a manifest song's meter holds", () => {
     expect(parseBeatsPerBar(meter)).toBe(beats);
   });
 
-  it('returns null from parseBeatsPerBar when a meter is missing or unreadable', () => {
-    expect(parseBeatsPerBar('6/8')).toBe(3);
-    expect(parseBeatsPerBar(undefined)).toBeNull();
-    expect(parseBeatsPerBar('invalid')).toBeNull();
-    expect(parseBeatsPerBar('0/4')).toBeNull();
-  });
-
   it('matches songs by title in meterForSong and returns null when missing', () => {
     const songs: ManifestSong[] = [
       { title: 'Build My Life', stemsKey: 'G', meter: '6/8' },
```

**Remediation brief**
- **Design intent:** Each rule in `test/set-manifest.test.ts` is asserted once (`tests-state-a-rule`). The parameterized `it.each` block at lines 137-148 already covers valid meters and all missing/unreadable `null` cases for `parseBeatsPerBar`.
- **Full surface:** `test/set-manifest.test.ts:150-155`.
- **Must preserve:** The `it.each` table at `test/set-manifest.test.ts:137-148` and the `meterForSong` test at `test/set-manifest.test.ts:157-166`.
- **Do not touch:** `src/shared/set-manifest.ts` `parseBeatsPerBar` and `meterForSong`.
- **Proof:** `pnpm exec vitest run test/set-manifest.test.ts` (all remaining tests pass with the duplicate removed).

### 3. Stale `'host'` key left in `LiveSetup` `Omit` after `FakeLiveOptions.host` was removed - LOW
- **Location:** `test/harness.ts:127`
- **Attribution:** Introduced by `40e3231e` (`setlist-controller#405 drop code nothing uses: the raw features block, the fake Live's host and checks no value reaches`), which removed `host?: string` from `FakeLiveOptions` in `src/fake-live/fake-live.ts` while leaving `'host'` in `test/harness.ts:127`.
- **Real-world trigger:** Type hygiene only (no runtime effect because `Omit<T, K>` in TypeScript accepts any `PropertyKey` without checking `keyof T`); surfaced under `whole-surface-of-a-change`.

**Evidence**
```ts
export type LiveSetup = Omit<FakeLiveOptions, 'cuePoints' | 'host' | 'port' | 'replyPort' | 'clock'>;
```

**Failure mode** - `LiveSetup` omits a property `'host'` that no longer exists on `FakeLiveOptions`, misleading readers into thinking `startFakeLive` still accepts a `host` option.

**Recommended fix**
```diff
--- a/test/harness.ts
+++ b/test/harness.ts
@@ -124,7 +124,7 @@ export type Rig = {
 // The fake Live's transport at startup, such as its tempo and time signature. A CUES track given no
 // clips holds the ones a build of the rig's locators lays out (builtCues), so a test reads a set as
 // built unless it gives the clips itself.
-export type LiveSetup = Omit<FakeLiveOptions, 'cuePoints' | 'host' | 'port' | 'replyPort' | 'clock'>;
+export type LiveSetup = Omit<FakeLiveOptions, 'cuePoints' | 'port' | 'replyPort' | 'clock'>;
```

**Remediation brief**
- **Design intent:** `LiveSetup` exposes the subset of `FakeLiveOptions` that tests configure on the rig's fake Live instance (`src/fake-live/fake-live.ts:10-44`). Every omitted key should name an actual property of `FakeLiveOptions`.
- **Full surface:** `test/harness.ts:127` (`git grep -n "'host'" test/` confirmed no other `FakeLiveOptions` reference).
- **Must preserve:** `LiveSetup` compatibility across all tests using `startRig` (`pnpm typecheck` and `pnpm test`).
- **Do not touch:** `src/fake-live/fake-live.ts:499` (hardcoded `'127.0.0.1'` bind is intentional).
- **Proof:** `git grep -n "'host'" test/harness.ts` returns no matches and `pnpm typecheck` exits 0.

### 4. Two remaining duplicate patterns in `src/shared/` missed by #405's deduplication pass - LOW
- **Location:** `src/shared/section-step.ts:21` and `src/shared/messages.ts:67-73`
- **Attribution:** Pre-existing, untouched (already present on `$BASE` `30e09179`), surfaced under `whole-surface-of-a-change` because `0413f129` deduplicated `const EPSILON = 1e-4` across `src/shared/bar-grid.ts`, `src/server/connections.ts`, `src/server/cues.ts`, and `src/server/propresenter.ts`, and `911a419c` extracted `readObject` (`src/shared/read-object.ts`) for `src/shared/command.ts` and `src/shared/devices.ts`, leaving these two `src/shared/` siblings untouched.
- **Real-world trigger:** Maintenance drift only (no user-facing defect); if `LANDING_TOLERANCE_BEATS` or JSON socket-frame parsing changes, these two `src/shared/` copies would be missed.

**Evidence**
```ts
// src/shared/section-step.ts:21
const EPSILON = 1e-4;

// src/shared/messages.ts:65-75
export function readMessageFrame(data: unknown): BandMessage | null | undefined {
  if (!isMessageFrame(data)) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(String(data));
  } catch {
    return undefined;
  }
  const { message } = value as { message?: unknown };
```

**Failure mode** - Both `src/shared/section-step.ts` and `src/shared/messages.ts` sit inside #405's shared-code surface and retain local copies of `LANDING_TOLERANCE_BEATS` (`1e-4`) and `readObject(data)`.

**Recommended fix**
```diff
--- a/src/shared/section-step.ts
+++ b/src/shared/section-step.ts
@@ -1,3 +1,4 @@
+import { LANDING_TOLERANCE_BEATS as EPSILON } from './abletonosc.ts';
 import { countInLandsOn, hasCountOff, isPad } from './count-in.ts';
 import { gapAfter, type JumpTarget, type SectionAddress, type SetList, type Song } from './snapshot.ts';
 
@@ -18,8 +19,6 @@ import { gapAfter, type JumpTarget, type SectionAddress, type SetList, type Song
 // Only the adjacent song counts, and one with no section to land on refuses the step. While a
 // count-in is held both move its target instead, by countInStep below, which never leaves the held song.
 
-const EPSILON = 1e-4;
-
 // A song's first section: the first one a count-in can land on (count-in.ts), so its Count Off and a
 // Pad are passed over, or, in a song with no Count Off, its first section that is not a Pad, skipped ones
 // passed over in both. Null for a song with none.
--- a/src/shared/messages.ts
+++ b/src/shared/messages.ts
@@ -1,4 +1,5 @@
 import { isClientId } from './devices.ts';
+import { readObject } from './read-object.ts';
 
 // A message from the producer page to the band's devices, shown as a banner at the top of each page
 // it reaches until the device dismisses it, the producer sends a newer one, or the producer clears
@@ -64,13 +65,9 @@ export function isMessageFrame(data: unknown): boolean {
 // is not a well-formed message frame.
 export function readMessageFrame(data: unknown): BandMessage | null | undefined {
   if (!isMessageFrame(data)) return undefined;
-  let value: unknown;
-  try {
-    value = JSON.parse(String(data));
-  } catch {
-    return undefined;
-  }
-  const { message } = value as { message?: unknown };
+  const value = readObject(data);
+  if (!value) return undefined;
+  const { message } = value;
   if (message === null) return null;
   if (typeof message !== 'object' || message === undefined) return undefined;
   const { id, text } = message as Record<string, unknown>;
```

**Remediation brief**
- **Design intent:** `src/shared/abletonosc.ts` (`LANDING_TOLERANCE_BEATS`) is the single source of truth for Live's float32 beat tolerance, and `src/shared/read-object.ts` (`readObject`) is the single helper for parsing incoming JSON socket frames without throwing. In `readMessageFrame`, `isMessageFrame(data)` already requires the `{"kind":"message",` prefix, so any valid JSON input is a JSON object and `readObject(data)` returns the parsed object or `null` on invalid JSON identically to the inline `try`/`catch`.
- **Full surface:** `src/shared/section-step.ts:1,21` and `src/shared/messages.ts:1,67-73`. (Remaining `EPSILON`/`isObject` copies in `src/set-builder/` and `web/src/` belong to sibling tickets #406 and #407, not #405.)
- **Must preserve:** All stepping behavior in `test/section-step.test.ts` and `test/timeline-step.test.ts`, and all message-frame parsing behavior in `test/messages.test.ts`, `test/messages-hub.test.ts`, and `test/messages-page.test.ts`.
- **Do not touch:** `src/set-builder/live-edits.ts:46`, `src/set-builder/plan-reader.ts:399`, `src/set-builder/recipe.ts:411`, `web/src/chart-blocks.ts:30`, and `web/src/timeline-model.ts:18` (owned by #406 and #407).
- **Proof:** `pnpm exec vitest run test/section-step.test.ts test/timeline-step.test.ts test/messages.test.ts test/messages-hub.test.ts test/messages-page.test.ts && pnpm typecheck`

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `parseSetManifest` explicit `undefined` keys (`src/shared/set-manifest.ts:56-58`) - Changing `...(meter === undefined ? {} : { meter })` (and `chartKey`, `chartText`) to shorthand `{ meter, chartKey, chartText }` adds own properties with value `undefined` in memory, but `JSON.stringify` strips them on `GET /api/charts`, `tsconfig.json` does not enable `exactOptionalPropertyTypes`, and `git grep` confirmed zero callers use `'meter' in song`, `Object.keys`, `Object.entries`, or `toStrictEqual` on `ManifestSong`.
- `songBeatsPerBar` guard removal (`src/shared/bar-grid.ts:19-21`) - Traced every producer of `songMeters`: `src/server/server.ts:348-358` builds it exclusively from `meterForSong` (`numerator > 0 && denominator > 0`), `liveMeters` (`playback-controller.ts:2010,2017` rejects `!(numerator > 0)` and `!(denominator > 0)`), and `controller.barLength()` (defaults to `4/4`), so non-finite or non-positive values cannot reach `songBeatsPerBar`.
- `locatorLine` bar-line simplification (`src/contract/test-set.ts:92-95`) - `git grep` confirmed `locatorLine` is called only on `TEST_SET` (`src/contract/report.ts:119`, `src/contract/run.ts:339`), every `TEST_SET` locator sits on a 4-beat bar line, differential check gave 0 differences across all `TEST_SET` entries, and line 93 documents the invariant.
- `sectionAt` early-return removal (`src/contract/test-set.ts:78-84`) - Differential check across negative beats, boundaries, `NaN`, `-Infinity`, and `Infinity` gave 0 differences because the reverse loop falls through to `'before Intro'`.
- `connections.ts` `set()` equality rewrite (`src/server/connections.ts:274-279`) - Checking `Object.keys(change)` via `JSON.stringify(change[key]) === JSON.stringify(entry[key])` matches the prior per-field comparison across all 11 snapshot-serializable `Entry` fields, including `movedTo: null` normalization when `pause` changes.
- `connections.ts` `anyTime` pick merge (`src/server/connections.ts:917-929`) - Inverting into `if (!entry.pick?.anyTime)` preserves the exact offline and missing-set guards for non-`anyTime` picks while executing the identical `safely(..., pick + runCheck)` block once.
- `pedal.ts` single-listener merge (`src/server/pedal.ts:189-195`) - Merging `onSource` into the existing `input.onMessage` handler preserves `bytes.length === 0` filtering (already checked on line 190), updates `monitor` before calling `onAction(action)`, and matches `from === source` identically (`source === null` never equals string `from`).
- `atem.ts` `clockTime` -> `formatSeconds` and timer array (`src/server/atem.ts:258-264,274,636`) - Differential check over 14 edge timestamps (`-5000 ms` through `7322500 ms`) confirmed 0 differences between `clockTime(ms)` and `formatSeconds(Math.floor(ms / 1000))`; `stopTimers` always starts and stops both intervals together identically to `stopTicking`/`stopLogging`.
- `eos.ts` `Promise.withResolvers` (`src/server/eos.ts:282,415-420`) - `package.json` requires Node `>=24` and `tsconfig.json` includes `ES2024`, so `Promise.withResolvers` is natively supported; `again.promise` and `again.resolve` preserve the exact chaining semantics.
- `server.ts` `serveSetup` -> `serveLaptopJson` -> `serveJson` (`src/server/server.ts:503-549`) - `serveLaptopJson` checks `GET`/`HEAD` (405) before `fromLaptop` (403) identically to `$BASE`; `localPort` is always defined on an accepted TCP socket; `serveJson`'s second method check is a harmless guard for its direct `CHARTS_API` caller.
- `spoken-cues.ts` `cueSlots` `Set<string>` refactor (`src/shared/spoken-cues.ts:28-40`) - Differential check against `$BASE` gave 0 differences; `${song.number} - ${key}` is injective because `song.number` is a number and contains no `' - '`.
- `playback-controller.ts` `nowPlaying(..., barLength())` and `next`/`previous` merge (`src/server/playback-controller.ts:419,2201-2204,2378`) - `barLength()` computes the exact same `(signature.numerator * 4) / signature.denominator`; `next` and `previous` branches were identical and `command.kind` narrows cleanly to `'next' | 'previous'`.
- `contract/run.ts` `firstReply`, `readLocators`, and `resumesAtStopPoint` (`src/contract/run.ts:316-357,791-860`) - All 7 contract suites (34 tests) pass; `firstReply` and `readLocators` preserve `REPLY_TIMEOUT_MS` waiting and abort/unobserved semantics, and `resumesAtStopPoint` computes the identical stop-point predicate for both `continueAfterStopStep` and `setWhileStoppedStep`.
- Comment cuts against Acceptance Criterion #2 (`c9bab794`, `4409910e`, `95988fff`) - Every shortened block referencing a measured Live/Eos/ProPresenter behavior (`Live 12.4.16`, `2026-12-03`, `#195`, `#619`, `fire-racing-follow.json`, `#13`, `#33`, `#97`, `#561`, `docs/install.md` "The slide timing file") was verified to keep its full measured fact at its single source of truth (`src/shared/abletonosc.ts:80-88`, `src/server/eos.ts:311,525`, `src/server/propresenter.ts`, `docs/install.md:386`), and misplaced comments (`reachedEnd` in `playback-controller.ts:1746-1751` and `buttons` in `propresenter.ts:1333-1335`) were moved onto the declarations they describe.

## Minor / nits

- `src/server/propresenter.ts:262-273` - `proPresenterKind(options)` now spreads `...options` lazily inside `create(section)` instead of eagerly destructuring at `proPresenterKind(...)` call time; no caller mutates the options object after passing it.
- `src/server/server.ts:539-550` - `serveLaptopJson` checks `GET`/`HEAD` and then delegates to `serveJson`, which repeats the `GET`/`HEAD` check for direct `CHARTS_API` calls (negligible, clear as written).

## Test quality

tests added: 0 · green against `$BASE` (assert nothing new): 0 · tautology shapes found: 0 · duplicate tests introduced: 1

- `test/set-manifest.test.ts:150-155` (`returns null from parseBeatsPerBar when a meter is missing or unreadable`) - Became a strict duplicate of the retargeted `it.each` block at lines 137-148; delete it (Finding 2).
- `test/durations.test.ts`, `test/flags.test.ts`, `test/harness.ts`, `test/locator-flags.test.ts`, `test/spoken-cue-slots.test.ts` - Mechanical import/API updates matching renamed or simplified helpers; no removal tests and no tautology shapes introduced.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm build`, `pnpm test` (156 files, 4159 passed, 7 skipped), `pnpm test:contract` (7 files, 34 passed), and `pnpm test:scripts` (2 files, 94 passed) all pass.
- **Commit hygiene:** 6 clean, well-scoped commits on `setlist-controller-405-server-shared-cuts` using Nick's GitHub noreply address, with zero uncommitted changes at review start.
- **Likely reviewer asks:** Whether to fold the 3 small introduced LOW items (`log-stamps.ts` encoding shift, duplicate `parseBeatsPerBar` test, stale `'host'` in `LiveSetup`) into this PR before merge or leave them as follow-ups.

## Verdict

**Ready with follow-ups: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 4 LOW.**

- **Gate before opening PR:** No blocking defects (0 CRITICAL, 0 HIGH, 0 MEDIUM).
- **Optional cleanup before opening (or follow-up):** Findings 1, 2, and 3 (all introduced LOW items, 1 to 6 lines each) and Finding 4 (pre-existing `src/shared/` deduplication leftovers).
