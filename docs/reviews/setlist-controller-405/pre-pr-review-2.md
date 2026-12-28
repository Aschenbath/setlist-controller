# Pre-PR review: setlist-controller#405 server and shared cuts (adversarial)

**Branch:** `setlist-controller-405-server-shared-cuts` vs `origin/main` (merge-base `30e0917949eaa08dc253d0939751f08c4be231db`, "Merge pull request #417 from nick-vogel/setlist-controller-396-shard-tie-rounding")
**Reviewed at:** HEAD `93698913432933c92b7fd2fd65856ba4e9ec1df2` (`setlist-controller#405 pre-PR review 1`) + 0 files with uncommitted changes, 0 untracked files at start, 52 files total (+741 / -1082; 50 non-review files, +448 / -1082)
**Reviewed against:** `nick-vogel/setlist-controller#405` (parent epic `nick-vogel/setlist-controller#401`), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Static checks and private-terms guard | `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD` | Pass (all exited 0) |
| Full unit/integration suite and hardware-contract suite | `pnpm test`, `pnpm test:contract` | Pass (`pnpm test`: 156 files, 4159 passed, 7 skipped; `pnpm test:contract`: 7 files, 34 passed) |
| Attack 1: `stampWrites` 3-arg `write(chunk, encoding, cb)`, 2-arg encoding writes, Buffer writes, and `Readable.pipe(process.stdout)` | Executed `node docs/reviews/setlist-controller-405/repro/log-stamps-encoding-callback.mjs` plus encoding/pipe matrix in a scratch runner and against `git show 30e09179:src/server/log-stamps.ts` | **Broke** (Confirmed Issue 1, LOW) |
| Attack 2: `songBeatsPerBar` and `bar-grid.ts` with `0`, negative, `NaN`, and `Infinity` meters, including end-to-end `parseSetManifest` -> `meterForSong` -> `barLines` on an overflowing denominator | Executed `node docs/reviews/setlist-controller-405/repro/bar-grid-zero-meter.mjs` plus negative/`NaN`/`Infinity` matrix and checked `git show 30e09179:src/shared/bar-grid.ts` | **Broke** (Confirmed Issue 2, LOW) |
| Attack 3: `parseSetManifest` own `undefined` properties and `ChartView.tsx` `meterOf` fallback | Executed `parseSetManifest` on a song omitting `meter`, `chartKey`, and `chartText`; audited every caller (`src/server/set-manifest.ts`, `src/server/charts.ts`, `src/server/song-timings.ts`, `src/server/server.ts`, `web/src/ChartView.tsx`) | **Held** |
| Attack 4: `src/contract/test-set.ts` `sectionAt` boundaries and `locatorLine` on non-bar-line beats | Executed `sectionAt(-1 / 0 / 52)` and `locatorLine` on beats `18` and `16.5`; grepped all callers with `git grep locatorLine` | **Cleared** |
| Attack 5: `formatSeconds` rounding/rollovers and `atemTarget` recording timers and indicator | Executed `formatSeconds` across negative, zero, fractional, minute, and hour rollovers (`nearest` and `up`) and drove `atemTarget` through connect, >1 h recording, duplicate report, clock tick advance, stop, and post-stop advance | **Held** |
| Attack 6: `cueSlots`, `checkCueClips`, `songsOutOfOrder`, and removed `withLoopFlag` | Executed `cueSlots` and `checkCueClips` with unsorted/duplicate songs, padded names, names containing `' - '`, and non-spoken sections; verified no remaining `.list` or `withLoopFlag` callers via `git grep` | **Held** |
| Attack 7: `readObject` and all five socket parsers (`parseCommand`, `parseDismissal`, `parseConnectionCommand`, `parseDeviceCommand`, `parseHello`) | Executed against valid payloads, `[]`, `null`, primitives, invalid JSON, `Symbol()`, and an object with a throwing `toString()` | **Held** |
| Attack 8: `alwaysOnlineTarget` (`charts.ts`, `power.ts`) lifecycle | Executed `changed()` before `start()`, `start()`, `changed()` after `start()`, `cue()`, `runButton()`, and `stop()` | **Held** |
| Attack 9: `startPedal` after removing `onSource` from `midi-input.ts` | Executed with empty byte array `[]`, unconfigured source, configured source (verifying monitor updates before `onAction`), and `source: null` | **Held** |
| Attack 10: `startConnections` `set()` dedup and unified `pick` path | Executed identical repeat `pick` reports, `anyTime: true` pick while offline with no set, `anyTime: false` pick while offline, and `moved` -> `by-hand` pause clearing `movedTo` | **Held** |
| Attack 11: `loadConnectionsConfig` without `.features`, `check-config/main.ts`, and `server.ts` HTTP handlers (`serveSetup`, `serveLaptopJson`, `serveJson`, `serveFile`) | Executed `loadConnectionsConfig` on a file missing `"targets"` with an invalid `"features"` block, ran `pnpm check:config`, and sent live HTTP `GET`/`HEAD`/`POST` requests to `/api/setup`, `/api/charts`, and malformed `/%E0%A4%A` on `startServer` | **Held** |
| Attack 12: `playback-controller.ts` (`nowPlaying` via `barLength()`, merged `next`/`previous`), `eos.ts`, `propresenter.ts`, `contract/run.ts`, `cues.ts`, `fade-out.ts`, and `#405` comment-cut promises | Executed `startPlaybackController` in 6/8 (`nowPlaying` and `next`/`previous` jumps), ran full `pnpm test` and `pnpm test:contract`, verified every cut commit `30e09179..95988fff` touched only comments/blank lines, and verified every removed version/date/issue reference still lives elsewhere in the repo | **Held** |

