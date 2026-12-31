# Pre-PR review: setlist-controller#438 Make the cuts that waited on a decision

**Branch:** `setlist-controller-438-decided-cuts` vs `origin/main` (merge-base `eab429265d8e2dbbb4168d4712b26c40786263c6`, Merge pull request #436 from nick-vogel/setlist-controller-415-browser-specs)
**Reviewed at:** HEAD `01ee77a98c697e5c11199b6e4c287dd42e71e3a3` (setlist-controller#438 pre-PR review 1 closure), 0 uncommitted files, 0 untracked files; full branch diff is 12 files (+209 / -532)
**Delta under review:** Re-check of [pre-PR review 1](pre-pr-review-1.md). One fix commit after `f5a4bbbef691759f752db3297532c3adf5aefa84` (setlist-controller#438 pre-PR review 1): `b8fa123527e24f35a8bb0c04399c42db50ce7dea` (setlist-controller#438 pre-PR review 1 finding 1: the staying recording tests still read the files the script writes), touching 1 file (`test/eos-recording-scripts.test.ts`, +46 / -182). Matches the closure table in `01ee77a98c697e5c11199b6e4c287dd42e71e3a3`.
**Reviewed against:** `nick-vogel/setlist-controller#438`, [pre-PR review 1](pre-pr-review-1.md) (including its remediation closure table and approach decisions; the supplied copy differs only in one heading's punctuation and omits the appended closure table), and `.claude/rules/public-repository.md`.
**Date:** 2026-12-30
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## Prior-review closure

Both findings from [pre-PR review 1](pre-pr-review-1.md) (1 MEDIUM, 1 LOW) are fully fixed in `b8fa1235`, with none partial and none untouched. No finding was closed through documentation alone.

| Finding | Commit | Result |
| --- | --- | --- |
| 1 (MEDIUM) | `b8fa1235` setlist-controller#438 pre-PR review 1 finding 1: the staying recording tests still read the files the script writes | Fixed. All 5 remaining `packets(out, ...)` assertions, all 22 `readdir(out)` file-list assertions, the `packets()` helper, all committed-fixture filename lists and `*_OTHERS` arrays, `seededWithRecorded()`, `seededWithCommittedBut()` (and its stale comment), `files()`, the unused `written` table column, unused `out` destructurings, and unused `cp`/`readdir` imports are gone. Both staying tests that leaned on files now assert directly on `wire`, and `sentHex()` plus the float32 wire-encoding test were preserved. |
| 2 (LOW) | `b8fa1235` (swept with finding 1) | Fixed. Removed the stale `and the 900 s wait for a fire by hand runs out at once` clause at `test/eos-recording-scripts.test.ts:83`. |

## What was verified and how

| Check | Method | Result |
| --- | --- | --- |
| Re-check surface, commit metadata, and whitespace | Checked `DOC_AT` (`f5a4bbbe`), fix commit list (`b8fa1235`), closure commit (`01ee77a9`), `git cat-file -t` on all cited SHAs, author/committer addresses, `git diff --check f5a4bbbe HEAD`, and `git status --porcelain` | Clean tree, 1 fix commit matching the closure table, zero whitespace errors, and both new commits use Nick's GitHub noreply address. |
| Finding 1 proof (`grep`) | Ran `grep -cE 'packets\(|readdir\(|seededWith|COMMITTED|_OTHERS'` on `b8fa1235^:test/eos-recording-scripts.test.ts` and on HEAD `test/eos-recording-scripts.test.ts`, plus searched for leftover `readFile`, `.json`, `records nothing`, `EDGE_CASES`, `BEFORE_WRAP`, `AT_KEYPAD`, `CONFIRM_OFF`, `RECORDED`, `FIXTURES`, and `files(` | 57 matches on `b8fa1235^`, 0 matches at HEAD. The only remaining `readFile`/`.json` use is the preserved `sentHex()` helper (`:342-345`) for `sends a key and a colour as floats` (`:530-536`). |
| Finding 2 proof (comment hygiene) | Compared `b8fa1235^:test/eos-recording-scripts.test.ts:106-110` against HEAD `test/eos-recording-scripts.test.ts:81-85` | The stale clause about the 900 s fire-by-hand wait is gone; the remaining comment matches the staying clock behaviour. |
| Parent vs HEAD regression check | Extracted `b8fa1235^:test/eos-recording-scripts.test.ts` into a `mktemp -d` folder and ran it with Vitest against the repo, then ran `pnpm test:scripts` at HEAD | 52/52 tests pass on `b8fa1235^` and 52/52 tests pass at HEAD (plus 22/22 in `test/install-launcher-scripts.test.ts`, 74/74 total). Same 48 `it`/`it.for` declarations (52 expanded cases); no production file changed. |
| Red-check of the two strengthened `wire` assertions | Ran HEAD's `test/eos-recording-scripts.test.ts` in `mktemp -d` against mutated copies of `scripts/eos/record-eos-fixtures.py`: (1) sending `/eos/cues/1/fire` after a rejected park command in `newcmd`, (2) removing the post-Shift-up wait in `save()`, and (3) leaving Shift held after releasing it in `save()` | All three probes failed at the exact expected assertions: `--edge-cases` park-rejection stop caught `/eos/cues/1/fire` via `result.wire.slice(-2)` (`:172`); `--lights` late saved event caught the missing wait via `expect(exit).toBeNull()` (`:523`) and caught the corrupted save tail via `wire.slice(-6)` (`:524`). |
| Static checks and private terms | `pnpm lint && pnpm typecheck && pnpm test:scripts && pnpm check:private --range origin/main..HEAD` | All passed (exit 0). |
| Default unit/integration suite, web build, and Playwright specs | Not re-run in this re-check: `b8fa1235` touched only `test/eos-recording-scripts.test.ts`, which is covered by `pnpm test:scripts`; those suites passed at `2bddabdb` in review 1 | Not run (out of fix surface). |

**Overall:** Commit `b8fa1235` cleanly closes both findings from [pre-PR review 1](pre-pr-review-1.md) with no regressions. All 52 tests in `test/eos-recording-scripts.test.ts` still pass, both newly strengthened `wire` assertions catch injected script faults, and `sentHex()` plus the float32 encoding check stayed intact. The branch is ready to open a PR.

## Approach decisions

- Carried forward from [pre-PR review 1](pre-pr-review-1.md): the Eos recording suite asserts only what is sent on the wire (`wire`) and why a run stops (`exit`), while `sentHex()` stays solely to verify float32 wire encoding for keys and colour parameters.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`lights()` returning `{ out, ...record(...) }` while `confirmOff`, `again`, and `chain` return `record(...)` directly (`test/eos-recording-scripts.test.ts:365-366`)** — Intentional and required so `it('sends a key and a colour as floats')` (`:530-536`) can pass `out` to `sentHex()`. Every other `--lights` test drops `out` from its destructuring.
- **Replacing `packets(out, 'show-save')` with `expect(exit).toBeNull()` and `expect(wire.slice(-6))` (`test/eos-recording-scripts.test.ts:518-525`)** — Proved by execution that dropping the post-Shift-up wait fails `expect(exit).toBeNull()`, and perturbing the tail after Shift up fails `wire.slice(-6)`.

## Minor / nits

None.

## Test quality

- Tests added: 0 new test cases; 2 existing tests strengthened with direct `wire` assertions (`:172` and `:524`), 5 `packets(out, ...)` and 22 `readdir(out)` fixture-file assertions removed, and 0 tests deleted (52/52 remain).
- Parent vs HEAD execution: 52/52 pass on `b8fa1235^` (run from `mktemp -d`) and 52/52 pass at HEAD.
- Mutation probes: both strengthened `wire` assertions went red on injected script bugs in `mktemp -d`.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm test:scripts` (74/74 passed), and `pnpm check:private --range origin/main..HEAD` are all green at `01ee77a9`. Full `pnpm test`, `pnpm check:config`, `pnpm build`, and affected Playwright specs passed at `2bddabdb`, and no production or non-script-test files changed since.
- **Commit hygiene:** Clean working tree before writing this doc; both new commits (`b8fa1235`, `01ee77a9`) use Nick's GitHub noreply address and follow the repo's commit conventions. Commit this review doc with subject `setlist-controller#438 pre-PR review 2` if keeping it on the branch.
- **Likely reviewer asks:** None beyond confirming `sentHex()` intentionally remains for OSC float32 wire-encoding checks (documented in Approach decisions).

## Verdict

**Ready to open a PR as-is.** Zero confirmed findings and zero regressions in the re-check of [pre-PR review 1](pre-pr-review-1.md).
