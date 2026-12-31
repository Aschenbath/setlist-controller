# Pre-PR review: setlist-controller#438 Decided cuts (adversarial)

**Branch:** `setlist-controller-438-decided-cuts` vs `origin/main` (merge-base `eab429265d8e2dbbb4168d4712b26c40786263c6`, Merge pull request #436 from nick-vogel/setlist-controller-415-browser-specs)  
**Reviewed at:** HEAD `186dacb4ed4f08d6e1e0c8d0a3afa5fc7d373f73` (setlist-controller#438 pre-PR review 2), clean at start, 13 files total, +277 / −532  
**Reviewed against:** #438, the test retention rule in #401, AGENTS.md, `testing`, `public-repository`, `whole-surface-of-a-change` and `tests-can-go-red`  
**Date:** 2026-12-30  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Checkout | Checked origin, local instructions, review source, branch, merge-base and status. | Correct checkout for #438. No project branch precedes HEAD. |
| Surface | Compared all 13 paths. The two prior review records count in the diff only. | Rules and docs +11/−27, prior reviews +197/−0, package and builder +3/−14, Eos tests +56/−469, stage and its tests +10/−22. |
| Static checks | Ran `pnpm lint`, `pnpm typecheck`, `pnpm check:config` and `pnpm check:private --range origin/main..HEAD`. | Passed. |
| Default suite | Ran `pnpm test` on Node v26.3.0. | 3,581 passed, 6 skipped. |
| Other suites | Ran `pnpm test:scripts`, `pnpm test:contract` and `pnpm test:skill`. | 74, 29 and 305 passed respectively. |
| Browser suite | Ran `pnpm test:e2e`, including the build. | Build passed. 277 passed, 1 skipped. |
| A. Minimum runtime | Built a one-song set, listed the library and passed a bad flag on v24.2.0. Compared the base entry and a newer runtime. | Broke, finding 1. |
| B. Default recording | Changed the opening cue and separately sent Go while waiting for the operator in temporary copies. Ran the base and HEAD tests for each. | Broke, finding 2. |
| C. Follow race | Doubled the delay between the two fires without changing their order. | Broke, finding 3. |
| D. Rejected commands | Sent an extra fire after a rejection, preserving the original rejection reason. | Held. Seven HEAD cases failed on the altered wire, including the edge-case park at line 172. |
| E. Output files | Changed only the recorder's output extension. | Broke, finding 4. |
| F. Imports and paths | Imported two module URLs concurrently with the entry path in argv. Launched through a symlink containing spaces, Unicode and a hash. | Held for imports. Both exports were functions and neither ran the command. The symlink followed the same runtime split as A. |
| G. Live loss | Compared the computed message and bottom border on a leader page after Live stopped. | Broke, finding 5. |
| H. Server loss | Dropped the proxy after Live loss on the same page. | Held. Both engines switched to matching amber. |
| I. Single style | Traced every caller and ran the stage specs across scrolling, timeline overlap and section changes. | Held. Only the leader renders the line, pinned above the timeline. |
| J. Public rule and flip | Compared the removed text against the checker header and merge rules, checked the commit range and the new proofs on stdin. | Held. Push and PR checks, exceptions and private-list handling remain. Only the retired flip instructions disappeared. |
| K. Script removal | Searched tracked callers outside the review archive and ran the retained browser script. | Held. No caller of the fast script remains. |
| L. Exclusions | Compared the launcher scripts and the WebKit launch test to base. Ran the install tests and the hundred-page case. | Held. Neither exclusion changed. |

**Overall:** A normal green run on a recent Node misses a silent failure at the advertised minimum. Three changes to Eos commands that the base tests caught now pass. The recorder itself was unchanged. All recorder probes used fake sockets in temporary directories.

## Confirmed Issues

### 1. The set builder reports success without building a set on Node 24.2.0 (HIGH)

- **Location:** `src/set-builder/main.ts:1015-1018`, `package.json:8,26`.
- **Attribution:** Introduced. `git show` at the merge-base shows a real-path check at lines 1016-1025. `git log -S'import.meta.main'` points to `2bddabdb` (setlist-controller#438 Need Node 24.2, so import.meta.main tells when the set builder is run).
- **Real-world trigger:** A person following `README.md:7` or `docs/install.md:5` installs the minimum release and runs `pnpm build-set`. A script checking the exit code sees success and can continue with an older set.

**Evidence**

```ts
if (import.meta.main) {
  const result = await runBuildSetCli(process.argv.slice(2), { onStdout: console.log, onStderr: console.error });
  process.exitCode = result.code;
}
```

**Failure mode**

[Node's ESM reference](https://nodejs.org/api/esm.html#importmetamain) lists v24.2.0. On the checksum-verified macOS arm64 release, a directly executed TypeScript probe returned false and a JavaScript module returned true. The base entry created the set and manifest on that runtime. HEAD exited 0 with zero summary bytes, no set and no manifest. Even `--bogus` returned 0 without usage. HEAD built both files on v26.3.0. The invalid argument returned 2 on v24.16.0 and v26.3.0.

**Recommended fix**

Keep the promised minimum. Put the guarded executable in a thin `.mjs` entry that imports the TypeScript command and forwards its output and exit code. Point the package script and direct executable test at that entry. Exercise the actual minimum in a subprocess smoke check. This moves the direct executable path, so explicitly document that change and retain a working direct invocation.

**Remediation brief**

- **Design intent:** Every CLI mode enters the same parser exactly once. Importing the parser for in-process use must stay silent. An import or build failure must still reach the caller with a nonzero status.
- **Full surface:** `package.json:26`, `src/set-builder/main.ts:1015-1018`, a sibling JavaScript entry and `test/set-builder-command.test.ts:449-452,545-556`. The in-process caller at `test/set-builder-harness.ts:11,92` and usage extraction at `test/build-set-skill-quotes.test.ts:320-321` need the TypeScript module to stay in place. CI selects the major through `.github/workflows/ci.yml:49`, so its normal run does not establish minimum support.
- **Must preserve:** Direct working-directory resolution, pnpm's working directory, streamed output, exit codes 0/1/2, all modes, successful set and manifest creation, and the import behavior in F. Run the command and skill suites.
- **Do not touch:** The set format, matching, show creation or launcher. Do not silence a failed import or add a second invocation on retry.
- **Proof:** `sh docs/reviews/setlist-controller-438/repro/set-builder.sh` downloads the official binary in a temporary directory, verifies it and exercises the package command. It exits 1 here and must exit 0 after repair.

### 2. The default recorder can send the wrong cue or fire during a manual wait without failing a test (MEDIUM)

- **Location:** `test/eos-recording-scripts.test.ts:84-135,790`, where the shared driver remains but the no-flag cases are gone.
- **Attribution:** Introduced. The base socket rejected every send during the manual wait at line 93. Lines 1193-1195 checked the timeout, connection count and opening command. Both `git log -S'with no flag'` and `git log -S'the fire-by-hand scenario sends nothing'` lead to `bad33e77` (setlist-controller#438 Cut the tests of the files the Eos recording script writes).
- **Real-world trigger:** Someone edits the default sequence documented at `test/fixtures/eos/README.md:6`. The script should park on the last cue, then eventually wait for the operator. An extra Go there would move the show.

**Evidence**

```ts
expect(result.wire.filter((x) => x[0] === 'opened')).toEqual([['opened', 0]]);
expect(result.wire[1]).toEqual([0, '/eos/newcmd', ['Go_To_Cue 1 / 8 Time 0#']]);
```

**Failure mode**

Changing only the opening park to cue 7 failed one base case. Independently sending Go at the start of the manual wait failed two base cases. All 52 HEAD recorder tests passed for each change. This is lost protection under #438, with no claim that the unmodified recorder sends either command today.

**Recommended fix**

Use `record([out], [[]])` with `emptyOutput()`. Check one connection, the opening park, the final pair of stops followed by close with no intervening send, and the no-fire exit. Keep the test independent of fixture contents. Include a successful manual fire with the same no-send guarantee if the wait is exercised separately.

**Remediation brief**

- **Design intent:** The default sequence finishes with a passive manual observation. The first park and that silence are commands and stops covered by the ticket.
- **Full surface:** Use the fake connection and clock at `test/eos-recording-scripts.test.ts:19-24,84-133`. Exercise `scripts/eos/record-eos-fixtures.py:93-102,126-143,595-597`. The other modes bypass the default branch.
- **Must preserve:** `pnpm test:scripts` stays separate, uses no console hardware, removes temporary output after each test and checks rejection and cleanup independently. Timeout must still stop the run and close the socket.
- **Do not touch:** The recorder, fixture files or the rejection checks exercised in D.
- **Proof:** Run `sh docs/reviews/setlist-controller-438/repro/recorder.sh park` and `sh docs/reviews/setlist-controller-438/repro/recorder.sh manual`. Both exit 1 because HEAD misses the change. Both must exit 0 with the altered command caught.

### 3. The follow test no longer checks when the second cue fires (MEDIUM)

- **Location:** `test/eos-recording-scripts.test.ts:183-220`.
- **Attribution:** Introduced. The merge-base at lines 462-471 measured the gap. `git log -S'fires the follow target'` identifies the same `bad33e77` cut as finding 2.
- **Real-world trigger:** A change to the wait in the documented `--before-wrap` run moves the second command past the follow. This invalidates the race described at `test/fixtures/eos/README.md:141` even though the packet order is unchanged.

**Evidence**

```ts
newcmd('Cue 99 / 1 Follow 1#'),
[0, '/eos/cue/99/1/fire', []],
[0, '/eos/cue/99/2/fire', []],
```

**Failure mode**

Changing the one-second wait to two seconds yielded 2,500 ms on the stepping clock. The base failed its 1,500 ms upper bound. All 52 HEAD cases passed.

**Recommended fix**

Record the existing fake clock's current value at each send without advancing it. Compare the times of the two cue fires in the existing sequence test. Keep the base bounds of more than 1,000 and at most 1,500 ms for this clock.

**Remediation brief**

- **Design intent:** The second fire should race the automatic follow. The fake clock advances by a quarter second on each read, including reads around a wait.
- **Full surface:** `test/eos-recording-scripts.test.ts:90-96,107-110,123-132,186-219`. Share one clock instance between the driver and socket and return timing separately from the existing wire tuples. The production steps are at `scripts/eos/record-eos-fixtures.py:212-221`.
- **Must preserve:** The full wire sequence including cleanup, the existing clock cadence, and the early rejection cases. A missing fire must fail the timing assertion. Keep `pnpm test:scripts` free of wall-clock waits.
- **Do not touch:** The real clock, the script's delay or the wire tuple consumers in D.
- **Proof:** `sh docs/reviews/setlist-controller-438/repro/recorder.sh follow` exits 1 here and must exit 0 when the late send is caught.

### 4. The float check still requires two fixture files (LOW)

- **Location:** `test/eos-recording-scripts.test.ts:341-345,365-366,529-536`.
- **Attribution:** Pre-existing, untouched. The base has the same reader at lines 614-617 and uses it at 874-875. `git log -S'async function sentHex'` returns no commit in this range. The branch removed the other file checks.
- **Real-world trigger:** Renaming a recording breaks the command test even if the OSC bytes stay identical. The effect is limited to the test suite.

**Evidence**

```ts
const written = JSON.parse(await readFile(join(out, `${name}.json`), 'utf8')) as { packets: { address: string; hex: string }[] };
```

**Failure mode**

Changing only the output extension broke 29 base cases and exactly one HEAD case. The latter failed opening `show-save.json` before it could check the Shift packet. The colour check also relies on `colour-set.json`.

**Recommended fix**

Capture the first payload hex per address from `data[4:]` in the fake socket and compare those bytes to the existing expectations. The decoded numbers alone cannot distinguish integer and float arguments.

**Remediation brief**

- **Design intent:** The test protects the command encoding. The recorder's filenames and serialization should play no part.
- **Full surface:** `test/eos-recording-scripts.test.ts:2,90-96,107-110,131-132,341-345,365-366,529-536`. Drop the unused file reader and returned output path after moving both assertions.
- **Must preserve:** Keep the length-prefix check, the first Shift down, all three colour channels, and the existing reply and rejection behavior. A missing packet must fail the check. Keep the scratch output directory for the script.
- **Do not touch:** Production encoding, real fixtures or the stop checks in D.
- **Proof:** `sh docs/reviews/setlist-controller-438/repro/recorder.sh files` exits 1 here. It must exit 0 with the renamed files and unchanged sends.

### 5. The Live warning border and message use different reds (LOW)

- **Location:** `web/src/styles.css:162-169`, `e2e/stage-status.spec.ts:101-102`.
- **Attribution:** Pre-existing, exposed. The base had both reds at lines 174-181 but the more specific sticky rule at 153-159 painted the border grey. `git log -S'.stage-status.sticky'` points to `129ccf06` (setlist-controller#438 Give the stage status line one style, so a lost connection colours its border).
- **Real-world trigger:** The leader loses Live while the server remains connected. The warning is legible. This is a shade difference under a literal reading of “the red of its text” in #438.

**Evidence**

```ts
await expect(statusLine(page)).toHaveCSS('border-bottom-color', 'rgb(229, 72, 77)');
await expect(statusLine(page).locator('.stage-status-message')).toHaveCSS('color', 'rgb(255, 99, 105)');
```

**Failure mode**

WebKit and Chromium both rendered those different values. The stage test explicitly expects the two shades used by the separate Now playing panel. Server loss on the same page produced matching amber in both browsers.

**Recommended fix**

Give only the stage line's Live warning border its message red. Have the browser check the rendered border against the rendered message while retaining the message colour check.

**Remediation brief**

- **Design intent:** The leader's single pinned line uses the warning text colour for the bottom edge. The panel has a separate border.
- **Full surface:** `web/src/styles.css:162-169` and `e2e/stage-status.spec.ts:99-102`. The only application caller is `web/src/App.tsx:321`, through `web/src/StageStatusLine.tsx:6-21`.
- **Must preserve:** The red message and dark background, the one-pixel edge, server priority and amber server-loss state, and the stage positioning and role tests in H and I.
- **Do not touch:** The panel at `web/src/styles.css:750-770` or the server styles at 151-159.
- **Proof:** `sh docs/reviews/setlist-controller-438/repro/stage.sh` fails on Live loss in both projects and must pass in both.

## Reviewed and Dismissed

- held: D. The forced extra fire after rejection failed the new edge-case assertion and six other wire assertions.
- held: F. Concurrent imports with a misleading argv stayed inert. The symlink showed no additional failure beyond A.
- held: H. Dropping the server during Live loss replaced the red message with a single amber status and a matching bottom edge.
- held: I. The stage specs exercised the pinned line while scrolling and changing section. No caller still supplies the removed prop.
- held: J. The range check passed. The rule still requires the private list to stay private, the two checks to run and new terms to be added. Static instructions have no concurrent state.
- held: K. The removed script had no remaining caller and the full browser command still ran both projects.
- held: L. The launch test and old-install cleanup stayed intact and ran in their respective suites.

## Verdict

0 CRITICAL, 1 HIGH, 2 MEDIUM, 2 LOW. Findings 1-3 block merge. Findings 4 and 5 are follow-ups.

## Remediation — 2026-12-30

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (HIGH) | `b94265a8` need Node 24.3 | red→green: `repro/set-builder.sh` on the lowest version, which is now 24.3.0: set, manifest and summary written, exit 2 with usage for `--bogus` | 0 | proved by execution |
| 2 (MEDIUM) | `c4e25f6e` check the default run | red→green: `repro/recorder.sh park` and `repro/recorder.sh manual` | 1 | proved by execution |
| 3 (MEDIUM) | `c4e25f6e` check the 1 s before the follow target | red→green: `repro/recorder.sh follow` | 2, back from `main` | proved by execution |
| 4 and 5 (LOW) | not fixed | in the end report | 0 | deferred |

## Approach decisions

- The lowest Node version moves to 24.3 in place of a JavaScript entry file. The point of #438 here is less code, and a new entry file would add a file and move the path people run. `import.meta.main` in a `.ts` entry is false on 24.2.0 and true on each 24.x release tried from 24.3.0 to 24.10.0, on 24.16.0 and on 26.3.0.
- CI keeps the newest 24, so the lowest version was run by hand, once.
- The time of each packet is returned beside `wire`, so the tests that read `wire` stay as they are.