**Overall:** The refactoring, deduplication, and comment cuts across the server, shared modules, contract check, and pages hold up across all suites (`pnpm test`, `pnpm test:contract`, `pnpm typecheck`, `pnpm lint`, `pnpm check:config`, `pnpm check:private`) and ten of twelve adversarial attacks. Two low-severity edge regressions were introduced in commit `40e3231e`: `stampWrites` in `src/server/log-stamps.ts` silently drops the write completion callback when called with an explicit encoding (`stream.write(chunk, 'utf8', cb)`), and removing the positive finite guard from `songBeatsPerBar` in `src/shared/bar-grid.ts` causes `barLines` to throw `RangeError` (and `nearestBarLine`/`barStartAt` to return `NaN`/`Infinity`) when `songMeters` contains `0` or another non-positive/non-finite number (reachable via an overflowing manifest meter such as `1/<309 digits>`). Neither break has a current production user path, so both are LOW follow-ups rather than merge blockers.

## Confirmed Issues

### 1. `stampWrites` silently drops the write completion callback when an encoding argument is passed - LOW
- **Location:** `src/server/log-stamps.ts:29-38`
- **Attribution:** Introduced in commit `40e3231e` ("setlist-controller#405 drop code nothing uses: the raw features block, the fake Live's host and checks no value reaches"). `git show 30e09179:src/server/log-stamps.ts` had `const encoding = typeof rest[0] === 'string' ? (rest.shift() as BufferEncoding) : undefined;` before `return write(stamped, 'utf8', ...rest);`, so `process.stdout.write('hello\n', 'utf8', cb)` invoked `cb` on `origin/main` (verified by execution against the base file). `git log --oneline --reverse -S'No write to either stream in the server' 30e09179..HEAD` points to `40e3231e`.
- **Real-world trigger:** Any code running in the server process after `stampOutput()` (`src/server/main.ts:10`) that calls Node's standard 3-argument overload `process.stdout.write(chunk, 'utf8', cb)` or `process.stderr.write(chunk, 'utf8', cb)` (for example, flushing output before exit or a dependency writing with an explicit encoding and callback) will hang forever because `cb` is never called. Capped at LOW because no current caller in `src/server/` or its runtime dependencies (`atem-connection`, `ws`, `@julusian/midi`) calls `stdout.write` or `stderr.write` with an encoding argument; upgrade to MEDIUM if any server code path or runtime dependency uses the `(chunk, encoding, cb)` overload (check via `git grep -n '\(stdout\|stderr\)\.write' src/` and inspecting server runtime dependencies).

