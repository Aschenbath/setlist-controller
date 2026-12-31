# Pre-PR review: setlist-controller#438 Make the cuts that waited on a decision

**Branch:** `setlist-controller-438-decided-cuts` vs `origin/main` (merge-base `eab429265d8e2dbbb4168d4712b26c40786263c6`, Merge pull request #436 from nick-vogel/setlist-controller-415-browser-specs)
**Reviewed at:** HEAD `2bddabdb5a6bd9f4b324087f1da123036cc1bb13` (setlist-controller#438 Need Node 24.2, so import.meta.main tells when the set builder is run), 0 uncommitted files, 0 untracked files, 11 files total (11 modified), +37 / -353
**Reviewed against:** `nick-vogel/setlist-controller#438`, parent `nick-vogel/setlist-controller#401`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `docs/merge-rules.md`, and global rules (`tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `leave-the-code-better`, `nearest-in-repo-precedent`, `test-every-fallback-path`, `comments-must-be-load-bearing`, `card-is-one-link`). Fresh review (`--fresh`), no prior review doc or separate plan.
**Date:** 2026-12-30
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Scope, git hygiene, and commit metadata | Checked local refs, merge-base `eab42926`, all 6 commits (`129ccf06`, `bad33e77`, `63bfb870`, `83435203`, `e3e32b99`, `2bddabdb`), `git status --porcelain`, `git diff --check eab42926`, commit authors/committers, and `#54`/`#56`/`#189`/`#98` states via `gh issue view` | Clean tree, 11 files (+37 / -353), zero whitespace errors, all 6 commits use Nick's GitHub noreply address, and `#54`, `#56`, `#189`, `#98` are all `CLOSED`. |
| Lint | `pnpm lint` | Pass (exit 0) |
| Type check | `pnpm typecheck` | Pass (exit 0) |
| Config check | `pnpm check:config` | Pass (`connections-production.json`, `connections-dev.json`, `pedal.json`) |
| Private terms check | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` | Pass (exit 0 on both) |
| Default unit and integration suite | `pnpm test` | Pass: 155 files passed, 3,581 passed, 6 skipped (3,587 total) |
| Scripts suite | `pnpm test:scripts` | Pass: 2 files passed, 74 passed (52 in `test/eos-recording-scripts.test.ts`, 22 in `test/install-launcher-scripts.test.ts`) |
| Build-set skill quotes check | `pnpm exec vitest run test/build-set-skill-quotes.test.ts` | Pass: 165 passed |
| Web build | `pnpm build` | Pass (`dist/web` built cleanly in 81 ms) |
| Playwright browser specs (affected) | `pnpm exec playwright test e2e/stage-status.spec.ts` and `pnpm exec playwright test e2e/messages.spec.ts` (WebKit iPad + Chromium Android) | Pass: `e2e/stage-status.spec.ts` 8/8 passed (including the 2 new `border-bottom-color` checks); `e2e/messages.spec.ts` 32/32 passed |
| `import.meta.main` runtime & type check | Ran a temporary Node `v26.3.0` probe (direct, symlinked, imported), invoked `node src/set-builder/main.ts --bogus`, and read `node_modules/@types/node/module.d.ts:639-660` | `ImportMeta.main: boolean` (`@since v24.2.0`); `true` on direct and symlinked execution, `false` when imported; CLI exits 2 with usage text on unknown flag. |
| Base-checkout test oracle (Phase 4.5) | Not run via `git worktree add` (prohibited in non-Claude review runs). Verified statically against `git show eab42926:web/src/styles.css` and `git show eab42926:web/src/StageStatusLine.tsx` | At `$BASE`, `.stage-status.sticky` (specificity `0,2,0`) overrode `.stage-status-live-lost` and `.stage-status-server-lost` (`0,1,0`) with `border-bottom: 1px solid #333`, so both new `border-bottom-color` assertions in `e2e/stage-status.spec.ts` fail at `$BASE` and pass at `HEAD`. |
| Contract suite, full skill suite, and full Playwright suite | Not run: no contract, skill-trace, or non-status-line browser behaviour was touched (`pnpm test:contract`, remaining `pnpm test:skill` files, remaining `e2e/*.spec.ts`) | Not run (out of changed surface; `e2e/stage-status.spec.ts`, `e2e/messages.spec.ts`, and `test/build-set-skill-quotes.test.ts` covered the touched seams). |

**Overall:** Five of the six acceptance criteria hold cleanly: the stage status line has one style and colours its bottom border on lost connections, `AGENTS.md` drops the closed production-flip block, `.claude/rules/public-repository.md` drops the repeated script notes while keeping every instruction, `test:e2e:fast` is gone with zero remaining references, and Node 24.2 with `import.meta.main` works across direct, symlinked, and imported runs. However, `bad33e77` left the Eos recording-script fixture-file cut half-done in `test/eos-recording-scripts.test.ts`: five inline `packets(out, ...)` assertions on written fixture JSON files, 22 `readdir(out)` file-list assertions, and the 60-line committed-fixture seeding scaffolding (plus its now-false comment) all survived. Finish that cut and clean up one stale comment before opening the PR.

## Confirmed Issues

### 1. Fixture-file assertions and pre-seeding scaffolding left behind in `test/eos-recording-scripts.test.ts` — MEDIUM
- **Location:** `test/eos-recording-scripts.test.ts:160-165`, `test/eos-recording-scripts.test.ts:365-367`, `test/eos-recording-scripts.test.ts:632-641`, `test/eos-recording-scripts.test.ts:668-670`, `test/eos-recording-scripts.test.ts:741`, `test/eos-recording-scripts.test.ts:856-857`, plus fixture-seeding and `readdir(out)` checks at `:73-96`, `:204`, `:211-271`, `:323`, `:336`, `:346`, `:377-379`, `:392`, `:504`, `:531`, `:539`, `:582`, `:592`, `:623`, `:685`, `:696`, `:704`, `:758`, `:769`, `:777`, `:873`, `:889`, `:916`, `:924`
- **Attribution:** Pre-existing, exposed by partial removal in `bad33e77` (`setlist-controller#438 Cut the tests of the files the Eos recording script writes`). `git show eab42926:test/eos-recording-scripts.test.ts | grep -nE 'async function packets|seededWithCommittedBut'` shows `packets()` (`:230`) and `seededWithCommittedBut()` (`:368`) on `$BASE`; `bad33e77` cut the standalone `writes exactly its N files` and `records each scenario` tests, leaving these inline assertions, seeding helpers, and the now-false comment at `:261-262` behind.
- **Real-world trigger:** Acceptance criterion 1 of `setlist-controller#438` requires that tests of the fixture files the Eos recording script writes are gone while tests of commands sent to a show and stops that protect one stay (`whole-surface-of-a-change`, `leave-the-code-better`, `comments-must-be-load-bearing`). Any contributor editing `scripts/eos/record-eos-fixtures.py`'s output format or fixture filenames still trips fixture-file assertions in 4 of the 7 modes, every `pnpm test:scripts` run still copies 12 to 44 real fixture JSON files per test into `dist/`, and the comment on `seededWithCommittedBut` (`:261-262`) now makes a false claim that tests verify other committed fixtures were left untouched.

**Evidence** — `test/eos-recording-scripts.test.ts:261-268` and `test/eos-recording-scripts.test.ts:365-367`:
```ts
// An output folder under dist/ holding a copy of every committed Eos fixture but `own`, the files the run under test
// writes, so a test sees both what the run writes and that it leaves every other committed fixture as it was.
async function seededWithCommittedBut(own: string[]): Promise<string> {
  const out = await emptyOutput();
  const others = COMMITTED.filter((name) => !own.includes(name));
  await Promise.all(others.map((name) => cp(join(FIXTURES, `${name}.json`), join(out, `${name}.json`))));
  return out;
}
```
```ts
    expect(await packets(out, 'cuelist-properties-wrap-on')).toEqual([['app->eos', '/eos/get/cuelist/1', []]]);
    expect(await packets(out, 'go-last-cue-wrap')).toEqual([['app->eos', '/eos/cues/1/fire', []]]);
    expect(await packets(out, 'back-first-cue-wrap')).toEqual([['app->eos', '/eos/cues/1/stop', []]]);
```

**Failure mode** — `bad33e77` removed the separate `records each scenario...` tests from `--edge-cases`, `--before-wrap`, and `--lights`, and all seven `writes exactly its N files, and leaves every committed fixture as it was` tests, but missed the same assertions where they lived inside the staying wire and stop tests:
1. Five inline `packets(out, ...)` calls (`--wrap:365-367`, `--lights:632-641`, `--lights-confirm-off:668-670`, `--lights-again:741`, `--lights-chain:856-857`) still parse written `.json` fixture files and assert both their JSON schema (`['scenario', 'description', 'eos_version', 'transport', 'packets']`, `written.scenario === name`) and recorded packet contents, duplicating `wire` checks or asserting fixture cleanup exclusions (`[DELETE]`) that `bad33e77` already cut from `--lights` (`cue-copy-to`).
2. Twenty-two `readdir(out)` checks across the stop tests still assert which `.json` fixture files were written to `out`, even though every stop test already verifies the stop via `exit` and `wire` (and half of the `--lights`, `--lights-again`, and `--lights-chain` stop tests already omitted `readdir(out)`). Those 22 checks are the only remaining reason the suite keeps 60 lines of committed-fixture filename lists (`FIXTURES`, `RECORDED`, `EDGE_CASES`, `BEFORE_WRAP`, `WRAP`, `AT_KEYPAD`, `LIGHTS`, `CONFIRM_OFF`, `AGAIN`, `CHAIN`, `COMMITTED`, `*_OTHERS`, `files`) and copies ~1,700 fixture JSON files into `dist/` via `seededWithRecorded()` and `seededWithCommittedBut()` on every run, even though `scripts/eos/record-eos-fixtures.py` never reads from `out`.
3. Because every `before = await Promise.all(...readFile...)` check is gone, the comment at `:261-262` (`"and that it leaves every other committed fixture as it was"`) is no longer true.

**Recommended fix** — Remove the five remaining `packets(out, ...)` assertions and the `packets` helper, remove the 22 `readdir(out)` file-list assertions along with the committed-fixture lists and seeding helpers (`seededWithRecorded`, `seededWithCommittedBut`, `files`), pass `emptyOutput()` to every mode, and preserve the two staying command/stop checks that relied on `packets`/`readdir` with direct `wire` assertions:
- In `--edge-cases` (`:197-205`), add `expect(result.wire.slice(-2)).toEqual([[0, '/eos/newcmd', ['Go_To_Cue 1 / 0 Time 0#']], [0, 'closed']]);` before removing the `readdir(out)` line, and update its name (and `:316`, `:370`, `:680`) to drop "records nothing".
- In `--lights` (`:626-642`, `waits for the saved event when it comes after the keys`), destructure `{ wire, exit }` and assert `expect(exit).toBeNull();` and `expect(wire.slice(-6)).toEqual([[0, '/eos/key/shift', [0]], PATH, [0, 'closed'], ['opened', 1], [1, '/eos/get/show/path', []], [1, 'closed']]);` in place of `packets(out, 'show-save')`.
- Drop the unused `written` field from `--before-wrap`'s `it.for` table (`:311-315`), unused `out` destructurings in the stop tests, and the unused `cp` and `readdir` imports from `node:fs/promises` (`:2`). Keep `readFile` and `sentHex()` (`:443-446`) for `it('sends a key and a colour as floats')` (`:648-652`).

**Remediation brief**
- **Design intent:** `test/eos-recording-scripts.test.ts` runs `scripts/eos/record-eos-fixtures.py` against an in-process Python `FakeSocket` and records every opened connection, sent OSC packet, and close in `wire`, plus any `SystemExit` reason in `exit`. `record-eos-fixtures.py` only writes JSON files to `args.out` and never reads from `args.out`. Under `setlist-controller#438`, this file tests only the OSC commands sent to a show (including float32 wire encoding) and the safety stops that protect a show, not the fixture files written to `out`.
- **Full surface:**
  - `test/eos-recording-scripts.test.ts:2` — drop `cp` and `readdir` from the `node:fs/promises` import (keep `mkdir`, `mkdtemp`, `readFile`, `rm`).
  - `test/eos-recording-scripts.test.ts:73-96` — delete `FIXTURES`, `RECORDED`, `EDGE_CASES`, and `seededWithRecorded`.
  - `test/eos-recording-scripts.test.ts:160-165` — delete `packets()`.
  - `test/eos-recording-scripts.test.ts:174, 198, 275, 317, 327, 340, 352, 371, 383, 466, 659, 715, 752, 818` — replace `seededWithRecorded()` and `seededWithCommittedBut(...)` with `emptyOutput()`.
  - `test/eos-recording-scripts.test.ts:197-205` — tighten the `--edge-cases` park-rejection stop test with `expect(result.wire.slice(-2)).toEqual([[0, '/eos/newcmd', ['Go_To_Cue 1 / 0 Time 0#']], [0, 'closed']]);`, remove `:204` (`readdir(out)`), and drop "and records nothing after it" from the test name.
  - `test/eos-recording-scripts.test.ts:211-268, 271, 469, 657, 713, 811` — delete `BEFORE_WRAP`, `WRAP`, `AT_KEYPAD`, `LIGHTS`, `CONFIRM_OFF`, `AGAIN`, `CHAIN`, `COMMITTED`, `LIGHTS_OTHERS`, `CONFIRM_OFF_OTHERS`, `BEFORE_WRAP_OTHERS`, `WRAP_OTHERS`, `seededWithCommittedBut` (and its stale comment at `:261-262`), `files`, and the local `others` aliases.
  - `test/eos-recording-scripts.test.ts:311-316` — drop the unused `written` field from `--before-wrap`'s `it.for` table and update the test names at `:316`, `:370`, `:680` to drop "and records nothing".
  - `test/eos-recording-scripts.test.ts:365-367, 632-641, 668-670, 741, 856-857` — delete the 5 surviving `packets(out, ...)` assertions; at `:626-642`, assert `wire.slice(-6)` completes the save sequence after Shift up.
  - `test/eos-recording-scripts.test.ts:323, 336, 346, 377-379, 392, 504, 531, 539, 582, 592, 623, 685, 696, 704, 758, 769, 777, 873, 889, 916, 924` — delete the remaining `readdir(out)` assertions and clean up any now-unused `out` destructurings (`:500, :525, :536, :578, :586, :618, :664, :681, :690, :700, :739, :763, :773, :852, :868, :885, :910, :920`).
- **Must preserve:**
  - All 52 staying tests in `test/eos-recording-scripts.test.ts` (`eososc` encoding tests, every `wire` command-order test, every safety-stop test across `--edge-cases`, `--before-wrap`, `--wrap`, `--lights`, `--lights-confirm-off`, `--lights-again`, `--lights-chain`, and `it('sends a key and a colour as floats')` at `:648-652` using `sentHex()` at `:443-446`).
  - `emptyOutput()` and `afterEach` cleanup of `dist/eos-recording-*` so no test writes into `test/fixtures/eos/`.
  - `pnpm lint`, `pnpm typecheck`, and `pnpm test:scripts` green.
- **Do not touch:** `sentHex()` (`:443-446`) and `it('sends a key and a colour as floats')` (`:648-652`), which verify the OSC float32 wire encoding of commands sent to Eos (see Reviewed and Dismissed below).
- **Proof:** Confirm zero remaining fixture-file assertions or seeding scaffolding with `grep -nE 'packets\(|readdir\(|seededWith|COMMITTED|_OTHERS' test/eos-recording-scripts.test.ts` (currently returns 57 lines; must return 0), then verify `pnpm lint && pnpm typecheck && pnpm test:scripts` passes with all 52 tests in `test/eos-recording-scripts.test.ts` and 22 in `test/install-launcher-scripts.test.ts`.

### 2. Comment hygiene — LOW (aggregated)
- `test/eos-recording-scripts.test.ts:108` — `// read, so a 1 s wait still reads the socket, and the 900 s wait for a fire by hand runs out at once.` → `// read, so a 1 s wait still reads the socket.` (both `fire-by-hand` and the no-flag test were removed in `bad33e77`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`sentHex()` and `it('sends a key and a colour as floats')` in `test/eos-recording-scripts.test.ts:443-446, 648-652`** — Tests that `/eos/key/shift` and `/eos/chan/1/param/red/green/blue` are sent on the wire as OSC float32 rather than int32 (`wire` decodes JSON numbers without distinguishing int vs float). It tests the commands sent to a show, not fixture formatting, so it stays.
- **`.node-version` remaining `24` while `package.json` requires `>=24.2`** — `actions/setup-node` resolves `24` to the latest `24.x` release (`>=24.2`), whereas changing `.node-version` to `24.2` would pin CI to an older `24.2.x` minor. Keeping `24` is right.
- **`.claude/rules/public-repository.md:42-43` pointing to `scripts/check-private-terms.mjs` for "what it reads and what it allows"** — Every instruction from the previous text stayed (`v1.2.3.4`, extending allowed values only when an example address cannot prove the same thing, never committing or quoting terms, running `--range origin/main..HEAD` before push and `--stdin` on PRs, adding newly found names to the list). Line 8 of `scripts/check-private-terms.mjs` names `allowedIPv4 and allowedIPv6 below`, so the pointer resolves cleanly without circularity.
- **Pre-existing `stylesheet.value` tests in `test/stage-status.test.ts:186-206`** — Commit `129ccf06` only removed `'sticky'` from two existing `Element` fixtures; those two stylesheet assertions were deliberately kept in `0e4608b0` (`setlist-controller#409`), and the new border-colour assertions were properly added to `e2e/stage-status.spec.ts` as real computed CSS (`toHaveCSS`).
- **Live-lost border colour `#e5484d` vs text colour `#ff6369` (`web/src/styles.css:162-170`, `e2e/stage-status.spec.ts:101-102`)** — Matches `.now-playing.live-lost` (`border: 2px solid #e5484d`) and `.live-lost-title` (`color: #ff6369`) in `web/src/styles.css:750-771`, which were already the existing `.stage-status-live-lost` colours before `.stage-status.sticky` masked the border colour.
- **Other CLI entrypoints for `import.meta.main`** — `git grep` across `src/` and `scripts/` confirmed `src/set-builder/main.ts` was the only file with a custom `isDirectEntry` / `process.argv[1]` direct-entry guard.
- **References to `test:e2e:fast` and "What stays as it is" scope items** — Zero references to `test:e2e:fast` remain anywhere in the repo, and neither `e2e/webkit-without-window-animations.sh` nor the launcher scripts' clean-up of old installs were touched.

## Minor / nits

- `test/stage-status.test.ts:206` has a pre-existing blank line right before the closing `});`.

## Test quality

- Tests added: 0 new test cases; 2 assertions added to existing Playwright tests in `e2e/stage-status.spec.ts` (`:101`, `:119`), 2 class fixtures updated in `test/stage-status.test.ts` (`:188`, `:202`), and 14 tests deleted from `test/eos-recording-scripts.test.ts`.
- Base-checkout oracle: not executed via `git worktree add` (prohibited for non-Claude runs); verified statically against `git show eab42926:web/src/styles.css` and `StageStatusLine.tsx` that both new `border-bottom-color` assertions in `e2e/stage-status.spec.ts` fail at `$BASE` (`rgb(51, 51, 51)` from `.stage-status.sticky`) and pass at `HEAD` (`rgb(229, 72, 77)` and `rgb(240, 180, 41)`).
- Tautology and removal-test shapes found: 0 in the added assertions (both observe real browser computed styles via `toHaveCSS`).
- Coverage note: Finding 1 above covers the leftover fixture-file assertions and seeding scaffolding in `test/eos-recording-scripts.test.ts`.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm check:private --range origin/main..HEAD`, `pnpm test` (155 files, 3,581 passed, 6 skipped), `pnpm test:scripts` (74 passed), `test/build-set-skill-quotes.test.ts` (165 passed), `pnpm build`, `e2e/stage-status.spec.ts` (8 passed), and `e2e/messages.spec.ts` (32 passed) are all green at `2bddabdb`. Re-run `pnpm lint`, `pnpm typecheck`, `pnpm test:scripts`, and `pnpm check:private --range origin/main..HEAD` after remediating Finding 1.
- **Commit hygiene:** Clean working tree at review time; all 6 commit subjects follow `setlist-controller#438 <imperative>` and use Nick's GitHub noreply address.
- **Likely reviewer asks:** Why `packets(out, ...)`, `readdir(out)`, and `seededWithCommittedBut()` stayed in `test/eos-recording-scripts.test.ts` after cutting the fixture-file tests (addressed by Finding 1).

## Verdict

**Not ready to open a PR.** Remediate Finding 1 (MEDIUM) in `test/eos-recording-scripts.test.ts` (and sweep Finding 2's one-line comment cleanup alongside it), then re-run `pnpm lint`, `pnpm typecheck`, `pnpm test:scripts`, and `pnpm check:private --range origin/main..HEAD`.

## Remediation — 2026-12-30

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `b8fa1235` the staying recording tests still read the files the script writes | red→green: the brief's `grep` gives 57 lines before and 0 after; `pnpm test:scripts` passes 74 tests, as before. A script that sends a cue fire after a rejected command line turns the `--edge-cases` stop test red, and one that never releases Shift turns the late saved event test red. | 0 | proved by execution |
| 2 (LOW) | `b8fa1235`, with finding 1 | the clause on the 900 s wait is gone | 0 | read |

## Approach decisions

- The recording suite reads only what is sent and why a run stops, from `wire` and `exit`, as the staying stop tests already did. `sentHex` still reads two written files, for the float encoding of a key and a colour.