**Evidence** - `src/server/log-stamps.ts:29-39`:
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

**Failure mode** - Calling `process.stdout.write('hello\n', 'utf8', cb)` binds `rest = ['utf8', cb]`. Without removing the encoding element from `rest`, `write(stamped, 'utf8', ...rest)` calls Node's bound `Writable.prototype.write(stamped, 'utf8', 'utf8', cb)`. Node sees `'utf8'` in the third (callback) slot, ignores it because it is not a function, and silently discards `cb` in the fourth slot. Executing `node docs/reviews/setlist-controller-405/repro/log-stamps-encoding-callback.mjs` prints `CALLBACK_CALLED=false` and exits 1.

**Recommended fix** - Extract the callback from `rest[0]` or `rest[1]` and forward only `(stamped, 'utf8')` or `(stamped, 'utf8', callback)` to `write`:
```diff
   stream.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => {
-    // No write to either stream in the server's process names an encoding.
+    const callback = typeof rest[0] === 'function' ? rest[0] : typeof rest[1] === 'function' ? rest[1] : undefined;
     const text = typeof chunk === 'string' ? chunk : decoder.write(chunk);
     const stamp = `${logTime(now())} `;
     let stamped = '';
     for (const piece of text.split(/(?<=\n)/)) {
       if (piece === '') continue;
       if (atLineStart) stamped += stamp;
       stamped += piece;
       atLineStart = piece.endsWith('\n');
     }
-    return write(stamped, 'utf8', ...rest);
+    return callback ? write(stamped, 'utf8', callback) : write(stamped, 'utf8');
   }) as typeof stream.write;
```

**Remediation brief**
- **Design intent:** `stampWrites` wraps `process.stdout.write` and `process.stderr.write` so every line emitted by the server process (including piped `dns-sd` stderr chunks and multi-byte UTF-8 sequences split across chunks) is prefixed with a local ISO-8601 timestamp while remaining compatible with Node's `Writable.write` overloads (`(chunk)`, `(chunk, cb)`, `(chunk, encoding)`, `(chunk, encoding, cb)`, and `(chunk, undefined, cb)`). Decoding spelled byte encodings (`'hex'`, `'base64'`, `'base64url'`) remains intentionally dropped per `#405` because no writer in the server process uses them; if a future caller passes a spelled encoding, the literal string is stamped as UTF-8, while its completion callback still fires. If the caller's callback throws, Node's stream error handling runs as on an unwrapped `WriteStream`.
- **Full surface:** `src/server/log-stamps.ts:29-39` (the sole wrapper used by `stampOutput` for both `process.stdout` and `process.stderr`), and `test/server-scripts.test.ts:154-205` (or a new focused unit test for `stampOutput` covering `(chunk, 'utf8', cb)`).
- **Must preserve:** All 4 tests in `test/server-scripts.test.ts` (stdout local-time stamping, half-hour timezone offset on stderr, multi-line crash stack trace on stderr exiting 1, and `dns-sd` piped stderr chunks), plus 1-arg string writes, `Buffer` writes with and without callbacks, split-line continuation (`atLineStart`), and multi-byte UTF-8 chunk decoding across writes.
- **Do not touch:** `src/server/advertise.ts:79` (pipes raw `Buffer` chunks to `process.stderr` and held in Attack 1 and `test/server-scripts.test.ts`) and `src/server/main.ts:10`.
- **Proof:** `node docs/reviews/setlist-controller-405/repro/log-stamps-encoding-callback.mjs` exits 1 on `HEAD` (`CALLBACK_CALLED=false`) and must exit 0 (`PASS: callback invoked`) after the fix, alongside `pnpm exec vitest run test/server-scripts.test.ts`.

### 2. `songBeatsPerBar` accepts `0`, negative, `NaN`, and `Infinity`, crashing `barLines` with `RangeError` - LOW
- **Location:** `src/shared/bar-grid.ts:19-21` (and `src/shared/set-manifest.ts:84-89` for overflowing meter strings)
- **Attribution:** Introduced in commit `40e3231e` ("setlist-controller#405 drop code nothing uses: the raw features block, the fake Live's host and checks no value reaches"). `git show 30e09179:src/shared/bar-grid.ts` lines 19-22 checked `typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 4`. `git log --oneline --reverse -S'return songMeters[song] ?? 4;' 30e09179..HEAD` points to `40e3231e`. `parseBeatsPerBar` in `src/shared/set-manifest.ts:84-89` pre-existed on `30e09179` and returns `0` for an overflowing denominator (`1/<309+ digits>`), which `songBeatsPerBar` previously neutralized back to `4`.
- **Real-world trigger:** Capped at LOW as a manufactured input (`review-branch/SKILL.md`, Phase 5): neither `src/set-builder/set-manifest.ts` (which writes meters from Live `.als` XML) nor `src/server/playback-controller.ts:2010,2017` (which guards OSC int32 signatures with `> 0`) produces `0`, negative, `NaN`, or `Infinity` in `songMeters`. Reaching the crash through `src/server/server.ts:348-358` requires a hand-edited or corrupted `set-manifest.json` containing a 309+ digit denominator (such as `"1/999...999"`), or a direct caller passing a non-positive or non-finite value in `songMeters`. Upgrade to MEDIUM if any user-editable meter input or external manifest producer can supply non-positive or overflowing meters (check via `git grep -n 'songMeters\|parseBeatsPerBar' src/ web/`).

**Evidence** - `src/shared/bar-grid.ts:18-21` and `src/shared/set-manifest.ts:84-89`:
```ts
// A song's beats in a bar: its meter in songMeters, or 4 for a song with none.
export function songBeatsPerBar(songMeters: Record<number, number>, song: number): number {
  return songMeters[song] ?? 4;
}
```
```ts
export function parseBeatsPerBar(meter: string | undefined): number | null {
  const parts = /^(\d+)\/(\d+)$/.exec(meter ?? '');
  const numerator = Number(parts?.[1]);
  const denominator = Number(parts?.[2]);
  return numerator > 0 && denominator > 0 ? (numerator * 4) / denominator : null;
}
```

**Failure mode** - When `songMeters[1]` is `0` (for example, produced by `parseSetManifest` + `meterForSong` from `{ meter: "1/" + "9".repeat(309) }`, where `Number(denominator) === Infinity` and `(1 * 4) / Infinity === 0`), `songBeatsPerBar` returns `0`. `lastBar` computes `Math.ceil((16 - 0) / 0 - 1e-4) - 1 = Infinity`, so `barLines` calls `Array.from({ length: Infinity + 1 })` and throws `RangeError: Invalid array length`, while `nearestBarLine` and `barStartAt` compute `0 * Infinity` and return `{ beat: NaN, address: { song: 1, section: 0 }, bar: Infinity }`. With `-4`, `barStartAt` returns `{ beat: 8, address: { song: 1, section: 0 }, bar: -1 }`. Executing `node docs/reviews/setlist-controller-405/repro/bar-grid-zero-meter.mjs` prints the `RangeError` and `NaN`/`Infinity` results and exits 1.

**Recommended fix** - Restore the positive finite guard in `src/shared/bar-grid.ts:19-21` and guard `parseBeatsPerBar` against overflow-to-`0`/`Infinity`/`NaN` in `src/shared/set-manifest.ts:84-89`:
```diff
--- a/src/shared/bar-grid.ts
+++ b/src/shared/bar-grid.ts
@@ -18,3 +18,4 @@ type GridSection = { address: SectionAddress; time: number; end: number | null;
 // A song's beats in a bar: its meter in songMeters, or 4 for a song with none.
 export function songBeatsPerBar(songMeters: Record<number, number>, song: number): number {
-  return songMeters[song] ?? 4;
+  const value = songMeters[song];
+  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 4;
 }
```
```diff
--- a/src/shared/set-manifest.ts
+++ b/src/shared/set-manifest.ts
@@ -85,4 +85,5 @@ export function parseBeatsPerBar(meter: string | undefined): number | null {
   const parts = /^(\d+)\/(\d+)$/.exec(meter ?? '');
   const numerator = Number(parts?.[1]);
   const denominator = Number(parts?.[2]);
-  return numerator > 0 && denominator > 0 ? (numerator * 4) / denominator : null;
+  const beats = numerator > 0 && denominator > 0 ? (numerator * 4) / denominator : null;
+  return beats !== null && Number.isFinite(beats) && beats > 0 ? beats : null;
 }
```

**Remediation brief**
- **Design intent:** `bar-grid.ts` is shared between server bar-seek snapping (`src/server/server.ts:345`) and the browser timeline (`web/src/timeline-model.ts:146-148`). Every section's `beatsPerBar` must be strictly positive and finite so `lastBar`, `barLines`, `nearestBarLine`, `barStartAt`, and `timeline-model.ts` can never divide by zero, produce `NaN`/`Infinity`, or allocate an invalid array length. `parseBeatsPerBar` returning `null` for overflowing numerator/denominator pairs cleanly falls through to Live's meter or `4` in both `src/server/server.ts:355` and `web/src/ChartView.tsx:143`. No behavior for valid meters (`3/4`, `4/4`, `6/8`, `12/8`, etc.) changes, and fallback failure is bounded because both functions return safe defaults (`4` and `null`).
- **Full surface:** `src/shared/bar-grid.ts:19-21`, `src/shared/set-manifest.ts:84-89`, `test/bar-grid.test.ts` (add regression coverage for `0`/negative/`NaN`/`Infinity` in `songMeters`), and `test/set-manifest.test.ts:135-150` (add regression coverage for overflowing meter strings in `parseBeatsPerBar`). Callers in `src/server/server.ts:345,355`, `web/src/ChartView.tsx:143`, and `web/src/timeline-model.ts:146-148` require no changes.
- **Must preserve:** All 8 tests in `test/bar-grid.test.ts`, all tests in `test/set-manifest.test.ts`, `test/timeline.test.ts`, `test/bar-seek.test.ts`, and `test/song-meters.test.ts`.
- **Do not touch:** `src/shared/set-manifest.ts:53-59` (own `undefined` fields in `parseSetManifest`, verified safe across all callers in Attack 3) and `web/src/ChartView.tsx:143` (`meterOf`, verified equivalent in Attack 3).
- **Proof:** `node docs/reviews/setlist-controller-405/repro/bar-grid-zero-meter.mjs` exits 1 on `HEAD` (`RangeError: Invalid array length` and `beat: NaN, bar: Infinity`) and must exit 0 after the fix, alongside `pnpm exec vitest run test/bar-grid.test.ts test/set-manifest.test.ts`.

## Reviewed and Dismissed

- held: Attack 3 (`src/shared/set-manifest.ts` `parseSetManifest` own `undefined` properties and `web/src/ChartView.tsx` `meterOf`) - `parseSetManifest` now attaches own `undefined` keys for omitted `meter`, `chartKey`, and `chartText`, but every in-process consumer (`src/server/set-manifest.ts`, `src/server/charts.ts`, `src/server/song-timings.ts`, `src/shared/set-manifest.ts`) reads properties directly or tests `=== undefined`, `/api/charts` serializes with `JSON.stringify` (stripping `undefined` keys before the browser sees them), and `meterForSong(charts?.songs ?? [], name) ?? 4` matches the removed `beatsPerBar` helper for `null`, missing, and invalid meters.
- cleared: Attack 4 (`src/contract/test-set.ts:78-95`, `sectionAt` and `locatorLine`) - `sectionAt` held across boundaries (`-1` -> `'before Intro'`, `0` -> `'Intro'`, `52` -> `'after End'`); `locatorLine` emits a fifth beat in bar 5 for a synthetic beat `18`, but `git grep locatorLine` shows the only two callers (`src/contract/report.ts:119` and `src/contract/run.ts:339`) iterate `TEST_SET`, whose five times `[0, 16, 32, 48, 52]` are all multiples of `BEATS_PER_BAR = 4`, matching the function's documented precondition.
- held: Attack 5 (`src/shared/format-seconds.ts` and `src/server/atem.ts` recording timers/formatting) - `formatSeconds` matched the removed `clockTime` across negative, zero, fractional, minute, and hour rollovers (`nearest` and `up`); driving `atemTarget` through connect, >1 h recording (`1:01:05`), duplicate recording report (no duplicate timer), 2 s clock advance (`1:01:06`, `1:01:07`), stop, and 5 s post-stop advance produced exact indicators with zero leaked ticks.
- held: Attack 6 (`src/shared/spoken-cues.ts` `cueSlots`/`checkCueClips`/`songsOutOfOrder` and `src/shared/locator-flags.ts` removed `withLoopFlag`) - `cueSlots` ordered unsorted/duplicate songs, trimmed whitespace, kept `'2 - Verse'` in song 1 distinct from `'Verse'` in song 12, and omitted `Count Off`/`Pad`/`Pad Out`; `checkCueClips` reported exact missing/unused clips, and `git grep` confirmed zero remaining `.list` or `withLoopFlag` callers.
- held: Attack 7 (`src/shared/read-object.ts`, `src/shared/command.ts`, `src/shared/devices.ts`) - `readObject` and all five parsers (`parseCommand`, `parseDismissal`, `parseConnectionCommand`, `parseDeviceCommand`, `parseHello`) returned valid parsed payloads for well-formed objects and `null` without throwing for `[]`, `null`, primitives, invalid JSON, `Symbol()`, and throwing `toString()`.
- held: Attack 8 (`src/server/always-online.ts`, `src/server/charts.ts`, `src/server/power.ts`) - `alwaysOnlineTarget` ignored `changed()` before `start()`, reported `'online'` on `start()`, forwarded `changed()` to `report.fileChanged()`, and kept `cue`, `runButton`, and `stop` as safe no-ops.
- held: Attack 9 (`src/server/pedal.ts` and `src/server/midi-input.ts` after removing `onSource`) - `startPedal` ignored empty byte arrays `[]`, ignored unconfigured sources, updated `monitor` before invoking `onAction` for the configured source, and fired no actions when `source` was `null`.
- held: Attack 10 (`src/server/connections.ts` `set()` dedup and unified `pick`) - repeat identical `pick` reports did not fire `onChange`, an `anyTime: true` pick ran while offline and with no set, an `anyTime: false` pick was dropped while offline, and transitioning from `moved` to `by-hand` cleared `movedTo`.
- held: Attack 11 (`src/server/connections-config.ts`, `src/check-config/main.ts`, `src/server/flags.ts`, `src/server/server.ts`, `src/fake-live/fake-live.ts`) - `loadConnectionsConfig` on a file lacking `"targets"` with an invalid `"features"` block still exposed the flag problem through `loaded.flags.status().problems` without `.features`; `pnpm check:config` passed; live HTTP requests to `startServer` returned `200`/`200`/`405` for `GET`/`HEAD`/`POST` `/api/setup`, `200`/`405` for `GET`/`POST` `/api/charts`, and `400`/`405` for `GET`/`POST` `/%E0%A4%A`.
- held: Attack 12 (`src/server/playback-controller.ts`, `src/server/eos.ts`, `src/server/propresenter.ts`, `src/contract/run.ts`, `src/server/cues.ts`, `src/server/fade-out.ts`, and comment-cut promises) - `startPlaybackController` in 6/8 produced `{ song: 1, section: 0, next: 1, bar: 2, bars: 4, fraction: 0.375 }` and jumped `[1, 0]` on `next`/`previous`; full `pnpm test` (156 files, 4159 passed) and `pnpm test:contract` (7 files, 34 passed) passed; `git diff 30e09179..95988fff` touched only comment and blank lines, every removed version/date/issue citation (`12.4.16`, `2026-12-03`, `setlist-controller#13/#33/#95/#97/#195/#561/#578/#579`, `setlist-controller-archive#619`) still exists elsewhere in the codebase, and `pnpm check:private --range origin/main..HEAD` exited 0.

## Verdict

**Ready to merge with follow-ups: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW.** No merge blockers; both Confirmed Issues (1: `src/server/log-stamps.ts` dropped write callback with an encoding argument; 2: `src/shared/bar-grid.ts` unguarded `songBeatsPerBar` and `src/shared/set-manifest.ts` overflowing `parseBeatsPerBar`) are LOW follow-ups with no current production user path.
